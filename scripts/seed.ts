import "./env";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../lib/db/schema";
import { addDays, today } from "../lib/time";


const SEED_SESSION = "seed-data";

const rooms = [
  {
    slug: "focus-pod-1",
    name: "Focus Pod 1",
    description: "A quiet one-person pod for calls and deep work. Door seals fully.",
    location: "Library, Level 1",
    capacity: 1,
    layout: "pod",
    equipment: ["step-free"],
  },
  {
    slug: "podcast-booth",
    name: "Podcast Booth",
    description: "Sound-treated booth with three mics and a mixing desk.",
    location: "Media Block, Ground floor",
    capacity: 3,
    layout: "pod",
    equipment: ["sound-system", "step-free"],
  },
  {
    slug: "huddle-room",
    name: "Huddle Room",
    description: "Small room for stand-ups and pair work, with a wall-mounted screen.",
    location: "Innovation Hub, Level 2",
    capacity: 4,
    layout: "open-plan",
    equipment: ["whiteboard", "video-call"],
  },
  {
    slug: "studio-a",
    name: "Studio A",
    description: "Bright studio for rehearsals and small workshops. Movable furniture.",
    location: "Arts Building, Level 1",
    capacity: 6,
    layout: "open-plan",
    equipment: ["sound-system", "whiteboard", "step-free"],
  },
  {
    slug: "maker-lounge",
    name: "Maker Lounge",
    description: "Standing-height benches around a U of desks. Good for hack nights.",
    location: "Innovation Hub, Level 1",
    capacity: 8,
    layout: "u-shape",
    equipment: ["standing-desks", "projector", "whiteboard", "step-free"],
  },
  {
    slug: "boardroom",
    name: "Boardroom",
    description: "Ten-seat table with a video-call setup. Used for society meetings and interviews.",
    location: "Admin Block, Level 3",
    capacity: 10,
    layout: "boardroom",
    equipment: ["projector", "video-call", "whiteboard"],
  },
  {
    slug: "seminar-room",
    name: "Seminar Room",
    description: "Classroom-style rows facing a projector. Fits a full tutorial group.",
    location: "Lecture Block, Level 2",
    capacity: 16,
    layout: "classroom",
    equipment: ["projector", "whiteboard", "video-call", "step-free"],
  },
  {
    slug: "workshop-lab",
    name: "Workshop Lab",
    description: "Big open floor for workshops, demos and showcase days.",
    location: "Engineering Block, Ground floor",
    capacity: 20,
    layout: "open-plan",
    equipment: ["projector", "sound-system", "standing-desks", "step-free"],
  },
];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (.env.local)");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  for (const room of rooms) {
    await db
      .insert(schema.rooms)
      .values(room)
      .onConflictDoUpdate({ target: schema.rooms.slug, set: room });
  }
  console.log(`Seeded ${rooms.length} rooms.`);

  if (process.argv.includes("--demo")) {
    // some pre-existing bookings so the calendars don't look empty
    await db.delete(schema.reservations).where(eq(schema.reservations.sessionId, SEED_SESSION));
    await db.execute(sql`delete from blocked_times where reason like 'Demo:%'`);

    const all = await db.select().from(schema.rooms);
    const bySlug = new Map(all.map((r) => [r.slug, r.id]));
    const start = today();

    const demo: { slug: string; offset: number; hour: number; who: string }[] = [
      { slug: "huddle-room", offset: 0, hour: 15, who: "CS Society" },
      { slug: "huddle-room", offset: 0, hour: 16, who: "CS Society" },
      { slug: "studio-a", offset: 0, hour: 15, who: "Drama Club" },
      { slug: "maker-lounge", offset: 0, hour: 17, who: "Hack Night crew" },
      { slug: "boardroom", offset: 1, hour: 10, who: "Placement cell" },
      { slug: "boardroom", offset: 1, hour: 11, who: "Placement cell" },
      { slug: "seminar-room", offset: 1, hour: 14, who: "Prof. Rao's tutorial" },
      { slug: "podcast-booth", offset: 1, hour: 15, who: "Radio team" },
      { slug: "studio-a", offset: 2, hour: 9, who: "Dance Club" },
      { slug: "huddle-room", offset: 2, hour: 15, who: "Project group 7" },
    ];
    for (const d of demo) {
      const roomId = bySlug.get(d.slug);
      if (!roomId) continue;
      await db
        .insert(schema.reservations)
        .values({
          roomId,
          date: addDays(start, d.offset),
          startHour: d.hour,
          sessionId: SEED_SESSION,
          bookerName: d.who,
        })
        .onConflictDoNothing();
    }

    await db.insert(schema.blockedTimes).values({
      roomId: bySlug.get("workshop-lab")!,
      date: addDays(start, 3),
      startHour: 8,
      endHour: 20,
      reason: "Demo: floor repainting",
    });
    console.log("Added demo reservations and one blocked day.");
  }

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
