import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { invoices } from "./invoices";

export const paymentSchedules = pgTable(
  "payment_schedules",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    invoiceId: varchar("invoice_id", { length: 64 })
      .notNull()
      .references(() => invoices.id),
    cadence: varchar("cadence", { length: 128 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    enabled: integer("enabled").notNull().default(1),
    requireApproval: integer("require_approval").notNull().default(1),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byNextRunEnabled: index("payment_schedules_by_next_run_enabled_idx").on(table.nextRunAt, table.enabled),
    byInvoice: index("payment_schedules_by_invoice_idx").on(table.invoiceId),
  }),
);
