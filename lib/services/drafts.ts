import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "../db";
import { DRAFT_TTL_MINUTES, OPEN_HOUR } from "../config";
import type { Room } from "../db/schema";
import {
  AppError,
  parseDateInput,
  parseSlotId,
  validateSearch,
  type SearchCriteria,
} from "../validation";
import { loadAvailability, slotState } from "./availability";
import { getRoomBySlug } from "./rooms";
import { searchSlotsByCriteria, toSlot } from "./slots";
import type { DraftStatus, DraftView } from "./types";

/** Best effort: list other free slots for the search the user originally had. */
export async function freshAvailability(criteria: SearchCriteria) {
  try {
    // re-validate so a criteria date that has slipped into the past is handled
    return await searchSlotsByCriteria(validateSearch(criteria));
  } catch {
    return { criteria, total: 0, slots: [], hint: "Those search criteria are no longer valid. Start a new search." };
  }
}

function defaultCriteria(room: Room, date: string): SearchCriteria {
  return { date, fromHour: OPEN_HOUR, capacity: 1, equipment: [], roomSlug: room.slug };
}

export async function createDraft(
  sessionId: string,
  input: { slotId: string; criteria?: unknown },
): Promise<DraftView> {
  const { roomSlug, date, hour } = parseSlotId(input.slotId);

  const dateCheck = parseDateInput(date);
  if (!dateCheck.ok) throw new AppError(dateCheck.code, dateCheck.message, 400);

  const room = await getRoomBySlug(roomSlug);
  if (!room) throw new AppError("NOT_FOUND", `Slot ${input.slotId} does not exist.`, 404);

  const criteria =
    input.criteria === undefined || input.criteria === null
      ? defaultCriteria(room, date)
      : validateSearch(input.criteria);

  const avail = await loadAvailability([room.id], date, date);
  const { state, reason } = slotState(avail, room.id, date, hour);

  if (state !== "free") {
    const fresh = await freshAvailability(criteria);
    const message =
      state === "booked"
        ? "That slot has already been booked."
        : state === "blocked"
          ? `That slot is not available (${reason ?? "blocked"}).`
          : "That slot has already started.";
    throw new AppError(state === "booked" ? "SLOT_TAKEN" : "SLOT_UNAVAILABLE", message, 409, {
      criteria,
      freshSlots: fresh.slots,
    });
  }

  const db = getDb();
  const expiresAt = new Date(Date.now() + DRAFT_TTL_MINUTES * 60_000);

  const created = await db.transaction(async (tx) => {
    // only one live draft per visitor, the newest wins
    await tx
      .update(schema.drafts)
      .set({ status: "superseded" })
      .where(and(eq(schema.drafts.sessionId, sessionId), eq(schema.drafts.status, "open")));

    const [row] = await tx
      .insert(schema.drafts)
      .values({ sessionId, roomId: room.id, date, startHour: hour, criteria, expiresAt })
      .returning();
    return row;
  });

  return {
    id: created.id,
    status: "open",
    slot: toSlot(room, date, hour),
    criteria,
    expiresAt: created.expiresAt.toISOString(),
  };
}

export async function getDraft(sessionId: string, draftId: string): Promise<DraftView> {
  const uuidish = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidish.test(draftId)) throw new AppError("NOT_FOUND", "Draft not found.", 404);

  const db = getDb();
  const [row] = await db
    .select({ draft: schema.drafts, room: schema.rooms, reservationId: schema.reservations.id })
    .from(schema.drafts)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.drafts.roomId))
    .leftJoin(
      schema.reservations,
      and(eq(schema.reservations.draftId, schema.drafts.id), ne(schema.reservations.status, "cancelled")),
    )
    .where(and(eq(schema.drafts.id, draftId), eq(schema.drafts.sessionId, sessionId)))
    .limit(1);

  if (!row) throw new AppError("NOT_FOUND", "Draft not found.", 404);

  let status = row.draft.status as DraftStatus;
  if (status === "open" && row.draft.expiresAt.getTime() < Date.now()) status = "expired";

  return {
    id: row.draft.id,
    status,
    slot: toSlot(row.room, row.draft.date, row.draft.startHour),
    criteria: row.draft.criteria as SearchCriteria,
    expiresAt: row.draft.expiresAt.toISOString(),
    reservationId: row.reservationId ?? undefined,
  };
}
