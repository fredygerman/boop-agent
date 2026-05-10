import { index, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const tasks = pgTable(
  "tasks",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).notNull().references(() => users.id),
    title: text("title").notNull(),
    notes: text("notes"),
    status: varchar("status", { length: 16 }).notNull().default("open"),
    priority: varchar("priority", { length: 16 }).notNull().default("medium"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserStatus: index("tasks_by_user_status_idx").on(table.userId, table.status),
    byUserDueDate: index("tasks_by_user_due_date_idx").on(table.userId, table.dueDate),
    byPriority: index("tasks_by_priority_idx").on(table.priority),
    byCreated: index("tasks_by_created_idx").on(table.createdAt),
  }),
);
