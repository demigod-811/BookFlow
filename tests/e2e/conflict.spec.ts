import { expect, test } from "@playwright/test";
import { TEST_DATE, callTool, cancelMyReservations, installFakeWebMcp, searchApi, slotIds } from "./helpers";

const criteria = { date: TEST_DATE, fromHour: 17, capacity: 4 };

test("two sessions, one slot: the stale draft detects the conflict and keeps the original search", async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();

  try {
    const target = (await searchApi(ctxA.request, criteria)).json.slots[0].slotId as string;

    // both sessions draft the same slot (A through the form UI, B through the tool path)
    await a.goto("/");
    await a.getByLabel("Date", { exact: true }).fill(criteria.date);
    await a.getByLabel("Earliest start").selectOption({ label: "5:00 PM" });
    await a.getByLabel("People").fill("4");
    await a.getByRole("button", { name: "Search slots" }).click();
    await a.locator(`[data-testid="search-results"] [data-slot-id="${target}"]`).getByRole("button").click();
    await expect(a).toHaveURL(/\/book\//);

    await installFakeWebMcp(b);
    await b.goto("/");
    const drafted = await callTool<{ ok: boolean; draftId: string }>(b, "prepare_booking_draft", { slotId: target, criteria });
    expect(drafted.ok).toBe(true);
    await expect(b).toHaveURL(/\/book\//);
    await expect(b.getByTestId("draft-slot-id")).toHaveText(target);

    // A confirms first
    await a.getByLabel("Name for the booking").fill("Session A");
    await a.getByTestId("confirm-booking").click();
    await expect(a.getByTestId("booking-success")).toBeVisible();

    // B's draft is now stale
    await b.getByLabel("Name for the booking").fill("Session B");
    await b.getByTestId("confirm-booking").click();

    const panel = b.getByTestId("conflict-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("alert")).toContainText("taken");
    // original search criteria are still there
    await expect(b.getByTestId("conflict-criteria")).toContainText("5:00 PM");
    await expect(b.getByTestId("conflict-criteria")).toContainText("4+ people");
    // fresh availability does not offer the taken slot
    await expect(b.getByTestId("fresh-count")).toBeVisible();
    const offered = await panel.locator("[data-slot-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-slot-id")));
    expect(offered.length).toBeGreaterThan(0);
    expect(offered).not.toContain(target);
    // and matches what a fresh search returns now
    const fresh = await searchApi(ctxB.request, criteria);
    expect(slotIds(fresh.json.slots)).not.toContain(target);
    expect(slotIds(fresh.json.slots).slice(0, offered.length)).toEqual(offered);

    // B takes one of the offered slots instead
    await panel.locator("[data-slot-id]").first().getByRole("button").click();
    await expect(b).toHaveURL(/\/book\//);
    await expect(b.getByTestId("draft-slot-id")).toHaveText(offered[0]!);
    await b.getByLabel("Name for the booking").fill("Session B");
    await b.getByTestId("confirm-booking").click();
    await expect(b.getByTestId("booking-success")).toBeVisible();
  } finally {
    await cancelMyReservations(ctxA.request);
    await cancelMyReservations(ctxB.request);
    await ctxA.close();
    await ctxB.close();
  }
});

test("the database refuses a double booking even when two confirms race", async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  try {
    const target = (await searchApi(ctxA.request, { date: TEST_DATE, fromHour: 18, capacity: 2 })).json.slots[0].slotId;
    const mk = async (ctx: typeof ctxA) => {
      const r = await ctx.request.post("/api/drafts", { data: { slotId: target } });
      return (await r.json()).draft.id as string;
    };
    const [da, db] = [await mk(ctxA), await mk(ctxB)];

    const [ra, rb] = await Promise.all([
      ctxA.request.post(`/api/drafts/${da}/confirm`, { data: { name: "Racer A" } }),
      ctxB.request.post(`/api/drafts/${db}/confirm`, { data: { name: "Racer B" } }),
    ]);
    expect([ra.status(), rb.status()].sort()).toEqual([201, 409]);
    const loser = ra.status() === 409 ? ra : rb;
    expect((await loser.json()).error.code).toBe("SLOT_TAKEN");
  } finally {
    await cancelMyReservations(ctxA.request);
    await cancelMyReservations(ctxB.request);
    await ctxA.close();
    await ctxB.close();
  }
});

test("confirming twice does not create two reservations", async ({ request }) => {
  const target = (await searchApi(request, { date: TEST_DATE, fromHour: 19, capacity: 1 })).json.slots[0].slotId;
  const { draft } = await (await request.post("/api/drafts", { data: { slotId: target } })).json();
  const first = await request.post(`/api/drafts/${draft.id}/confirm`, { data: { name: "Double Click" } });
  const second = await request.post(`/api/drafts/${draft.id}/confirm`, { data: { name: "Double Click" } });
  expect(first.status()).toBe(201);
  expect(second.status()).toBe(200);
  expect((await second.json()).alreadyConfirmed).toBe(true);
  const list = (await (await request.get("/api/reservations")).json()).reservations.filter((r: { status: string }) => r.status === "confirmed");
  expect(list).toHaveLength(1);
  await cancelMyReservations(request);
});

test("a newer draft supersedes the older one", async ({ request }) => {
  const results = (await searchApi(request, { date: TEST_DATE, fromHour: 9, capacity: 1 })).json.slots;
  const d1 = (await (await request.post("/api/drafts", { data: { slotId: results[0].slotId } })).json()).draft.id;
  await request.post("/api/drafts", { data: { slotId: results[1].slotId } });
  const res = await request.post(`/api/drafts/${d1}/confirm`, { data: { name: "Old Draft" } });
  expect(res.status()).toBe(409);
  expect((await res.json()).error.code).toBe("DRAFT_CLOSED");
});

test("a draft only belongs to the session that made it", async ({ browser, request }) => {
  const slot = (await searchApi(request, { date: TEST_DATE, fromHour: 10, capacity: 1 })).json.slots[0].slotId;
  const { draft } = await (await request.post("/api/drafts", { data: { slotId: slot } })).json();
  const stranger = await browser.newContext();
  const res = await stranger.request.post(`/api/drafts/${draft.id}/confirm`, { data: { name: "Intruder" } });
  expect(res.status()).toBe(404);
  await stranger.close();
});
