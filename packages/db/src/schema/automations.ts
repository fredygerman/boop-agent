import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const automations = pgTable(
  "automations",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: text("name").notNull(),
    task: text("task").notNull(),
    integrations: text("integrations").notNull().default("[]"),
    schedule: varchar("schedule", { length: 128 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    enabled: integer("enabled").notNull().default(1),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    notifyConversationId: varchar("notify_conversation_id", { length: 64 }),
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEnabledNextRun: index("automations_by_enabled_next_run_idx").on(table.enabled, table.nextRunAt),
    byCreatedAt: index("automations_by_created_at_idx").on(table.createdAt),
    byUpdatedAt: index("automations_by_updated_at_idx").on(table.updatedAt),
    byName: index("automations_by_name_idx").on(table.name),
  }),
);
