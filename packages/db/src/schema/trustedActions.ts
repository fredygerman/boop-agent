import { index, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const trustedActions = pgTable(
  "trusted_actions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id),
    actionType: varchar("action_type", { length: 128 }).notNull(),
    resourceType: varchar("resource_type", { length: 128 }),
    category: varchar("category", { length: 64 }),
    signature: varchar("signature", { length: 255 }).notNull(),
    scope: text("scope").notNull(),
    isActive: varchar("is_active", { length: 8 }).notNull().default("true"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserActive: index("trusted_actions_by_user_active_idx").on(table.userId, table.isActive),
    byUserSignature: index("trusted_actions_by_user_signature_idx").on(table.userId, table.signature),
    byActionType: index("trusted_actions_by_action_type_idx").on(table.actionType),
  }),
);
