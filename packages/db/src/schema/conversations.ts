import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const conversations = pgTable("conversations", {
  id: varchar("id", { length: 64 }).primaryKey(),
  title: text("title"),
  summary: text("summary"),
  messageCount: integer("message_count").notNull().default(0),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
});
