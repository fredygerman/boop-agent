import { index, integer, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const homeAssistantSettings = pgTable(
  "home_assistant_settings",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id),
    baseUrl: text("base_url").notNull(),
    accessToken: text("access_token").notNull(),
    enabled: integer("enabled").notNull().default(1),
    lastCheckAt: timestamp("last_check_at", { withTimezone: true }),
    lastCheckOk: integer("last_check_ok"),
    lastCheckMessage: text("last_check_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUser: uniqueIndex("home_assistant_settings_by_user_uidx").on(table.userId),
    byEnabled: index("home_assistant_settings_by_enabled_idx").on(table.enabled),
  }),
);
