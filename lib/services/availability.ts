import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "../db";
import { CLOSE_HOUR, OPEN_HOUR } from "../config";
import { isInPast } from "../time";

export type SlotState = "free" | "booked" | "blocked" | "past";

export type DayAvailability = {
  booked: Set<number>;
  blocked: Map<number, string>; // hour -> reason
};

// key is `${roomId}|${date}`
export type AvailabilityMap = Map<string, DayAvailability>;

export const dayKey = (roomId: number, date: string) => `${roomId}|${date}`;

/** Loads confirmed reservations and blocked times for some rooms across a date range. */
export async function loadAvailability(
  roomIds: number[],
  fromDate: string,
  toDate: string,
): Promise<AvailabilityMap> {
  const map: AvailabilityMap = new Map();
  if (roomIds.length === 0) return map;
  const db = getDb();

  const [booked, blocks] = await Promise.all([
    db
      .select({
        roomId: schema.reservations.roomId,
        date: schema.reservations.date,
        startHour: schema.reservations.startHour,
      })
      .from(schema.reservations)
      .where(
        and(
          eq(schema.reservations.status, "confirmed"),
          inArray(schema.reservations.roomId, roomIds),
          gte(schema.reservations.date, fromDate),
          lte(schema.reservations.date, toDate),
        ),
      ),
    db
      .select()
      .from(schema.blockedTimes)
      .where(and(gte(schema.blockedTimes.date, fromDate), lte(schema.blockedTimes.date, toDate))),
  ]);

  const get = (roomId: number, date: string) => {
    const key = dayKey(roomId, date);
    let entry = map.get(key);
    if (!entry) {
      entry = { booked: new Set(), blocked: new Map() };
      map.set(key, entry);
    }
    return entry;
  };

  for (const b of booked) get(b.roomId, b.date).booked.add(b.startHour);

  for (const block of blocks) {
    // roomId null means the block applies to every room
    const targets = block.roomId === null ? roomIds : roomIds.includes(block.roomId) ? [block.roomId] : [];
    for (const roomId of targets) {
      const day = get(roomId, block.date);
      for (let h = block.startHour; h < block.endHour; h++) day.blocked.set(h, block.reason);
    }
  }
  return map;
}

export function slotState(
  avail: AvailabilityMap,
  roomId: number,
  date: string,
  hour: number,
): { state: SlotState; reason?: string } {
  if (hour < OPEN_HOUR || hour >= CLOSE_HOUR) return { state: "blocked", reason: "Closed" };
  if (isInPast(date, hour)) return { state: "past" };
  const day = avail.get(dayKey(roomId, date));
  if (day?.blocked.has(hour)) return { state: "blocked", reason: day.blocked.get(hour) };
  if (day?.booked.has(hour)) return { state: "booked" };
  return { state: "free" };
}
