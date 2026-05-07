import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { clients } from "./clients";
import { invoices } from "./invoices";
import { paymentSchedules } from "./paymentSchedules";
import { approvals } from "./approvals";

export const paymentReminders = pgTable(
  "payment_reminders",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    scheduleId: varchar("schedule_id", { length: 64 })
      .notNull()
      .references(() => paymentSchedules.id),
    invoiceId: varchar("invoice_id", { length: 64 })
      .notNull()
      .references(() => invoices.id),
    clientId: varchar("client_id", { length: 64 })
      .notNull()
      .references(() => clients.id),
    status: varchar("status", { length: 24 }).notNull().default("queued"),
    channel: varchar("channel", { length: 24 }).notNull().default("email"),
    reminderType: varchar("reminder_type", { length: 24 }).notNull().default("upcoming"),
    approvalId: varchar("approval_id", { length: 64 }).references(() => approvals.id),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    retries: integer("retries").notNull().default(0),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatusCreated: index("payment_reminders_by_status_created_idx").on(table.status, table.createdAt),
    byInvoice: index("payment_reminders_by_invoice_idx").on(table.invoiceId),
    bySchedule: index("payment_reminders_by_schedule_idx").on(table.scheduleId),
  }),
);
