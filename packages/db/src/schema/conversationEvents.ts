import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { conversations } from "./conversations";

export const conversationEvents = pgTable(
  "conversation_events",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 })
      .notNull()
      .references(() => conversations.id),
    turnId: varchar("turn_id", { length: 64 }),
    type: varchar("type", { length: 32 }).notNull(),
    resourceType: varchar("resource_type", { length: 64 }),
    resourceId: varchar("resource_id", { length: 64 }),
    payload: text("payload").notNull().default("{}"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byConversation: index("conversation_events_by_conversation_idx").on(table.conversationId, table.createdAt),
    byConversationTurn: index("conversation_events_by_conversation_turn_idx").on(table.conversationId, table.turnId),
    byResource: index("conversation_events_by_resource_idx").on(table.resourceType, table.resourceId),
  }),
);
