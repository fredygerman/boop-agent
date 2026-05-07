import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const clients = pgTable(
  "clients",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatus: index("clients_by_status_idx").on(table.status),
    byCreatedAt: index("clients_by_created_at_idx").on(table.createdAt),
    byUpdatedAt: index("clients_by_updated_at_idx").on(table.updatedAt),
    byName: index("clients_by_name_idx").on(table.name),
  }),
);
