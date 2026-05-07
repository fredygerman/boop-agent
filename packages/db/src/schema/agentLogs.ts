import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { executionAgents } from "./executionAgents";

export const agentLogs = pgTable(
  "agent_logs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    agentId: varchar("agent_id", { length: 64 })
      .notNull()
      .references(() => executionAgents.id),
    logType: varchar("log_type", { length: 32 }).notNull(),
    toolName: text("tool_name"),
    accounts: text("accounts"),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byAgent: index("agent_logs_by_agent_idx").on(table.agentId),
  }),
);
