import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { parseRuntimeEnv } from "@boop/config";

const env = parseRuntimeEnv(process.env);

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export const db = drizzle(pool);
