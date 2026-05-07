import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const eventSnapshots = pgTable(
  "event_snapshots",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    source: varchar("source", { length: 64 }).notNull(),
    title: varchar("title", { length: 128 }).notNull(),
    detail: text("detail").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    originMetadata: text("origin_metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byAt: index("event_snapshots_by_at_idx").on(table.at),
    bySourceAt: index("event_snapshots_by_source_at_idx").on(table.source, table.at),
  }),
);
