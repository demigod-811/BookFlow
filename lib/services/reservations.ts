import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "../db";
import { AppError, ConfirmInputSchema, parseBody, type SearchCriteria } from "../validation";
import { isInPast } from "../time";
import { freshAvailability } from "./drafts";
import type { ReservationView } from "./types";

const UNIQUE_VIOLATION = "23505";

type Outcome =
  | { kind: "ok"; reservationId: string; alreadyConfirmed: boolean }
  | { kind: "taken"; criteria: SearchCriteria }
  | { kind: "blocked"; criteria: SearchCriteria; reason: string }
  | { kind: "expired"; criteria: SearchCriteria }
  | { kind: "closed" };

/**
 * Turns a draft into a real reservation. This is the only place a reservation
 * gets written, and it only runs from the explicit "Confirm" click.
 */
export async function confirmDraft(sessionId: string, draftId: string, body: unknown) {
  const { name } = parseBody(ConfirmInputSchema, body);
  const db = getDb();

  let outcome: Outcome;
  try {
    outcome = await db.transaction(async (tx): Promise<Outcome> => {
      // lock the draft row so a double click can't create two reservations
      const [draft] = await tx
        .select()
        .from(schema.drafts)
        .where(and(eq(schema.drafts.id, draftId), eq(schema.drafts.sessionId, sessionId)))
        .for("update");

      if (!draft) throw new AppError("NOT_FOUND", "Draft not found.", 404);
      const criteria = draft.criteria as SearchCriteria;

      if (draft.status === "confirmed") {
        const [existing] = await tx
          .select({ id: schema.reservations.id })
          .from(schema.reservations)
          .where(eq(schema.reservations.draftId, draft.id));
        return { kind: "ok", reservationId: existing.id, alreadyConfirmed: true };
      }
      if (draft.status === "superseded") return { kind: "closed" };
      if (draft.expiresAt.getTime() < Date.now() || isInPast(draft.date, draft.startHour)) {
        return { kind: "expired", criteria };
      }

      // blocked times are checked here as well as by a trigger in the database
      const blocks = await tx
        .select()
        .from(schema.blockedTimes)
        .where(eq(schema.blockedTimes.date, draft.date));
      const block = blocks.find(
        (b) =>
          (b.roomId === null || b.roomId === draft.roomId) &&
          b.startHour <= draft.startHour &&
          draft.startHour < b.endHour,
      );
      if (block) {
        await tx.update(schema.drafts).set({ status: "stale" }).where(eq(schema.drafts.id, draft.id));
        return { kind: "blocked", criteria, reason: block.reason };
      }

      // The unique index decides who wins if two people confirm at once.
      const inserted = await tx
        .insert(schema.reservations)
        .values({
          roomId: draft.roomId,
          date: draft.date,
          startHour: draft.startHour,
          sessionId,
          bookerName: name,
          draftId: draft.id,
        })
        .onConflictDoNothing()
        .returning({ id: schema.reservations.id });

      if (inserted.length === 0) {
        await tx.update(schema.drafts).set({ status: "stale" }).where(eq(schema.drafts.id, draft.id));
        return { kind: "taken", criteria };
      }

      await tx.update(schema.drafts).set({ status: "confirmed" }).where(eq(schema.drafts.id, draft.id));
      return { kind: "ok", reservationId: inserted[0].id, alreadyConfirmed: false };
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    const code = (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code;
    if (code === UNIQUE_VIOLATION) {
      throw new AppError("SLOT_TAKEN", "That slot has just been booked by someone else.", 409);
    }
    const message = String((err as Error).message ?? "") + String((err as { cause?: Error }).cause?.message ?? "");
    if (message.includes("slot_is_blocked")) {
      throw new AppError("SLOT_UNAVAILABLE", "That slot has just been blocked.", 409);
    }
    throw err;
  }

  switch (outcome.kind) {
    case "ok":
      return { reservationId: outcome.reservationId, alreadyConfirmed: outcome.alreadyConfirmed };
    case "closed":
      throw new AppError(
        "DRAFT_CLOSED",
        "This draft was replaced by a newer one. Open your latest draft or search again.",
        409,
      );
    case "expired": {
      const fresh = await freshAvailability(outcome.criteria);
      throw new AppError("DRAFT_EXPIRED", "This draft expired. Here is what is free now.", 410, {
        criteria: outcome.criteria,
        freshSlots: fresh.slots,
      });
    }
    case "blocked": {
      const fresh = await freshAvailability(outcome.criteria);
      throw new AppError("SLOT_UNAVAILABLE", `That slot is no longer available (${outcome.reason}).`, 409, {
        criteria: outcome.criteria,
        freshSlots: fresh.slots,
      });
    }
    case "taken": {
      const fresh = await freshAvailability(outcome.criteria);
      throw new AppError(
        "SLOT_TAKEN",
        "Someone else booked this slot after your draft was created.",
        409,
        { criteria: outcome.criteria, freshSlots: fresh.slots },
      );
    }
  }
}

export async function listReservations(sessionId: string): Promise<ReservationView[]> {
  const rows = await getDb()
    .select({ r: schema.reservations, room: schema.rooms })
    .from(schema.reservations)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.reservations.roomId))
    .where(eq(schema.reservations.sessionId, sessionId))
    .orderBy(desc(schema.reservations.date), desc(schema.reservations.startHour));

  return rows.map(({ r, room }) => ({
    id: r.id,
    status: r.status as "confirmed" | "cancelled",
    roomName: room.name,
    roomSlug: room.slug,
    location: room.location,
    date: r.date,
    startHour: r.startHour,
    bookerName: r.bookerName,
    createdAt: r.createdAt.toISOString(),
    upcoming: !isInPast(r.date, r.startHour),
  }));
}

export async function getReservation(sessionId: string, id: string): Promise<ReservationView | null> {
  const all = await listReservations(sessionId);
  return all.find((r) => r.id === id) ?? null;
}

export async function cancelReservation(sessionId: string, id: string) {
  const uuidish = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidish.test(id)) throw new AppError("NOT_FOUND", "Reservation not found.", 404);
  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.reservations)
    .where(and(eq(schema.reservations.id, id), eq(schema.reservations.sessionId, sessionId)));
  if (!row) throw new AppError("NOT_FOUND", "Reservation not found.", 404);
  if (row.status === "cancelled") return;
  if (isInPast(row.date, row.startHour)) {
    throw new AppError("CONFLICT", "Past reservations can't be cancelled.", 409);
  }
  await db
    .update(schema.reservations)
    .set({ status: "cancelled" })
    .where(eq(schema.reservations.id, id));
}
