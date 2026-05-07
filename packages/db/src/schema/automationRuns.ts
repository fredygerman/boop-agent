import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { automations } from "./automations";

export const automationRuns = pgTable(
  "automation_runs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    automationId: varchar("automation_id", { length: 64 })
      .notNull()
      .references(() => automations.id),
    status: varchar("status", { length: 24 }).notNull(),
    result: text("result"),
    error: text("error"),
    agentId: varchar("agent_id", { length: 64 }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => ({
    byAutomation: index("automation_runs_by_automation_idx").on(table.automationId),
    byStarted: index("automation_runs_by_started_idx").on(table.startedAt),
    byStatusStarted: index("automation_runs_by_status_started_idx").on(table.status, table.startedAt),
  }),
);
