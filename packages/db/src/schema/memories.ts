import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const memories = pgTable(
  "memories",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    content: text("content").notNull(),
    tier: varchar("tier", { length: 16 }).notNull(),
    segment: varchar("segment", { length: 32 }).notNull(),
    lifecycle: varchar("lifecycle", { length: 16 }).notNull().default("active"),
    importance: integer("importance").notNull().default(5),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byLifecycle: index("memories_by_lifecycle_idx").on(table.lifecycle),
  }),
);
