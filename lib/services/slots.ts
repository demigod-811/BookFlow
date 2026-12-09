import { CLOSE_HOUR, OPEN_HOUR } from "../config";
import type { Room } from "../db/schema";
import { dateRange } from "../time";
import { AppError, makeSlotId, validateSearch, type SearchCriteria } from "../validation";
import { loadAvailability, slotState, type SlotState } from "./availability";
import { getRoomBySlug, listRooms } from "./rooms";
import type { SearchResult, Slot } from "./types";

const MAX_RESULTS = 60;

export function toSlot(room: Room, date: string, hour: number): Slot {
  return {
    slotId: makeSlotId(room.slug, date, hour),
    roomId: room.id,
    roomSlug: room.slug,
    roomName: room.name,
    location: room.location,
    date,
    startHour: hour,
    capacity: room.capacity,
    layout: room.layout,
    equipment: room.equipment,
  };
}

/**
 * The one place that decides which slots are free for a set of criteria.
 * The search form, the assistant and the WebMCP tool all end up here.
 */
export async function searchSlotsByCriteria(criteria: SearchCriteria): Promise<SearchResult> {
  let candidateRooms: Room[];

  if (criteria.roomSlug) {
    const room = await getRoomBySlug(criteria.roomSlug);
    if (!room) {
      throw new AppError("NOT_FOUND", `There is no room called "${criteria.roomSlug}".`, 404, {
        issues: [{ field: "roomSlug", message: "Unknown room." }],
      });
    }
    candidateRooms = [room].filter(
      (r) =>
        r.capacity >= criteria.capacity &&
        criteria.equipment.every((e) => r.equipment.includes(e)) &&
        (!criteria.layout || r.layout === criteria.layout),
    );
  } else {
    candidateRooms = await listRooms({
      minCapacity: criteria.capacity,
      equipment: criteria.equipment,
      layout: criteria.layout,
    });
  }

  if (candidateRooms.length === 0) {
    return {
      criteria,
      total: 0,
      slots: [],
      hint: "No room matches the capacity / equipment you asked for. Try fewer requirements.",
    };
  }

  const avail = await loadAvailability(
    candidateRooms.map((r) => r.id),
    criteria.date,
    criteria.date,
  );

  const slots: Slot[] = [];
  for (let hour = criteria.fromHour; hour < CLOSE_HOUR; hour++) {
    for (const room of candidateRooms) {
      if (slotState(avail, room.id, criteria.date, hour).state === "free") {
        slots.push(toSlot(room, criteria.date, hour));
      }
    }
  }

  // earliest first, then the smallest room that still fits (don't waste the big rooms)
  slots.sort(
    (a, b) =>
      a.startHour - b.startHour || a.capacity - b.capacity || a.roomName.localeCompare(b.roomName),
  );

  return {
    criteria,
    total: slots.length,
    slots: slots.slice(0, MAX_RESULTS),
    hint:
      slots.length === 0
        ? "Everything is taken for that day and time. Try another day or an earlier start."
        : undefined,
  };
}

/** Same thing but takes raw, unvalidated input (what the API route and WebMCP tool send). */
export async function searchSlots(input: unknown): Promise<SearchResult> {
  return searchSlotsByCriteria(validateSearch(input));
}

/* ---------------- calendar ---------------- */

export type CalendarCell = {
  hour: number;
  state: SlotState;
  reason?: string;
  slotId: string;
};
export type CalendarDay = { date: string; cells: CalendarCell[] };

export async function getRoomCalendar(room: Room, startDate: string, days: number): Promise<CalendarDay[]> {
  const dates = dateRange(startDate, days);
  const avail = await loadAvailability([room.id], dates[0], dates[dates.length - 1]);
  return dates.map((date) => ({
    date,
    cells: Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => {
      const hour = OPEN_HOUR + i;
      const { state, reason } = slotState(avail, room.id, date, hour);
      return { hour, state, reason, slotId: makeSlotId(room.slug, date, hour) };
    }),
  }));
}
