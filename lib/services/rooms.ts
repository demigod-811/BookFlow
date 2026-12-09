import { and, asc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "../db";
import type { Room } from "../db/schema";

export type RoomFilters = {
  q?: string;
  minCapacity?: number;
  equipment?: string[];
  layout?: string;
};

export async function listRooms(filters: RoomFilters = {}): Promise<Room[]> {
  const db = getDb();
  const conditions = [];

  if (filters.q?.trim()) {
    const like = `%${filters.q.trim().replace(/[%_]/g, "")}%`;
    conditions.push(
      or(
        ilike(schema.rooms.name, like),
        ilike(schema.rooms.description, like),
        ilike(schema.rooms.location, like),
      ),
    );
  }
  if (filters.minCapacity) conditions.push(gte(schema.rooms.capacity, filters.minCapacity));
  if (filters.layout) conditions.push(eq(schema.rooms.layout, filters.layout));
  if (filters.equipment?.length) {
    // "@>" = the room's equipment array contains every selected item
    conditions.push(sql`${schema.rooms.equipment} @> ${sql`ARRAY[${sql.join(
      filters.equipment.map((e) => sql`${e}`),
      sql`, `,
    )}]::text[]`}`);
  }

  return db
    .select()
    .from(schema.rooms)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(schema.rooms.capacity), asc(schema.rooms.name));
}

export async function getRoomBySlug(slug: string): Promise<Room | null> {
  const [room] = await getDb().select().from(schema.rooms).where(eq(schema.rooms.slug, slug)).limit(1);
  return room ?? null;
}
