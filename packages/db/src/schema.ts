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

export const settings = pgTable(
  "settings",
  {
    key: varchar("key", { length: 128 }).primaryKey(),
    value: text("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byKey: index("settings_by_key_idx").on(table.key),
  }),
);

export const drafts = pgTable(
  "drafts",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    conversationId: varchar("conversation_id", { length: 64 }).notNull(),
    kind: varchar("kind", { length: 64 }).notNull(),
    summary: text("summary").notNull(),
    payload: text("payload").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => ({
    byConversationStatus: index("drafts_by_conversation_status_idx").on(table.conversationId, table.status),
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

export const automations = pgTable(
  "automations",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: text("name").notNull(),
    task: text("task").notNull(),
    integrations: text("integrations").notNull().default("[]"),
    schedule: varchar("schedule", { length: 128 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    enabled: integer("enabled").notNull().default(1),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    notifyConversationId: varchar("notify_conversation_id", { length: 64 }),
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEnabledNextRun: index("automations_by_enabled_next_run_idx").on(table.enabled, table.nextRunAt),
  }),
);

export const automationRuns = pgTable(
  "automation_runs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    automationId: varchar("automation_id", { length: 64 })
      .notNull()
      .references(() => automations.id),
    status: varchar("status", { length: 24 }).notNull(),
    result: text("result"),
    error: text("error"),
    agentId: varchar("agent_id", { length: 64 }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => ({
    byAutomation: index("automation_runs_by_automation_idx").on(table.automationId),
    byStarted: index("automation_runs_by_started_idx").on(table.startedAt),
  }),
);
