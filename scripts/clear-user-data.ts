// Removes everything people created (accounts, reservations, drafts, chats, admin blocks)
// but keeps the rooms and the demo seed data. Handy after poking around or running tests.
import "./env";
import { Pool } from "pg";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (.env.local)");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query("delete from reservations where session_id <> 'seed-data'");
  await pool.query("delete from drafts");
  await pool.query("delete from assistant_conversations");
  await pool.query("delete from blocked_times where reason not like 'Demo:%'");
  const users = await pool.query("delete from users"); // sign-in sessions go with them (cascade)
  console.log(`Cleared ${res.rowCount} reservations and ${users.rowCount} accounts, plus drafts, chats and admin blocks.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
