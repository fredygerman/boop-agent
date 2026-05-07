import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { clients } from "./clients";
import { invoices } from "./invoices";
import { users } from "./users";

export const transactions = pgTable(
  "transactions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).references(() => users.id),
    clientId: varchar("client_id", { length: 64 }).references(() => clients.id),
    invoiceId: varchar("invoice_id", { length: 64 }).references(() => invoices.id),
    type: varchar("type", { length: 24 }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("USD"),
    category: text("category"),
    counterparty: text("counterparty"),
    description: text("description"),
    paymentMethod: text("payment_method"),
    source: varchar("source", { length: 24 }).notNull().default("manual"),
    status: varchar("status", { length: 24 }).notNull().default("posted"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byOccurredAt: index("transactions_by_occurred_at_idx").on(table.occurredAt),
    byTypeOccurred: index("transactions_by_type_occurred_idx").on(table.type, table.occurredAt),
    byClient: index("transactions_by_client_idx").on(table.clientId),
    byInvoice: index("transactions_by_invoice_idx").on(table.invoiceId),
    byUserOccurred: index("transactions_by_user_occurred_idx").on(table.userId, table.occurredAt),
  }),
);
