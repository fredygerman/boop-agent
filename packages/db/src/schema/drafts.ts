import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const drafts = pgTable(
  "drafts",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 }).notNull(),
    kind: varchar("kind", { length: 64 }).notNull(),
    summary: text("summary").notNull(),
    payload: text("payload").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => ({
    byConversationStatus: index("drafts_by_conversation_status_idx").on(table.conversationId, table.status),
  }),
);
