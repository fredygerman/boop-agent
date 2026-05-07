import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { clients } from "./clients";
import { deals } from "./deals";

export const invoices = pgTable(
  "invoices",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    clientId: varchar("client_id", { length: 64 })
      .notNull()
      .references(() => clients.id),
    dealId: varchar("deal_id", { length: 64 }).references(() => deals.id),
    number: varchar("number", { length: 64 }).notNull(),
    amountDue: numeric("amount_due", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("USD"),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byDueStatus: index("invoices_by_due_status_idx").on(table.dueDate, table.status),
    byClient: index("invoices_by_client_idx").on(table.clientId),
    byDeal: index("invoices_by_deal_idx").on(table.dealId),
    byUpdatedAt: index("invoices_by_updated_at_idx").on(table.updatedAt),
    byNumber: index("invoices_by_number_idx").on(table.number),
    byStatus: index("invoices_by_status_idx").on(table.status),
  }),
);
