import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { addDays, today } from "../../lib/time";

export const TEST_DATE = addDays(today(), 5);

// Stand-in for Chrome's WebMCP: records what the page registers so a test can
// call the tools the way a browser agent would.
export async function installFakeWebMcp(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __tools: Record<string, { execute: (i: unknown) => Promise<unknown> }> };
    w.__tools = {};
    Object.defineProperty(document, "modelContext", {
      configurable: true,
      value: {
        registerTool(tool: { name: string; execute: (i: unknown) => Promise<unknown> }, opts?: { signal?: AbortSignal }) {
          w.__tools[tool.name] = tool;
          opts?.signal?.addEventListener("abort", () => delete w.__tools[tool.name]);
          return Promise.resolve();
        },
      },
    });
  });
}

export async function callTool<T = Record<string, unknown>>(page: Page, name: string, input: unknown): Promise<T> {
  await expect.poll(() => page.evaluate((n) => Boolean((window as never as { __tools: Record<string, unknown> }).__tools?.[n]), name)).toBe(true);
  return page.evaluate(
    ([n, i]) => (window as never as { __tools: Record<string, { execute: (x: unknown) => Promise<unknown> }> }).__tools[n].execute(i),
    [name, input] as const,
  ) as Promise<T>;
}

type SlotJson = { slotId: string };

export async function searchApi(request: APIRequestContext, body: Record<string, unknown>) {
  const res = await request.post("/api/slots/search", { data: body });
  return { status: res.status(), json: await res.json() };
}

export const slotIds = (slots: SlotJson[]) => slots.map((s) => s.slotId);

/** Cancels every upcoming reservation made in this browser context, so tests leave the slots free. */
export async function cancelMyReservations(request: APIRequestContext) {
  const res = await request.get("/api/reservations");
  if (!res.ok()) return;
  const { reservations } = await res.json();
  for (const r of reservations) {
    if (r.status === "confirmed" && r.upcoming) await request.delete(`/api/reservations/${r.id}`);
  }
}
