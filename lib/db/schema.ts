import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  capacity: integer("capacity").notNull(),
  layout: text("layout").notNull(),
  equipment: text("equipment").array().notNull().default(sql`'{}'::text[]`),
});

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: integer("room_id")
      .notNull()
      .references(() => rooms.id),
    date: date("date", { mode: "string" }).notNull(),
    startHour: smallint("start_hour").notNull(),
    // "owner": a guest cookie id, or u_<user id> once the person is signed in
    sessionId: text("session_id").notNull(),
    bookerName: text("booker_name").notNull(),
    status: text("status").notNull().default("confirmed"), // confirmed | cancelled
    draftId: uuid("draft_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // This is the thing that actually stops double booking: only one
    // confirmed reservation can exist for a room/date/hour. Cancelled rows
    // don't count so the slot becomes free again.
    uniqueIndex("reservations_one_confirmed_per_slot")
      .on(t.roomId, t.date, t.startHour)
      .where(sql`${t.status} = 'confirmed'`),
    index("reservations_session_idx").on(t.sessionId),
    check("reservations_hour_range", sql`${t.startHour} between 0 and 23`),
    check("reservations_status_values", sql`${t.status} in ('confirmed', 'cancelled')`),
  ],
);

export const blockedTimes = pgTable(
  "blocked_times",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // null roomId = the whole venue is closed for that period
    roomId: integer("room_id").references(() => rooms.id),
    date: date("date", { mode: "string" }).notNull(),
    startHour: smallint("start_hour").notNull(),
    endHour: smallint("end_hour").notNull(), // exclusive
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("blocked_times_date_idx").on(t.date),
    check("blocked_hours_valid", sql`${t.startHour} >= 0 and ${t.endHour} <= 24 and ${t.endHour} > ${t.startHour}`),
  ],
);

export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: text("session_id").notNull(),
    roomId: integer("room_id")
      .notNull()
      .references(() => rooms.id),
    date: date("date", { mode: "string" }).notNull(),
    startHour: smallint("start_hour").notNull(),
    // the search that led to this draft, so we can re-run it if the slot goes
    criteria: jsonb("criteria").notNull(),
    // open | confirmed | stale | superseded
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("drafts_session_idx").on(t.sessionId)],
);

export const conversations = pgTable(
  "assistant_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: text("session_id").notNull(),
    // fields we already know (date, fromHour, capacity, ...)
    collected: jsonb("collected").notNull().default(sql`'{}'::jsonb`),
    // fields we still need / could not understand
    unresolved: jsonb("unresolved").notNull().default(sql`'[]'::jsonb`),
    turns: integer("turns").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conversations_session_idx").on(t.sessionId)],
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(), // always stored lower case
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One row per signed-in browser. Only a hash of the cookie token is stored,
// so a leaked database dump can't be used to log in.
export const userSessions = pgTable(
  "user_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("user_sessions_user_idx").on(t.userId)],
);

export type Room = typeof rooms.$inferSelect;
export type Reservation = typeof reservations.$inferSelect;
export type BlockedTime = typeof blockedTimes.$inferSelect;
export type Draft = typeof drafts.$inferSelect;
