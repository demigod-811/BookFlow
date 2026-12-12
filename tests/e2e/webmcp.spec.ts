import { expect, test } from "@playwright/test";
import {
  TEST_DATE,
  callTool,
  cancelMyReservations,
  installFakeWebMcp,
  searchApi,
  slotIds,
} from "./helpers";

type ToolResult = {
  ok: boolean;
  error?: { code: string; message: string; issues?: { field: string }[] };
  slots?: { slotId: string }[];
  draftId?: string;
  reviewUrl?: string;
};

test.afterEach(async ({ page }) => {
  await cancelMyReservations(page.request);
});

test.describe("feature detection", () => {
  test("without WebMCP the page works and says so", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("webmcp-status")).toContainText("not available");
    await expect(page.locator("html")).toHaveAttribute("data-webmcp", "unsupported");

    await page.getByLabel("Date", { exact: true }).fill(TEST_DATE);
    await page.getByRole("button", { name: "Search slots" }).click();
    await expect(page.getByTestId("search-results")).toBeVisible();
  });

  test("with WebMCP both tools get registered", async ({ page }) => {
    await installFakeWebMcp(page);
    await page.goto("/");
    await expect(page.getByTestId("webmcp-status")).toContainText("tools registered");
    const names = await page.evaluate(() => Object.keys((window as never as { __tools: object }).__tools).sort());
    expect(names).toEqual(["prepare_booking_draft", "search_available_slots"]);
  });
});

test.describe("same inputs through the form and through the tool", () => {
  test.beforeEach(async ({ page }) => {
    await installFakeWebMcp(page);
    await page.goto("/");
  });

  test("valid search returns identical slot ids", async ({ page }) => {
    const input = { date: TEST_DATE, fromHour: 15, capacity: 4 };

    const formResponse = page.waitForResponse((r) => r.url().includes("/api/slots/search"));
    await page.getByLabel("Date", { exact: true }).fill(input.date);
    await page.getByLabel("Earliest start").selectOption({ label: "3:00 PM" });
    await page.getByLabel("People").fill(String(input.capacity));
    await page.getByRole("button", { name: "Search slots" }).click();
    const viaForm = await (await formResponse).json();

    const viaTool = await callTool<ToolResult>(page, "search_available_slots", input);
    const direct = await searchApi(page.request, input);

    expect(viaTool.ok).toBe(true);
    expect(slotIds(viaTool.slots!)).toEqual(slotIds(viaForm.slots));
    expect(slotIds(viaTool.slots!)).toEqual(slotIds(direct.json.slots));
  });

  test("ambiguous date is rejected the same way on both paths", async ({ page }) => {
    await page.getByLabel("Date", { exact: true }).fill("03/04/2030");
    await page.getByRole("button", { name: "Search slots" }).click();
    const formError = page.getByTestId("search-error");
    await expect(formError).toHaveAttribute("data-code", "AMBIGUOUS_DATE");
    await expect(formError).toContainText("3 April 2030 or 4 March 2030");

    const viaTool = await callTool<ToolResult>(page, "search_available_slots", { date: "03/04/2030" });
    expect(viaTool.ok).toBe(false);
    expect(viaTool.error?.code).toBe("AMBIGUOUS_DATE");
    expect(viaTool.error?.message).toContain("3 April 2030 or 4 March 2030");
  });

  test("invalid request is rejected the same way on both paths", async ({ page }) => {
    // 25 people: more than any room holds
    await page.getByLabel("Date", { exact: true }).fill(TEST_DATE);
    await page.getByLabel("People").fill("25");
    await page.getByRole("button", { name: "Search slots" }).click();
    const formError = page.getByTestId("search-error");
    await expect(formError).toHaveAttribute("data-code", "INVALID_REQUEST");
    await expect(formError).toContainText("Capacity must be at most 20");

    const viaTool = await callTool<ToolResult>(page, "search_available_slots", { date: TEST_DATE, capacity: 25 });
    expect(viaTool.ok).toBe(false);
    expect(viaTool.error?.code).toBe("INVALID_REQUEST");
    expect(viaTool.error?.issues?.map((i) => i.field)).toEqual(["capacity"]);
  });

  test("a date in the past is out of range on both paths", async ({ page }) => {
    await page.getByLabel("Date", { exact: true }).fill("2020-01-01");
    await page.getByRole("button", { name: "Search slots" }).click();
    await expect(page.getByTestId("search-error")).toHaveAttribute("data-code", "DATE_OUT_OF_RANGE");
    const viaTool = await callTool<ToolResult>(page, "search_available_slots", { date: "2020-01-01" });
    expect(viaTool.error?.code).toBe("DATE_OUT_OF_RANGE");
  });
});

test("tool path: the draft shows on the page and nothing is saved until Confirm", async ({ page }) => {
  await installFakeWebMcp(page);
  await page.goto("/");

  const search = await callTool<ToolResult>(page, "search_available_slots", { date: TEST_DATE, fromHour: 15, capacity: 4 });
  const slotId = search.slots![0].slotId;

  const draft = await callTool<ToolResult>(page, "prepare_booking_draft", {
    slotId,
    criteria: { date: TEST_DATE, fromHour: 15, capacity: 4 },
  });
  expect(draft.ok).toBe(true);

  // the page navigates to the draft screen
  await expect(page).toHaveURL(new RegExp(`/book/${draft.draftId}`));
  await expect(page.getByTestId("draft-slot-id")).toHaveText(slotId);
  await expect(page.getByTestId("draft-status")).toContainText("not booked yet");
  expect((await (await page.request.get("/api/reservations")).json()).reservations).toHaveLength(0);

  await page.getByLabel("Name for the booking").fill("Agent Helper");
  await page.getByTestId("confirm-booking").click();
  await expect(page.getByTestId("booking-success")).toBeVisible();
  expect((await (await page.request.get("/api/reservations")).json()).reservations).toHaveLength(1);
});

test("tool path: preparing a draft for a bad slot id returns an error, not a booking", async ({ page }) => {
  await installFakeWebMcp(page);
  await page.goto("/");
  const bad = await callTool<ToolResult>(page, "prepare_booking_draft", { slotId: "not-a-slot" });
  expect(bad.ok).toBe(false);
  expect(bad.error?.code).toBe("INVALID_REQUEST");
  const missing = await callTool<ToolResult>(page, "prepare_booking_draft", { slotId: `nowhere_${TEST_DATE}_10` });
  expect(missing.error?.code).toBe("NOT_FOUND");
});
