import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    emailVerified: integer("email_verified").notNull().default(0),
    image: text("image"),
    role: varchar("role", { length: 32 }).notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEmail: index("users_by_email_idx").on(table.email),
  }),
);
