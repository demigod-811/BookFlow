import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Next's dev server reloads modules a lot, so keep a single pool on globalThis
// instead of opening a new set of connections every time.
const globalForPg = globalThis as unknown as { __bookflowPool?: Pool };

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  }
  if (!globalForPg.__bookflowPool) {
    globalForPg.__bookflowPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
    });
  }
  return globalForPg.__bookflowPool;
}

type Db = ReturnType<typeof drizzle<typeof schema>>;
let cached: Db | undefined;

export function getDb(): Db {
  if (!cached) cached = drizzle(getPool(), { schema });
  return cached;
}

export { schema };
