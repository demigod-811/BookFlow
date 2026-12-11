import { api } from "@/lib/client/api";
import { EQUIPMENT, LAYOUTS, MAX_CAPACITY } from "@/lib/config";
import type { DraftView, SearchResult } from "@/lib/services/types";
import type { WebMcpTool } from "./types";

// The two tools exposed to browser agents. They don't have any booking logic
// of their own, they call the same API routes the website uses, so the
// validation and availability rules are identical.

export const SEARCH_TOOL_NAME = "search_available_slots";
export const DRAFT_TOOL_NAME = "prepare_booking_draft";

type DraftCreated = { draft: DraftView; reviewUrl: string };

export function buildTools(onDraftCreated: (reviewUrl: string) => void): WebMcpTool[] {
  const searchTool: WebMcpTool = {
    name: SEARCH_TOOL_NAME,
    description:
      "Search BookFlow for free one-hour room slots on a given day. Read-only: it never books anything. " +
      "Each result has a slotId you can pass to prepare_booking_draft.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Day to search, as YYYY-MM-DD (also accepts 'today' or 'tomorrow'). Bookings open 14 days ahead.",
        },
        fromHour: {
          type: "integer",
          minimum: 0,
          maximum: 23,
          description: "Earliest start hour on a 24-hour clock, e.g. 15 for 'after 3 pm'. Defaults to opening time (8).",
        },
        capacity: {
          type: "integer",
          minimum: 1,
          maximum: MAX_CAPACITY,
          description: "Minimum number of people the room must hold. Defaults to 1.",
        },
        equipment: {
          type: "array",
          items: { type: "string", enum: [...EQUIPMENT] },
          description: "Equipment the room must have.",
        },
        layout: { type: "string", enum: [...LAYOUTS], description: "Required room layout." },
        roomSlug: { type: "string", description: "Only search one room, e.g. 'boardroom'." },
      },
      required: ["date"],
    },
    annotations: { readOnlyHint: true },
    async execute(input) {
      const res = await api<SearchResult>("/api/slots/search", { body: input });
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, criteria: res.data.criteria, total: res.data.total, slots: res.data.slots, hint: res.data.hint };
    },
  };

  const draftTool: WebMcpTool = {
    name: DRAFT_TOOL_NAME,
    description:
      "Prepare a booking DRAFT for one slot returned by search_available_slots. This does not reserve the room: " +
      "the draft is shown on the page and the user must press the Confirm button themselves.",
    inputSchema: {
      type: "object",
      properties: {
        slotId: { type: "string", description: "A slotId from search_available_slots, e.g. studio-a_2026-01-15_15." },
        criteria: {
          type: "object",
          description:
            "Optional: the same search arguments you used to find the slot. Kept with the draft so fresh alternatives can be offered if the slot is taken.",
        },
      },
      required: ["slotId"],
    },
    async execute(input) {
      const res = await api<DraftCreated>("/api/drafts", { body: input });
      if (!res.ok) return { ok: false, error: res.error };
      onDraftCreated(res.data.reviewUrl);
      return {
        ok: true,
        draftId: res.data.draft.id,
        slot: res.data.draft.slot,
        expiresAt: res.data.draft.expiresAt,
        reviewUrl: res.data.reviewUrl,
        note: "Draft created and shown on the page. The booking is NOT confirmed until the user clicks Confirm.",
      };
    },
  };

  return [searchTool, draftTool];
}

/** Registers the tools if the browser has WebMCP. Returns a cleanup function. */
export function registerWebMcp(onDraftCreated: (reviewUrl: string) => void): {
  supported: boolean;
  cleanup: () => void;
} {
  const ctx = typeof document !== "undefined" ? document.modelContext : undefined;
  if (!ctx || typeof ctx.registerTool !== "function") {
    return { supported: false, cleanup: () => {} };
  }

  const controller = new AbortController();
  for (const tool of buildTools(onDraftCreated)) {
    try {
      const maybePromise = ctx.registerTool(tool, { signal: controller.signal });
      Promise.resolve(maybePromise).catch((err) => {
        // React's dev mode mounts effects twice, so an aborted first registration is expected
        if (!controller.signal.aborted) console.warn(`WebMCP: could not register ${tool.name}`, err);
      });
    } catch (err) {
      console.warn(`WebMCP: could not register ${tool.name}`, err);
    }
  }
  return { supported: true, cleanup: () => controller.abort() };
}
