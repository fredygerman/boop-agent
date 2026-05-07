import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const sendblueDedup = pgTable(
  "sendblue_dedup",
  {
    handle: varchar("handle", { length: 255 }).primaryKey(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byHandle: index("sendblue_dedup_by_handle_idx").on(table.handle),
  }),
);
