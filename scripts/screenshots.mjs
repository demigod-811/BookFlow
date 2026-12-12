// Takes the README screenshots. Needs the dev server running on :3000 (npm run dev).
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const out = (name) => `docs/screenshots/${name}.png`;
const iso = (offset) => {
  const d = new Date(Date.now() + offset * 86400000);
  return d.toISOString().slice(0, 10);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();

await page.goto(BASE);

// two turn assistant
const input = page.getByLabel("Message the booking assistant");
await input.fill("Find a room for four after 3 pm");
await page.getByRole("button", { name: "Send" }).click();
await page.getByText("Which day").waitFor();
await input.fill(iso(2));
await page.getByRole("button", { name: "Send" }).click();
await page.getByText("free slots").first().waitFor();
await page.screenshot({ path: out("assistant-two-turns"), fullPage: true });

// draft screen
await page.getByTestId("assistant-log").getByRole("button", { name: /Start a draft/ }).first().click();
await page.waitForURL(/\/book\//);
await page.getByLabel("Name for the booking").fill("Aarav Sharma");
await page.screenshot({ path: out("draft") });

// conflict: someone else takes the slot first
const slotId = await page.getByTestId("draft-slot-id").innerText();
const other = await browser.newContext();
const { draft } = await (await other.request.post(`${BASE}/api/drafts`, { data: { slotId } })).json();
await other.request.post(`${BASE}/api/drafts/${draft.id}/confirm`, { data: { name: "Someone Else" } });
await page.getByTestId("confirm-booking").click();
await page.getByTestId("conflict-panel").waitFor();
await page.screenshot({ path: out("conflict"), fullPage: true });
// tidy up the other session's booking
const mine = await (await other.request.get(`${BASE}/api/reservations`)).json();
for (const r of mine.reservations) await other.request.delete(`${BASE}/api/reservations/${r.id}`);

await page.goto(`${BASE}/rooms`);
await page.screenshot({ path: out("rooms"), fullPage: true });
await page.goto(`${BASE}/rooms/huddle-room`);
await page.screenshot({ path: out("calendar"), fullPage: true });
// sign up: the booking made as a guest moves into the new account
const found = await (await page.request.post(`${BASE}/api/slots/search`, { data: { date: iso(3), fromHour: 12, capacity: 1 } })).json();
const made = await (await page.request.post(`${BASE}/api/drafts`, { data: { slotId: found.slots[0].slotId } })).json();
await page.request.post(`${BASE}/api/drafts/${made.draft.id}/confirm`, { data: { name: "Aarav Sharma" } });

await page.goto(`${BASE}/register`);
await page.screenshot({ path: out("signup") });
await page.getByLabel("Your name").fill("Aarav Sharma");
await page.getByLabel("Email").fill(`aarav.sharma@example.com`);
await page.getByLabel("Password").fill("a-good-password-1");
await page.getByRole("button", { name: "Create account" }).click();
await page.getByTestId("user-name").waitFor();

// cancel dialog (replaces the browser's default pop-up)
await page.goto(`${BASE}/reservations`);
await page.getByRole("button", { name: /^Cancel / }).click();
await page.getByRole("dialog").waitFor();
await page.screenshot({ path: out("cancel-dialog") });
await page.keyboard.press("Escape");
await page.screenshot({ path: out("reservations"), fullPage: true });

await browser.close();
console.log("done");
