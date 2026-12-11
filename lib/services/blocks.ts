import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb, schema } from "../db";
import { today } from "../time";
import { AppError, BlockInputSchema, parseBody, parseDateInput } from "../validation";
import { getRoomBySlug } from "./rooms";

export type BlockView = {
  id: string;
  roomSlug: string | null;
  roomName: string;
  date: string;
  startHour: number;
  endHour: number;
  reason: string;
};

export async function listBlocks(): Promise<BlockView[]> {
  const rows = await getDb()
    .select({ b: schema.blockedTimes, room: schema.rooms })
    .from(schema.blockedTimes)
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.blockedTimes.roomId))
    .where(gte(schema.blockedTimes.date, today()))
    .orderBy(asc(schema.blockedTimes.date), asc(schema.blockedTimes.startHour));

  return rows.map(({ b, room }) => ({
    id: b.id,
    roomSlug: room?.slug ?? null,
    roomName: room?.name ?? "All rooms",
    date: b.date,
    startHour: b.startHour,
    endHour: b.endHour,
    reason: b.reason,
  }));
}

export async function createBlock(body: unknown) {
  const input = parseBody(BlockInputSchema, body);

  const date = parseDateInput(input.date);
  if (!date.ok) throw new AppError(date.code, date.message, 400, { issues: [{ field: "date", message: date.message }] });
  if (input.endHour <= input.startHour) {
    throw new AppError("INVALID_REQUEST", "End hour must be after the start hour.", 400, {
      issues: [{ field: "endHour", message: "End hour must be after the start hour." }],
    });
  }

  let roomId: number | null = null;
  if (input.roomSlug !== "all") {
    const room = await getRoomBySlug(input.roomSlug);
    if (!room) throw new AppError("NOT_FOUND", "Unknown room.", 404);
    roomId = room.id;
  }

  const db = getDb();

  // Don't silently block over people's reservations - tell the admin about them.
  const clashes = await db
    .select({ id: schema.reservations.id, startHour: schema.reservations.startHour, roomId: schema.reservations.roomId })
    .from(schema.reservations)
    .where(
      and(
        eq(schema.reservations.date, date.date),
        eq(schema.reservations.status, "confirmed"),
        gte(schema.reservations.startHour, input.startHour),
        lt(schema.reservations.startHour, input.endHour),
        roomId === null ? undefined : eq(schema.reservations.roomId, roomId),
      ),
    );
  if (clashes.length > 0) {
    throw new AppError(
      "CONFLICT",
      `${clashes.length} confirmed reservation${clashes.length > 1 ? "s" : ""} already exist in that period. Cancel or move them first.`,
      409,
    );
  }

  try {
    const [row] = await db
      .insert(schema.blockedTimes)
      .values({ roomId, date: date.date, startHour: input.startHour, endHour: input.endHour, reason: input.reason })
      .returning();
    return row;
  } catch (err) {
    const msg = String((err as Error).message) + String((err as { cause?: Error }).cause?.message ?? "");
    if (msg.includes("block_over_reservation")) {
      throw new AppError("CONFLICT", "A reservation was just made in that period.", 409);
    }
    throw err;
  }
}

export async function deleteBlock(id: string) {
  const uuidish = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidish.test(id)) throw new AppError("NOT_FOUND", "Block not found.", 404);
  await getDb().delete(schema.blockedTimes).where(eq(schema.blockedTimes.id, id));
}
