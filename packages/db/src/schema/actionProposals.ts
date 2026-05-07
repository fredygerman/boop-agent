import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const actionProposals = pgTable(
  "action_proposals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 }).notNull(),
    userId: varchar("user_id", { length: 64 }).references(() => users.id),
    category: varchar("category", { length: 32 }).notNull(),
    actionType: varchar("action_type", { length: 64 }).notNull(),
    resourceType: varchar("resource_type", { length: 64 }),
    resourceId: varchar("resource_id", { length: 64 }),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    payload: text("payload").notNull(),
    before: text("before"),
    after: text("after"),
    riskLevel: varchar("risk_level", { length: 16 }).notNull().default("low"),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by"),
    executionResult: text("execution_result"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserStatus: index("action_proposals_by_user_status_idx").on(table.userId, table.status),
    byConversationStatus: index("action_proposals_by_conversation_status_idx").on(table.conversationId, table.status),
    byStatusCreated: index("action_proposals_by_status_created_idx").on(table.status, table.createdAt),
    byResource: index("action_proposals_by_resource_idx").on(table.resourceType, table.resourceId),
  }),
);
