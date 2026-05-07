import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const approvals = pgTable(
  "approvals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    actionType: varchar("action_type", { length: 64 }).notNull(),
    resourceId: varchar("resource_id", { length: 64 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    payload: text("payload").notNull(),
    approvedBy: text("approved_by"),
    rejectedReason: text("rejected_reason"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    consumedBy: text("consumed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatus: index("approvals_by_status_idx").on(table.status),
  }),
);
