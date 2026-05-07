import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const generalReminders = pgTable(
  "general_reminders",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 })
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    detail: text("detail"),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    notifyEmail: integer("notify_email").notNull().default(1),
    notifyPush: integer("notify_push").notNull().default(1),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    lastError: text("last_error"),
    retries: integer("retries").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserCreated: index("general_reminders_by_user_created_idx").on(table.userId, table.createdAt),
    byStatusDue: index("general_reminders_by_status_due_idx").on(table.status, table.dueAt),
    bySnoozedUntil: index("general_reminders_by_snoozed_until_idx").on(table.snoozedUntil),
  }),
);
