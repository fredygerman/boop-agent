import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { memories } from "./memories";

export const memoryEmbeddings = pgTable(
  "memory_embeddings",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    memoryId: varchar("memory_id", { length: 64 })
      .notNull()
      .references(() => memories.id),
    embedding: text("embedding").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byMemory: index("memory_embeddings_by_memory_idx").on(table.memoryId),
    ivfflatIdx: index("memory_embeddings_ivfflat_idx")
      .using("ivfflat", sql`(embedding::vector(1024)) vector_cosine_ops`)
      .with({ lists: "100" }),
  }),
);
