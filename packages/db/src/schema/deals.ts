import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { clients } from "./clients";

export const deals = pgTable(
  "deals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    clientId: varchar("client_id", { length: 64 })
      .notNull()
      .references(() => clients.id),
    title: text("title").notNull(),
    stage: varchar("stage", { length: 24 }).notNull().default("lead"),
    owner: text("owner"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull().default("0"),
    currency: varchar("currency", { length: 8 }).notNull().default("USD"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStageUpdated: index("deals_by_stage_updated_idx").on(table.stage, table.updatedAt),
    byClient: index("deals_by_client_idx").on(table.clientId),
    byUpdatedAt: index("deals_by_updated_at_idx").on(table.updatedAt),
    byCreatedAt: index("deals_by_created_at_idx").on(table.createdAt),
    byTitle: index("deals_by_title_idx").on(table.title),
  }),
);
