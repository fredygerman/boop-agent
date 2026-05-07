import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const verifications = pgTable(
  "verifications",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byIdentifier: index("verifications_by_identifier_idx").on(table.identifier),
    byExpires: index("verifications_by_expires_idx").on(table.expiresAt),
  }),
);
