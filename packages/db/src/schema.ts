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

export const eventSnapshots = pgTable(
  "event_snapshots",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    source: varchar("source", { length: 64 }).notNull(),
    title: varchar("title", { length: 128 }).notNull(),
    detail: text("detail").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    originMetadata: text("origin_metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byAt: index("event_snapshots_by_at_idx").on(table.at),
    bySourceAt: index("event_snapshots_by_source_at_idx").on(table.source, table.at),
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
    byCreatedAt: index("automations_by_created_at_idx").on(table.createdAt),
    byUpdatedAt: index("automations_by_updated_at_idx").on(table.updatedAt),
    byName: index("automations_by_name_idx").on(table.name),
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
    byStatusStarted: index("automation_runs_by_status_started_idx").on(table.status, table.startedAt),
  }),
);

export const clients = pgTable(
  "clients",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatus: index("clients_by_status_idx").on(table.status),
    byCreatedAt: index("clients_by_created_at_idx").on(table.createdAt),
    byUpdatedAt: index("clients_by_updated_at_idx").on(table.updatedAt),
    byName: index("clients_by_name_idx").on(table.name),
  }),
);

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

export const invoices = pgTable(
  "invoices",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    clientId: varchar("client_id", { length: 64 })
      .notNull()
      .references(() => clients.id),
    dealId: varchar("deal_id", { length: 64 }).references(() => deals.id),
    number: varchar("number", { length: 64 }).notNull(),
    amountDue: numeric("amount_due", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("USD"),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byDueStatus: index("invoices_by_due_status_idx").on(table.dueDate, table.status),
    byClient: index("invoices_by_client_idx").on(table.clientId),
    byDeal: index("invoices_by_deal_idx").on(table.dealId),
    byUpdatedAt: index("invoices_by_updated_at_idx").on(table.updatedAt),
    byNumber: index("invoices_by_number_idx").on(table.number),
    byStatus: index("invoices_by_status_idx").on(table.status),
  }),
);

export const paymentSchedules = pgTable(
  "payment_schedules",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    invoiceId: varchar("invoice_id", { length: 64 })
      .notNull()
      .references(() => invoices.id),
    cadence: varchar("cadence", { length: 128 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    enabled: integer("enabled").notNull().default(1),
    requireApproval: integer("require_approval").notNull().default(1),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    leaseOwner: varchar("lease_owner", { length: 128 }),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byNextRunEnabled: index("payment_schedules_by_next_run_enabled_idx").on(table.nextRunAt, table.enabled),
    byInvoice: index("payment_schedules_by_invoice_idx").on(table.invoiceId),
  }),
);

export const approvals = pgTable(
  "approvals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    actionType: varchar("action_type", { length: 64 }).notNull(),
    resourceId: varchar("resource_id", { length: 64 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("pending"),
    payload: text("payload").notNull(),
    approvedBy: text("approved_by"),
    rejectedReason: text("rejected_reason"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    consumedBy: text("consumed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatus: index("approvals_by_status_idx").on(table.status),
  }),
);

export const paymentReminders = pgTable(
  "payment_reminders",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    scheduleId: varchar("schedule_id", { length: 64 })
      .notNull()
      .references(() => paymentSchedules.id),
    invoiceId: varchar("invoice_id", { length: 64 })
      .notNull()
      .references(() => invoices.id),
    clientId: varchar("client_id", { length: 64 })
      .notNull()
      .references(() => clients.id),
    status: varchar("status", { length: 24 }).notNull().default("queued"),
    channel: varchar("channel", { length: 24 }).notNull().default("email"),
    reminderType: varchar("reminder_type", { length: 24 }).notNull().default("upcoming"),
    approvalId: varchar("approval_id", { length: 64 }).references(() => approvals.id),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    retries: integer("retries").notNull().default(0),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byStatusCreated: index("payment_reminders_by_status_created_idx").on(table.status, table.createdAt),
    byInvoice: index("payment_reminders_by_invoice_idx").on(table.invoiceId),
    bySchedule: index("payment_reminders_by_schedule_idx").on(table.scheduleId),
  }),
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    actor: text("actor").notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }).notNull(),
    metadata: text("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEntity: index("audit_logs_by_entity_idx").on(table.entityType, table.entityId),
    byAction: index("audit_logs_by_action_idx").on(table.action),
  }),
);
