import { index, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const dailyExpenseNotes = pgTable(
  "daily_expense_notes",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id),
    noteDate: varchar("note_date", { length: 10 }).notNull(),
    body: text("body").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserDate: uniqueIndex("daily_expense_notes_by_user_date_uidx").on(table.userId, table.noteDate),
    byDate: index("daily_expense_notes_by_date_idx").on(table.noteDate),
  }),
);
