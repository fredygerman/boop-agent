import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { conversations } from "./conversations";

export const messages = pgTable(
  "messages",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 })
      .notNull()
      .references(() => conversations.id),
    role: varchar("role", { length: 16 }).notNull(),
    content: text("content").notNull(),
    agentId: varchar("agent_id", { length: 64 }),
    turnId: varchar("turn_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byConversation: index("messages_by_conversation_idx").on(table.conversationId),
  }),
);
