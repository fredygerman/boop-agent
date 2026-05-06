import { index, integer, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const conversations = pgTable("conversations", {
  id: varchar("id", { length: 64 }).primaryKey(),
  title: text("title"),
  summary: text("summary"),
  messageCount: integer("message_count").notNull().default(0),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable(
  "messages",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 })
      .notNull()
      .references(() => conversations.id),
    role: varchar("role", { length: 16 }).notNull(),
    content: text("content").notNull(),
    agentId: varchar("agent_id", { length: 64 }),
    turnId: varchar("turn_id", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byConversation: index("messages_by_conversation_idx").on(table.conversationId),
  }),
);

export const executionAgents = pgTable("execution_agents", {
  id: varchar("id", { length: 64 }).primaryKey(),
  conversationId: varchar("conversation_id", { length: 64 }),
  name: text("name").notNull(),
  task: text("task").notNull(),
  status: varchar("status", { length: 24 }).notNull(),
  result: text("result"),
  error: text("error"),
  mcpServers: text("mcp_servers").notNull().default("[]"),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
  cacheCreationTokens: integer("cache_creation_tokens").notNull().default(0),
  costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const agentLogs = pgTable(
  "agent_logs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    agentId: varchar("agent_id", { length: 64 })
      .notNull()
      .references(() => executionAgents.id),
    logType: varchar("log_type", { length: 32 }).notNull(),
    toolName: text("tool_name"),
    accounts: text("accounts"),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byAgent: index("agent_logs_by_agent_idx").on(table.agentId),
  }),
);

export const usageRecords = pgTable(
  "usage_records",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    source: varchar("source", { length: 64 }).notNull(),
    conversationId: varchar("conversation_id", { length: 64 }),
    turnId: varchar("turn_id", { length: 64 }),
    agentId: varchar("agent_id", { length: 64 }),
    model: varchar("model", { length: 128 }).notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheCreationTokens: integer("cache_creation_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    durationMs: integer("duration_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byConversation: index("usage_records_by_conversation_idx").on(table.conversationId),
    byAgent: index("usage_records_by_agent_idx").on(table.agentId),
  }),
);

export const sendblueDedup = pgTable(
  "sendblue_dedup",
  {
    handle: varchar("handle", { length: 255 }).primaryKey(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byHandle: index("sendblue_dedup_by_handle_idx").on(table.handle),
  }),
);

export const memories = pgTable(
  "memories",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    content: text("content").notNull(),
    tier: varchar("tier", { length: 16 }).notNull(),
    segment: varchar("segment", { length: 32 }).notNull(),
    lifecycle: varchar("lifecycle", { length: 16 }).notNull().default("active"),
    importance: integer("importance").notNull().default(5),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byLifecycle: index("memories_by_lifecycle_idx").on(table.lifecycle),
  }),
);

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
