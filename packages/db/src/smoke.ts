import "./env-setup.js";
import { sql } from "drizzle-orm";
import { db, pool } from "./client.js";

async function main() {
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);
  await db.execute(sql`SELECT 1`);
  await db.execute(sql`SELECT '[1,0,0]'::vector <-> '[0,1,0]'::vector AS distance`);
  await pool.end();
  console.log("db smoke check complete");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
