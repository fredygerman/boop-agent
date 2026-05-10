import { and, asc, desc, eq, gte, ilike, inArray, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@boop/db";
import {
  agentLogs,
  actionProposals,
  approvals,
  auditLogs,
  automationRuns,
  automations,
  clients,
  conversations,
  deals,
  engagementAuditEvents,
  engagementLedgerEntries,
  engagementParticipants,
  engagements,
  drafts,
  eventSnapshots,
  generalReminders,
  notifications,
  executionAgents,
  invoices,
  memories,
  memoryEmbeddings,
  messages,
  paymentReminders,
  paymentSchedules,
  pushSubscriptions,
  sendblueDedup,
  settings,
  sessions,
  transactions,
  users,
  verifications,
  accounts,
  usageRecords,
  conversationEvents,
  dailyExpenseNotes,
  tasks,
  trustedActions,
  homeAssistantSettings,
} from "@boop/db";
import { embed } from "./embeddings.js";
import { computeNextRunAt } from "./schedule.js";
import { assertAllowedSortBy, buildPageMeta, normalizePage, type PageMeta, type PageParams } from "./list-query.js";
import type {
  ActionProposalDTO,
  ActionProposalStatus,
  ActionRiskLevel,
  ChatMessageDTO,
  ConversationEventDTO,
  ConversationEventType,
  ConversationTimelineItemDTO,
  EngagementDTO,
  EngagementLedgerEntryDTO,
  EngagementParticipantDTO,
  EngagementSummaryDTO,
  ToolEventDTO,
  TaskDTO,
  TaskPriority,
  TaskStatus,
  TrustedActionRuleDTO,
  HomeAssistantConnectionTestDTO,
  HomeAssistantEntityDTO,
  HomeAssistantRoomDTO,
  HomeAssistantSceneDTO,
  HomeAssistantSettingsDTO,
  HomeAssistantActionRisk,
} from "@boop/types";
import { callHomeAssistantService, fetchHomeAssistantStates, testHomeAssistantConnection } from "./home-assistant.js";
import { decryptHomeAssistantToken, encryptHomeAssistantToken } from "./home-assistant-crypto.js";

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseJsonObject(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function serializeProposal(row: typeof actionProposals.$inferSelect): ActionProposalDTO {
  return {
    id: row.id,
    conversationId: row.conversationId,
    userId: row.userId,
    category: row.category,
    actionType: row.actionType,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    title: row.title,
    summary: row.summary,
    payload: parseJsonObject(row.payload) ?? {},
    before: parseJsonObject(row.before),
    after: parseJsonObject(row.after),
    riskLevel: row.riskLevel as ActionRiskLevel,
    status: row.status as ActionProposalStatus,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    resolvedBy: row.resolvedBy,
    executionResult: parseJsonObject(row.executionResult) ?? row.executionResult,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeTask(row: typeof tasks.$inferSelect): TaskDTO {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    notes: row.notes,
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    dueDate: row.dueDate?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeTrustedAction(row: typeof trustedActions.$inferSelect): TrustedActionRuleDTO {
  return {
    id: row.id,
    userId: row.userId,
    actionType: row.actionType,
    resourceType: row.resourceType,
    category: row.category,
    signature: row.signature,
    scope: parseJsonObject(row.scope) ?? {},
    isActive: row.isActive === "true",
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeProposalPayloadScope(payload: Record<string, unknown>) {
  const allow = ["type", "category", "paymentMethod", "counterparty", "resourceId", "id", "kind", "tool", "summary", "title", "domain", "service", "entityId", "sceneEntityId"];
  const scoped = Object.fromEntries(
    Object.entries(payload).filter(([key, value]) => allow.includes(key) && value !== undefined && value !== null && value !== ""),
  );
  return scoped;
}

function trustedSignatureForProposal(input: {
  actionType: string;
  category?: string | null;
  resourceType?: string | null;
  payload: Record<string, unknown>;
}) {
  const scope = normalizeProposalPayloadScope(input.payload);
  const signaturePayload = {
    actionType: input.actionType,
    category: input.category ?? null,
    resourceType: input.resourceType ?? null,
    scope,
  };
  const signature = JSON.stringify(signaturePayload);
  return { signature, scope };
}

function serializeHomeAssistantSettings(row: typeof homeAssistantSettings.$inferSelect): HomeAssistantSettingsDTO {
  return {
    userId: row.userId,
    baseUrl: row.baseUrl,
    tokenConfigured: Boolean(row.accessToken),
    enabled: row.enabled === 1,
    lastCheckAt: row.lastCheckAt?.toISOString() ?? null,
    lastCheckOk: row.lastCheckOk === null ? null : row.lastCheckOk === 1,
    lastCheckMessage: row.lastCheckMessage ?? null,
  };
}

function resolveEntityRoom(entity: { entity_id: string; attributes?: Record<string, unknown> }) {
  const attrs = entity.attributes ?? {};
  const room = attrs.room ?? attrs.area ?? attrs.area_name ?? attrs.location;
  if (typeof room === "string" && room.trim()) return room.trim();
  return "Unassigned";
}

function resolveEntityName(entity: { entity_id: string; attributes?: Record<string, unknown> }) {
  const attrs = entity.attributes ?? {};
  const friendly = attrs.friendly_name;
  if (typeof friendly === "string" && friendly.trim()) return friendly.trim();
  return entity.entity_id;
}

function normalizeHomeAssistantEntities(rows: Array<{ entity_id: string; state: string; attributes?: Record<string, unknown> }>): HomeAssistantEntityDTO[] {
  return rows.map((row) => {
    const [domain = "unknown"] = row.entity_id.split(".");
    return {
      entityId: row.entity_id,
      domain,
      name: resolveEntityName(row),
      room: resolveEntityRoom(row),
      state: row.state,
      available: row.state !== "unavailable",
      attributes: row.attributes ?? {},
    };
  });
}

export function classifyHomeAssistantActionRisk(input: { domain: string; service: string; entityId?: string }): HomeAssistantActionRisk {
  const domain = input.domain.toLowerCase();
  const service = input.service.toLowerCase();
  const entity = (input.entityId ?? "").toLowerCase();
  if (domain === "alarm_control_panel" || domain === "security_system") return "critical";
  if (domain === "lock" && /(unlock|open)/.test(service)) return "high";
  if ((domain === "cover" || entity.startsWith("cover.garage")) && /(open|unlock)/.test(service)) return "high";
  if (domain === "climate" || /(temperature|set_hvac_mode|set_preset_mode)/.test(service)) return "medium";
  return "low";
}

function serializeMessage(row: typeof messages.$inferSelect): ChatMessageDTO {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role as ChatMessageDTO["role"],
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

function serializeEngagement(row: typeof engagements.$inferSelect): EngagementDTO {
  return {
    id: row.id,
    userId: row.userId,
    clientId: row.clientId,
    dealId: row.dealId,
    title: row.title,
    type: row.type,
    status: row.status,
    currency: row.currency,
    description: row.description,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeEngagementParticipant(row: typeof engagementParticipants.$inferSelect): EngagementParticipantDTO {
  return {
    id: row.id,
    engagementId: row.engagementId,
    name: row.name,
    role: row.role,
    contact: row.contact,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeEngagementLedgerEntry(row: typeof engagementLedgerEntries.$inferSelect): EngagementLedgerEntryDTO {
  return {
    id: row.id,
    engagementId: row.engagementId,
    participantId: row.participantId,
    entryType: row.entryType,
    label: row.label,
    amount: String(row.amount),
    currency: row.currency,
    occurredAt: row.occurredAt.toISOString(),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeConversationEvent(row: typeof conversationEvents.$inferSelect): ConversationEventDTO {
  return {
    id: row.id,
    conversationId: row.conversationId,
    turnId: row.turnId,
    type: row.type as ConversationEventType,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    payload: parseJsonObject(row.payload) ?? {},
    createdAt: row.createdAt.toISOString(),
  };
}

async function ensureConversation(conversationId: string) {
  const existing = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(conversations).values({
      id: conversationId,
      messageCount: 0,
    });
  }

  return existing[0] ?? null;
}

export type EventDTO = {
  id: string;
  source: "message" | "agent_log" | "automation_run" | "usage" | "invoice" | "reminder" | "approval" | "event_snapshot";
  title: string;
  detail: string;
  at: string;
};

export async function saveMessage(input: {
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  agentId?: string;
  turnId?: string;
}) {
  const rowId = id("msg");
  const existing = await ensureConversation(input.conversationId);

  await db.insert(messages).values({
    id: rowId,
    conversationId: input.conversationId,
    role: input.role,
    content: input.content,
    agentId: input.agentId,
    turnId: input.turnId,
  });

  await db
    .update(conversations)
    .set({
      messageCount: (existing?.messageCount ?? 0) + 1,
      lastActivityAt: new Date(),
    })
    .where(eq(conversations.id, input.conversationId));
}

export async function recentMessages(conversationId: string, limit = 10) {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function listConversationsPage(input: PageParams & { search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.search) {
    predicates.push(
      or(
        ilike(conversations.id, `%${input.search}%`),
        ilike(conversations.title, `%${input.search}%`),
        ilike(conversations.summary, `%${input.search}%`),
      ),
    );
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    lastActivityAt: conversations.lastActivityAt,
    messageCount: conversations.messageCount,
    id: conversations.id,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "lastActivityAt");
  const sortDirection = input.order === "asc" ? asc(sortMap[sortBy]) : desc(sortMap[sortBy]);
  const rows = await db.select().from(conversations).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(conversations).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function listConversationMessagesPage(
  conversationId: string,
  input: PageParams & { order?: "asc" | "desc" },
) {
  const { page, pageSize, offset } = normalizePage(input);
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(input.order === "asc" ? asc(messages.createdAt) : desc(messages.createdAt))
    .limit(pageSize)
    .offset(offset);
  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(messages)
    .where(eq(messages.conversationId, conversationId));
  const total = countRows[0]?.count ?? 0;
  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function saveConversationEvent(input: {
  conversationId: string;
  turnId?: string | null;
  type: ConversationEventType;
  payload?: Record<string, unknown>;
  resourceType?: string | null;
  resourceId?: string | null;
}) {
  await ensureConversation(input.conversationId);
  const rowId = id("evt");
  await db.insert(conversationEvents).values({
    id: rowId,
    conversationId: input.conversationId,
    turnId: input.turnId ?? null,
    type: input.type,
    payload: JSON.stringify(input.payload ?? {}),
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
  });
  const rows = await db.select().from(conversationEvents).where(eq(conversationEvents.id, rowId)).limit(1);
  return serializeConversationEvent(rows[0]);
}

export async function listConversationTimelinePage(
  conversationId: string,
  input: PageParams & { order?: "asc" | "desc" },
) {
  const { page, pageSize, offset } = normalizePage(input);
  const [messageRows, eventRows, proposalRows] = await Promise.all([
    db.select().from(messages).where(eq(messages.conversationId, conversationId)),
    db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, conversationId)),
    db.select().from(actionProposals).where(eq(actionProposals.conversationId, conversationId)),
  ]);
  const proposalById = new Map(proposalRows.map((row) => [row.id, serializeProposal(row)]));
  const proposalEventIds = new Set(
    eventRows
      .filter((row) => row.type === "proposal_created" && row.resourceType === "action_proposal" && row.resourceId)
      .map((row) => row.resourceId as string),
  );

  const messageItems: ConversationTimelineItemDTO[] = messageRows.map((row) => ({
      id: `message:${row.id}`,
      type: "message" as const,
      turnId: row.turnId,
      at: row.createdAt.toISOString(),
      message: serializeMessage(row),
  }));
  const eventItems: ConversationTimelineItemDTO[] = eventRows.flatMap((row): ConversationTimelineItemDTO[] => {
      const event = serializeConversationEvent(row);
      if (event.type === "proposal_created" && event.resourceId) {
        const proposal = proposalById.get(event.resourceId);
        return proposal
          ? [{
              id: `proposal:${proposal.id}`,
              type: "proposal" as const,
              turnId: event.turnId,
              at: event.createdAt,
              proposal,
            }]
          : [];
      }
      if (event.type === "tool_event") {
        return [{
          id: `event:${event.id}`,
          type: "tool_event" as const,
          turnId: event.turnId,
          at: event.createdAt,
          event: event.payload as unknown as ToolEventDTO,
        }];
      }
      return [{
        id: `event:${event.id}`,
        type: event.type as "receipt" | "status" | "error",
        turnId: event.turnId,
        at: event.createdAt,
        event,
      }];
    });
  const fallbackProposalItems: ConversationTimelineItemDTO[] = proposalRows
    .filter((row) => !proposalEventIds.has(row.id))
    .map((row) => {
        const proposal = serializeProposal(row);
        return {
          id: `proposal:${proposal.id}`,
          type: "proposal" as const,
          turnId: null,
          at: proposal.createdAt,
          proposal,
        };
      });

  const items: ConversationTimelineItemDTO[] = [
    ...messageItems,
    ...eventItems,
    ...fallbackProposalItems,
  ];

  const orderDirection = input.order === "desc" ? -1 : 1;
  const typeOrder: Record<string, number> = { message: 0, status: 1, tool_event: 2, proposal: 3, receipt: 4, error: 5 };
  items.sort((a, b) => {
    const byTime = (new Date(a.at).getTime() - new Date(b.at).getTime()) * orderDirection;
    if (byTime !== 0) return byTime;
    return ((typeOrder[a.type] ?? 99) - (typeOrder[b.type] ?? 99)) * orderDirection;
  });

  const total = items.length;
  return {
    data: items.slice(offset, offset + pageSize),
    meta: buildPageMeta(page, pageSize, total),
  };
}

export async function pruneConversationEventsOlderThan(days: number, maxRows = 5000) {
  const safeDays = Number.isFinite(days) ? Math.max(1, Math.floor(days)) : 90;
  const safeMaxRows = Number.isFinite(maxRows) ? Math.max(100, Math.floor(maxRows)) : 5000;
  const pruned = await db.execute(sql`
    with old_events as (
      select id
      from conversation_events
      where created_at < now() - (${safeDays}::text || ' days')::interval
      order by created_at asc
      limit ${safeMaxRows}
    )
    delete from conversation_events e
    using old_events
    where e.id = old_events.id
    returning e.id
  `) as any;
  const rows = (pruned.rows ?? pruned) as Array<{ id?: string }>;
  return { deleted: rows.length, retentionDays: safeDays };
}

export async function createAgent(input: {
  agentId: string;
  conversationId?: string;
  name: string;
  task: string;
  mcpServers: string[];
}) {
  await db.insert(executionAgents).values({
    id: input.agentId,
    conversationId: input.conversationId,
    name: input.name,
    task: input.task,
    status: "spawned",
    mcpServers: JSON.stringify(input.mcpServers),
  });
}

export async function updateAgent(
  agentId: string,
  updates: Partial<{
    status: string;
    result: string;
    error: string;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheCreationTokens: number;
    costUsd: number;
    completedAt: Date;
  }>,
) {
  await db
    .update(executionAgents)
    .set({
      ...updates,
      costUsd: updates.costUsd?.toString() as any,
      ...(updates.status === "completed" || updates.status === "failed" || updates.status === "cancelled"
        ? { completedAt: updates.completedAt ?? new Date() }
        : {}),
    })
    .where(eq(executionAgents.id, agentId));
}

export async function addAgentLog(input: {
  agentId: string;
  logType: string;
  toolName?: string;
  accounts?: string[];
  content: string;
}) {
  await db.insert(agentLogs).values({
    id: id("alog"),
    agentId: input.agentId,
    logType: input.logType,
    toolName: input.toolName,
    accounts: input.accounts ? JSON.stringify(input.accounts) : undefined,
    content: input.content,
  });
}

export async function getAgent(agentId: string) {
  const rows = await db.select().from(executionAgents).where(eq(executionAgents.id, agentId)).limit(1);
  return rows[0] ?? null;
}

export async function listAgents(limit = 200) {
  return db.select().from(executionAgents).orderBy(desc(executionAgents.createdAt)).limit(limit);
}

export async function listRunningAgents(limit = 200) {
  return db
    .select()
    .from(executionAgents)
    .where(and(eq(executionAgents.status, "running")))
    .orderBy(desc(executionAgents.createdAt))
    .limit(limit);
}

export async function listAgentLogs(agentId: string, limit = 500) {
  return db
    .select()
    .from(agentLogs)
    .where(eq(agentLogs.agentId, agentId))
    .orderBy(asc(agentLogs.createdAt))
    .limit(limit);
}

export async function recordUsage(input: {
  source: string;
  conversationId?: string;
  turnId?: string;
  agentId?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  costUsd: number;
  durationMs: number;
}) {
  await db.insert(usageRecords).values({
    id: id("usage"),
    source: input.source,
    conversationId: input.conversationId,
    turnId: input.turnId,
    agentId: input.agentId,
    model: input.model,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    cacheReadTokens: input.cacheReadTokens,
    cacheCreationTokens: input.cacheCreationTokens,
    costUsd: input.costUsd.toString(),
    durationMs: input.durationMs,
  });
}

export async function claimSendblueHandle(handle: string): Promise<boolean> {
  try {
    await db.insert(sendblueDedup).values({ handle });
    return true;
  } catch {
    return false;
  }
}

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function getSettings() {
  const rows = await db.select().from(settings);
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export async function setSetting(key: string, value: string): Promise<void> {
  const existing = await getSetting(key);
  if (existing === null) {
    await db.insert(settings).values({ key, value });
    return;
  }
  await db.update(settings).set({ value, updatedAt: new Date() }).where(eq(settings.key, key));
}

export async function clearSetting(key: string): Promise<void> {
  await db.delete(settings).where(eq(settings.key, key));
}

export async function saveDraft(input: {
  conversationId: string;
  kind: string;
  summary: string;
  payload: string;
}): Promise<string> {
  const draftId = id("draft");
  await db.insert(drafts).values({
    id: draftId,
    conversationId: input.conversationId,
    kind: input.kind,
    summary: input.summary,
    payload: input.payload,
    status: "pending",
  });
  return draftId;
}

export async function listPendingDrafts(conversationId: string) {
  return db
    .select()
    .from(drafts)
    .where(and(eq(drafts.conversationId, conversationId), eq(drafts.status, "pending")))
    .orderBy(desc(drafts.createdAt));
}

export async function getDraft(draftId: string) {
  const rows = await db.select().from(drafts).where(eq(drafts.id, draftId)).limit(1);
  return rows[0] ?? null;
}

export async function setDraftStatus(draftId: string, status: "pending" | "sent" | "rejected") {
  await db
    .update(drafts)
    .set({ status, decidedAt: status === "pending" ? null : new Date() })
    .where(eq(drafts.id, draftId));
}

export async function createMemory(input: {
  content: string;
  tier?: string;
  segment?: string;
  importance?: number;
}) {
  const memoryId = id("mem");
  await db.insert(memories).values({
    id: memoryId,
    content: input.content,
    tier: input.tier ?? "long",
    segment: input.segment ?? "context",
    importance: input.importance ?? 5,
  });

  const emb = await embed(input.content);
  if (emb) {
    await db.insert(memoryEmbeddings).values({
      id: id("memb"),
      memoryId,
      embedding: JSON.stringify(emb),
    });
  }

  return memoryId;
}

export async function searchMemories(query: string, limit = 12) {
  return db
    .select()
    .from(memories)
    .where(and(eq(memories.lifecycle, "active"), ilike(memories.content, `%${query}%`)))
    .orderBy(desc(memories.createdAt))
    .limit(limit);
}

export async function hybridRecallMemories(query: string, limit = 12) {
  const vector = await embed(query);
  let vectorRows: Array<{ memoryId: string; content: string; tier: string; segment: string; importance: number; score: number }> = [];

  if (vector) {
    vectorRows = await db.execute(sql`
      select
        m.id as "memoryId",
        m.content,
        m.tier,
        m.segment,
        m.importance,
        (1 - ((me.embedding)::vector(1024) <=> ${JSON.stringify(vector)}::vector(1024))) as score
      from memory_embeddings me
      join memories m on m.id = me.memory_id
      where m.lifecycle = 'active'
      order by (me.embedding)::vector(1024) <=> ${JSON.stringify(vector)}::vector(1024)
      limit ${limit}
    `) as any;
  }

  const keywordRows = await searchMemories(query, limit);
  const merged = new Map<string, { memoryId: string; content: string; tier: string; segment: string; importance: number; score: number }>();

  for (const row of vectorRows) {
    merged.set(row.memoryId, row);
  }
  for (const row of keywordRows) {
    const existing = merged.get(row.id);
    if (existing) {
      existing.score = Math.max(existing.score, 0.6);
    } else {
      merged.set(row.id, {
        memoryId: row.id,
        content: row.content,
        tier: row.tier,
        segment: row.segment,
        importance: row.importance,
        score: 0.5,
      });
    }
  }

  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function listMemories(limit = 200) {
  return db.select().from(memories).orderBy(desc(memories.createdAt)).limit(limit);
}

export async function getMemoryGraph(limit = 200) {
  const rows = await listMemories(limit);
  return {
    nodes: rows.map((m) => ({
      id: m.id,
      label: m.content.slice(0, 50),
      segment: m.segment,
      tier: m.tier,
      importance: m.importance,
    })),
    links: rows
      .filter((m) => Boolean(m.segment))
      .map((m) => ({ source: `segment:${m.segment}`, target: m.id })),
  };
}

export async function countMemoriesByTier() {
  const rows = await db.select().from(memories);
  const out = { short: 0, long: 0, permanent: 0 };
  for (const row of rows) {
    if (row.tier === "short") out.short += 1;
    if (row.tier === "long") out.long += 1;
    if (row.tier === "permanent") out.permanent += 1;
  }
  return out;
}

function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}


export async function listAutomationsPage(input: PageParams & { search?: string; enabled?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.search) {
    predicates.push(or(ilike(automations.name, `%${input.search}%`), ilike(automations.task, `%${input.search}%`)));
  }
  if (input.enabled === "true") predicates.push(eq(automations.enabled, 1));
  if (input.enabled === "false") predicates.push(eq(automations.enabled, 0));
  const where = predicates.length ? and(...predicates) : undefined;

  const sortMap: Record<string, any> = {
    createdAt: automations.createdAt,
    updatedAt: automations.updatedAt,
    name: automations.name,
    nextRunAt: automations.nextRunAt,
    enabled: automations.enabled,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "createdAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db.select().from(automations).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(automations).where(where);
  const total = countRows[0]?.count ?? 0;

  return {
    data: rows.map((r) => ({ ...r, integrations: parseJsonArray(r.integrations), enabled: Boolean(r.enabled) })),
    meta: buildPageMeta(page, pageSize, total),
  };
}

export async function listAutomations(limit = 200) {
  const page = await listAutomationsPage({ page: 1, pageSize: limit, sortBy: "createdAt", order: "desc" });
  return page.data;
}

export async function createAutomation(input: {
  name: string;
  task: string;
  integrations?: string[];
  schedule: string;
  timezone?: string;
  enabled?: boolean;
  notifyConversationId?: string;
}) {
  const rowId = id("auto");
  await db.insert(automations).values({
    id: rowId,
    name: input.name,
    task: input.task,
    integrations: JSON.stringify(input.integrations ?? []),
    schedule: input.schedule,
    timezone: input.timezone ?? "UTC",
    enabled: input.enabled === false ? 0 : 1,
    nextRunAt: input.enabled === false ? null : computeNextRunAt(input.schedule, input.timezone ?? "UTC"),
    notifyConversationId: input.notifyConversationId,
  });
  const rows = await db.select().from(automations).where(eq(automations.id, rowId)).limit(1);
  const row = rows[0];
  return { ...row, integrations: parseJsonArray(row.integrations), enabled: Boolean(row.enabled) };
}

export async function updateAutomation(
  automationId: string,
  updates: Partial<{
    name: string;
    task: string;
    integrations: string[];
    schedule: string;
    timezone: string;
    enabled: boolean;
    notifyConversationId: string | null;
  }>,
) {
  const currentRows = await db.select().from(automations).where(eq(automations.id, automationId)).limit(1);
  const current = currentRows[0];
  if (!current) return null;
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.task !== undefined) patch.task = updates.task;
  if (updates.integrations !== undefined) patch.integrations = JSON.stringify(updates.integrations);
  if (updates.schedule !== undefined) patch.schedule = updates.schedule;
  if (updates.timezone !== undefined) patch.timezone = updates.timezone;
  if (updates.enabled !== undefined) patch.enabled = updates.enabled ? 1 : 0;
  if (updates.notifyConversationId !== undefined) patch.notifyConversationId = updates.notifyConversationId;
  if (updates.schedule !== undefined || updates.enabled !== undefined) {
    const nextSchedule = String(patch.schedule ?? current.schedule);
    const nextTz = String(patch.timezone ?? current.timezone);
    patch.nextRunAt = updates.enabled === false ? null : computeNextRunAt(nextSchedule, nextTz);
  }

  await db.update(automations).set(patch as any).where(eq(automations.id, automationId));
  const rows = await db.select().from(automations).where(eq(automations.id, automationId)).limit(1);
  return { ...rows[0], integrations: parseJsonArray(rows[0].integrations), enabled: Boolean(rows[0].enabled) };
}

export async function deleteAutomation(automationId: string) {
  await db.delete(automations).where(eq(automations.id, automationId));
}

export async function listAutomationRunsPage(input: PageParams & { status?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.status) predicates.push(eq(automationRuns.status, input.status));
  if (input.search) {
    predicates.push(or(ilike(automationRuns.automationId, `%${input.search}%`), ilike(automationRuns.agentId, `%${input.search}%`)));
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    startedAt: automationRuns.startedAt,
    completedAt: automationRuns.completedAt,
    status: automationRuns.status,
    automationId: automationRuns.automationId,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "startedAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db.select().from(automationRuns).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(automationRuns).where(where);
  const total = countRows[0]?.count ?? 0;

  return {
    data: rows,
    meta: buildPageMeta(page, pageSize, total),
  };
}

export async function listAutomationRuns(limit = 200) {
  const page = await listAutomationRunsPage({ page: 1, pageSize: limit, sortBy: "startedAt", order: "desc" });
  return page.data;
}

export async function claimDueAutomations(workerId: string, limit = 10) {
  const claimed = await db.execute(sql`
    with due as (
      select id
      from automations
      where enabled = 1
        and next_run_at is not null
        and next_run_at <= now()
        and (lease_expires_at is null or lease_expires_at < now())
      order by next_run_at asc
      limit ${limit}
      for update skip locked
    )
    update automations a
      set lease_owner = ${workerId},
          lease_expires_at = now() + interval '60 seconds',
          updated_at = now()
    from due
    where a.id = due.id
    returning a.*
  `) as any;

  return (claimed.rows ?? claimed).map((r: any) => ({
    ...r,
    integrations: parseJsonArray(r.integrations),
    enabled: Boolean(r.enabled),
  }));
}

export async function createAutomationRun(automationId: string) {
  const runId = id("arun");
  await db.insert(automationRuns).values({
    id: runId,
    automationId,
    status: "running",
    startedAt: new Date(),
  });
  return runId;
}

export async function completeAutomationRun(input: {
  runId: string;
  automationId: string;
  status: "completed" | "failed";
  result?: string;
  error?: string;
  agentId?: string;
  schedule: string;
}) {
  const automationRows = await db
    .select({ timezone: automations.timezone })
    .from(automations)
    .where(eq(automations.id, input.automationId))
    .limit(1);
  const timezone = automationRows[0]?.timezone ?? "UTC";

  await db
    .update(automationRuns)
    .set({
      status: input.status,
      result: input.result,
      error: input.error,
      agentId: input.agentId,
      completedAt: new Date(),
    })
    .where(eq(automationRuns.id, input.runId));

  await db
    .update(automations)
    .set({
      lastRunAt: new Date(),
      nextRunAt: computeNextRunAt(input.schedule, timezone),
      leaseOwner: null,
      leaseExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(automations.id, input.automationId));
}

export async function releaseAutomationLease(automationId: string) {
  await db
    .update(automations)
    .set({ leaseOwner: null, leaseExpiresAt: null, updatedAt: new Date() })
    .where(eq(automations.id, automationId));
}

export async function listEvents(limit = 200): Promise<EventDTO[]> {
  const [messageRows, agentRows, runRows, usageRows, invoiceRows, reminderRows, approvalRows, snapshotRows] = await Promise.all([
    db.select().from(messages).orderBy(desc(messages.createdAt)).limit(limit),
    db.select().from(agentLogs).orderBy(desc(agentLogs.createdAt)).limit(limit),
    db.select().from(automationRuns).orderBy(desc(automationRuns.startedAt)).limit(limit),
    db.select().from(usageRecords).orderBy(desc(usageRecords.createdAt)).limit(limit),
    db.select().from(invoices).orderBy(desc(invoices.updatedAt)).limit(limit),
    db.select().from(paymentReminders).orderBy(desc(paymentReminders.updatedAt)).limit(limit),
    db.select().from(approvals).orderBy(desc(approvals.createdAt)).limit(limit),
    db.select().from(eventSnapshots).orderBy(desc(eventSnapshots.at)).limit(limit),
  ]);

  const events: EventDTO[] = [
    ...messageRows.map((row) => ({
      id: `msg:${row.id}`,
      source: "message" as const,
      title: `${row.role} message`,
      detail: row.content.slice(0, 240),
      at: row.createdAt.toISOString(),
    })),
    ...agentRows.map((row) => ({
      id: `alog:${row.id}`,
      source: "agent_log" as const,
      title: row.logType,
      detail: row.content.slice(0, 240),
      at: row.createdAt.toISOString(),
    })),
    ...runRows.map((row) => ({
      id: `arun:${row.id}`,
      source: "automation_run" as const,
      title: `Automation ${row.status}`,
      detail: row.result || row.error || row.automationId,
      at: row.startedAt.toISOString(),
    })),
    ...usageRows.map((row) => ({
      id: `usage:${row.id}`,
      source: "usage" as const,
      title: `${row.model}`,
      detail: `in:${row.inputTokens} out:${row.outputTokens} $${row.costUsd}`,
      at: row.createdAt.toISOString(),
    })),
    ...invoiceRows.map((row) => ({
      id: `invoice:${row.id}`,
      source: "invoice" as const,
      title: `invoice_${row.status}`,
      detail: `${row.number} due ${row.dueDate.toISOString()}`,
      at: row.updatedAt.toISOString(),
    })),
    ...reminderRows.map((row) => ({
      id: `reminder:${row.id}`,
      source: "reminder" as const,
      title: row.status === "sent" ? "reminder_sent" : "reminder_queued",
      detail: `${row.reminderType} ${row.channel}`,
      at: row.updatedAt.toISOString(),
    })),
    ...approvalRows.map((row) => ({
      id: `approval:${row.id}`,
      source: "approval" as const,
      title: row.status === "pending" ? "approval_requested" : "approval_resolved",
      detail: `${row.actionType} for ${row.resourceId}`,
      at: (row.resolvedAt ?? row.createdAt).toISOString(),
    })),
    ...snapshotRows.map((row) => ({
      id: `snapshot:${row.id}`,
      source: "event_snapshot" as const,
      title: row.title,
      detail: row.detail,
      at: row.at.toISOString(),
    })),
  ];

  events.sort((a, b) => (a.at < b.at ? 1 : -1));
  return events.slice(0, limit);
}

export async function listEventsPage(input: PageParams & { source?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }): Promise<{ data: EventDTO[]; meta: PageMeta }> {
  const { page, pageSize } = normalizePage(input);
  const fullLimit = Math.max(500, page * pageSize * 3);
  const all = await listEvents(fullLimit);

  const filtered = all.filter((evt) => {
    if (input.source && evt.source !== input.source) return false;
    if (input.search) {
      const q = input.search.toLowerCase();
      return evt.title.toLowerCase().includes(q) || evt.detail.toLowerCase().includes(q) || evt.source.toLowerCase().includes(q);
    }
    return true;
  });

  const sortBy = assertAllowedSortBy(input.sortBy, ["at", "source"], "at");
  const order = input.order === "asc" ? "asc" : "desc";
  filtered.sort((a, b) => {
    const left = sortBy === "source" ? a.source : a.at;
    const right = sortBy === "source" ? b.source : b.at;
    if (left === right) return 0;
    if (order === "asc") return left < right ? -1 : 1;
    return left > right ? -1 : 1;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const data = filtered.slice(start, start + pageSize);
  return { data, meta: buildPageMeta(page, pageSize, total) };
}

export async function backfillMissingMemoryEmbeddings(limit = 100) {
  const existing = await db.select().from(memoryEmbeddings);
  const embeddedMemoryIds = new Set(existing.map((e) => e.memoryId));
  const allMemories = await db.select().from(memories).where(eq(memories.lifecycle, "active")).limit(limit);

  let embedded = 0;
  for (const mem of allMemories) {
    if (embeddedMemoryIds.has(mem.id)) continue;
    const vec = await embed(mem.content);
    if (!vec) continue;
    await db.insert(memoryEmbeddings).values({ id: id("memb"), memoryId: mem.id, embedding: JSON.stringify(vec) });
    embedded += 1;
  }
  return { embedded };
}

export async function listClientsPage(input: PageParams & { status?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.status) predicates.push(eq(clients.status, input.status));
  if (input.search) {
    predicates.push(or(ilike(clients.name, `%${input.search}%`), ilike(clients.email, `%${input.search}%`), ilike(clients.phone, `%${input.search}%`)));
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    createdAt: clients.createdAt,
    updatedAt: clients.updatedAt,
    name: clients.name,
    status: clients.status,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "createdAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db.select().from(clients).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(clients).where(where);
  const total = countRows[0]?.count ?? 0;

  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function listClients(limit = 200) {
  const page = await listClientsPage({ page: 1, pageSize: limit, sortBy: "createdAt", order: "desc" });
  return page.data;
}

export async function createClient(input: {
  name: string;
  email?: string;
  phone?: string;
  status?: string;
  notes?: string;
}) {
  const rowId = id("client");
  await db.insert(clients).values({
    id: rowId,
    name: input.name,
    email: input.email,
    phone: input.phone,
    status: input.status ?? "active",
    notes: input.notes,
  });
  const rows = await db.select().from(clients).where(eq(clients.id, rowId)).limit(1);
  return rows[0];
}

export async function updateClient(clientId: string, updates: Partial<{ name: string; email: string | null; phone: string | null; status: string; notes: string | null }>) {
  await db.update(clients).set({ ...updates, updatedAt: new Date() }).where(eq(clients.id, clientId));
  const rows = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  return rows[0] ?? null;
}

export async function listDealsPage(input: PageParams & { stage?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.stage) predicates.push(eq(deals.stage, input.stage));
  if (input.search) {
    predicates.push(or(ilike(deals.title, `%${input.search}%`), ilike(deals.owner, `%${input.search}%`), ilike(deals.clientId, `%${input.search}%`)));
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    updatedAt: deals.updatedAt,
    createdAt: deals.createdAt,
    title: deals.title,
    stage: deals.stage,
    amount: deals.amount,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "updatedAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db.select().from(deals).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(deals).where(where);
  const total = countRows[0]?.count ?? 0;

  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function listDeals(limit = 300) {
  const page = await listDealsPage({ page: 1, pageSize: limit, sortBy: "updatedAt", order: "desc" });
  return page.data;
}

export async function createDeal(input: {
  clientId: string;
  title: string;
  stage?: string;
  owner?: string;
  amount?: number;
  currency?: string;
  notes?: string;
}) {
  const rowId = id("deal");
  await db.insert(deals).values({
    id: rowId,
    clientId: input.clientId,
    title: input.title,
    stage: input.stage ?? "lead",
    owner: input.owner,
    amount: (input.amount ?? 0).toString(),
    currency: input.currency ?? "USD",
    notes: input.notes,
  });
  const rows = await db.select().from(deals).where(eq(deals.id, rowId)).limit(1);
  return rows[0];
}

export async function updateDeal(dealId: string, updates: Partial<{ title: string; stage: string; owner: string | null; amount: number; currency: string; notes: string | null }>) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.stage !== undefined) patch.stage = updates.stage;
  if (updates.owner !== undefined) patch.owner = updates.owner;
  if (updates.amount !== undefined) patch.amount = updates.amount.toString();
  if (updates.currency !== undefined) patch.currency = updates.currency;
  if (updates.notes !== undefined) patch.notes = updates.notes;
  await db.update(deals).set(patch as any).where(eq(deals.id, dealId));
  const rows = await db.select().from(deals).where(eq(deals.id, dealId)).limit(1);
  return rows[0] ?? null;
}

const ALLOWED_INVOICE_STATUS: Record<string, string[]> = {
  draft: ["issued", "cancelled"],
  issued: ["paid", "overdue", "cancelled"],
  overdue: ["paid", "cancelled"],
  paid: [],
  cancelled: [],
};

export async function listInvoicesPage(input: PageParams & { status?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.status) predicates.push(eq(invoices.status, input.status));
  if (input.search) {
    predicates.push(or(ilike(invoices.number, `%${input.search}%`), ilike(invoices.clientId, `%${input.search}%`), ilike(invoices.currency, `%${input.search}%`)));
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    dueDate: invoices.dueDate,
    updatedAt: invoices.updatedAt,
    number: invoices.number,
    status: invoices.status,
    amountDue: invoices.amountDue,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "dueDate");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db.select().from(invoices).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(invoices).where(where);
  const total = countRows[0]?.count ?? 0;

  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function listInvoices(limit = 400) {
  const page = await listInvoicesPage({ page: 1, pageSize: limit, sortBy: "dueDate", order: "desc" });
  return page.data;
}

export async function createInvoice(input: {
  clientId: string;
  dealId?: string;
  number: string;
  amountDue: number;
  currency?: string;
  dueDate: string;
  status?: string;
  notes?: string;
}) {
  const rowId = id("inv");
  await db.insert(invoices).values({
    id: rowId,
    clientId: input.clientId,
    dealId: input.dealId,
    number: input.number,
    amountDue: input.amountDue.toString(),
    currency: input.currency ?? "USD",
    dueDate: new Date(input.dueDate),
    status: input.status ?? "draft",
    issuedAt: input.status === "issued" ? new Date() : null,
    paidAt: input.status === "paid" ? new Date() : null,
    notes: input.notes,
  });
  await addAuditLog({
    actor: "system",
    action: "invoice_created",
    entityType: "invoice",
    entityId: rowId,
    metadata: { number: input.number, amountDue: input.amountDue },
  });
  const rows = await db.select().from(invoices).where(eq(invoices.id, rowId)).limit(1);
  return rows[0];
}

export async function updateInvoice(invoiceId: string, updates: Partial<{ number: string; amountDue: number; currency: string; dueDate: string; status: string; notes: string | null }>) {
  const existing = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  const invoice = existing[0];
  if (!invoice) return null;

  if (updates.status && updates.status !== invoice.status) {
    const allowed = ALLOWED_INVOICE_STATUS[invoice.status] ?? [];
    if (!allowed.includes(updates.status)) {
      throw new Error(`invalid invoice status transition: ${invoice.status} -> ${updates.status}`);
    }
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.number !== undefined) patch.number = updates.number;
  if (updates.amountDue !== undefined) patch.amountDue = updates.amountDue.toString();
  if (updates.currency !== undefined) patch.currency = updates.currency;
  if (updates.dueDate !== undefined) patch.dueDate = new Date(updates.dueDate);
  if (updates.status !== undefined) {
    patch.status = updates.status;
    if (updates.status === "issued") patch.issuedAt = invoice.issuedAt ?? new Date();
    if (updates.status === "paid") patch.paidAt = new Date();
  }
  if (updates.notes !== undefined) patch.notes = updates.notes;

  await db.update(invoices).set(patch as any).where(eq(invoices.id, invoiceId));
  const rows = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
  await addAuditLog({
    actor: "system",
    action: "invoice_updated",
    entityType: "invoice",
    entityId: invoiceId,
    metadata: updates,
  });
  return rows[0] ?? null;
}

export async function createPaymentSchedule(input: {
  invoiceId: string;
  cadence: string;
  timezone?: string;
  enabled?: boolean;
  requireApproval?: boolean;
}) {
  const rowId = id("ps");
  await db.insert(paymentSchedules).values({
    id: rowId,
    invoiceId: input.invoiceId,
    cadence: input.cadence,
    timezone: input.timezone ?? "UTC",
    enabled: input.enabled === false ? 0 : 1,
    requireApproval: input.requireApproval === false ? 0 : 1,
    nextRunAt: input.enabled === false ? null : computeNextRunAt(input.cadence, input.timezone ?? "UTC"),
  });
  const rows = await db.select().from(paymentSchedules).where(eq(paymentSchedules.id, rowId)).limit(1);
  return rows[0];
}

export async function listPaymentReminders(limit = 500) {
  return db.select().from(paymentReminders).orderBy(desc(paymentReminders.createdAt)).limit(limit);
}

export async function listApprovals(limit = 300) {
  return db.select().from(approvals).orderBy(desc(approvals.createdAt)).limit(limit);
}

export async function listApprovalsPage(input: PageParams & { status?: string; consumed?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);

  const predicates: any[] = [];
  if (input.status) predicates.push(eq(approvals.status, input.status));
  if (input.consumed === "yes") predicates.push(sql`${approvals.consumedAt} is not null`);
  if (input.consumed === "no") predicates.push(sql`${approvals.consumedAt} is null`);
  if (input.search) predicates.push(or(ilike(approvals.actionType, `%${input.search}%`), ilike(approvals.resourceId, `%${input.search}%`)));

  const where = predicates.length ? and(...predicates) : undefined;
  const sortMap: Record<string, any> = {
    createdAt: approvals.createdAt,
    status: approvals.status,
    actionType: approvals.actionType,
    resourceId: approvals.resourceId,
    approvedBy: approvals.approvedBy,
    consumedAt: approvals.consumedAt,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "createdAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db
    .select()
    .from(approvals)
    .where(where)
    .orderBy(sortDirection)
    .limit(pageSize)
    .offset(offset);
  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(approvals)
    .where(where);

  const total = countRows[0]?.count ?? 0;
  return {
    data: rows,
    meta: buildPageMeta(page, pageSize, total),
  };
}

export async function listPaymentRemindersPage(input: PageParams & { status?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);

  const predicates: any[] = [];
  if (input.status) predicates.push(eq(paymentReminders.status, input.status));
  if (input.search) predicates.push(or(ilike(paymentReminders.reminderType, `%${input.search}%`), ilike(paymentReminders.invoiceId, `%${input.search}%`)));
  const where = predicates.length ? and(...predicates) : undefined;

  const sortMap: Record<string, any> = {
    createdAt: paymentReminders.createdAt,
    status: paymentReminders.status,
    reminderType: paymentReminders.reminderType,
    invoiceId: paymentReminders.invoiceId,
    channel: paymentReminders.channel,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "createdAt");
  const sortColumn = sortMap[sortBy];
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const rows = await db
    .select()
    .from(paymentReminders)
    .where(where)
    .orderBy(sortDirection)
    .limit(pageSize)
    .offset(offset);
  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(paymentReminders)
    .where(where);
  const total = countRows[0]?.count ?? 0;

  return {
    data: rows,
    meta: buildPageMeta(page, pageSize, total),
  };
}

export async function createGeneralReminder(input: {
  userId: string;
  title: string;
  detail?: string;
  dueAt: string;
  notifyEmail?: boolean;
  notifyPush?: boolean;
}) {
  const rowId = id("gr");
  await db.insert(generalReminders).values({
    id: rowId,
    userId: input.userId,
    title: input.title,
    detail: input.detail,
    dueAt: new Date(input.dueAt),
    notifyEmail: input.notifyEmail === false ? 0 : 1,
    notifyPush: input.notifyPush === false ? 0 : 1,
    status: "pending",
  });
  const rows = await db.select().from(generalReminders).where(eq(generalReminders.id, rowId)).limit(1);
  return rows[0];
}

export async function updateGeneralReminder(
  reminderId: string,
  patch: Partial<{
    title: string;
    detail: string | null;
    status: string;
    dueAt: string;
    snoozedUntil: string | null;
    notifyEmail: boolean;
    notifyPush: boolean;
  }>,
) {
  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.detail !== undefined) update.detail = patch.detail;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.dueAt !== undefined) update.dueAt = new Date(patch.dueAt);
  if (patch.snoozedUntil !== undefined) update.snoozedUntil = patch.snoozedUntil ? new Date(patch.snoozedUntil) : null;
  if (patch.notifyEmail !== undefined) update.notifyEmail = patch.notifyEmail ? 1 : 0;
  if (patch.notifyPush !== undefined) update.notifyPush = patch.notifyPush ? 1 : 0;
  await db.update(generalReminders).set(update as any).where(eq(generalReminders.id, reminderId));
  const rows = await db.select().from(generalReminders).where(eq(generalReminders.id, reminderId)).limit(1);
  return rows[0] ?? null;
}

export async function listGeneralRemindersPage(input: PageParams & { userId: string; status?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [eq(generalReminders.userId, input.userId)];
  if (input.status) predicates.push(eq(generalReminders.status, input.status));
  if (input.search) predicates.push(or(ilike(generalReminders.title, `%${input.search}%`), ilike(generalReminders.detail, `%${input.search}%`)));
  const where = and(...predicates);
  const sortMap: Record<string, any> = {
    createdAt: generalReminders.createdAt,
    dueAt: generalReminders.dueAt,
    status: generalReminders.status,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "dueAt");
  const sortDirection = input.order === "asc" ? asc(sortMap[sortBy]) : desc(sortMap[sortBy]);
  const rows = await db.select().from(generalReminders).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(generalReminders).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function listUnifiedRemindersPage(input: PageParams & { userId: string; status?: string; search?: string; order?: "asc" | "desc" }) {
  const general = await listGeneralRemindersPage({
    userId: input.userId,
    page: 1,
    pageSize: 500,
    status: input.status,
    search: input.search,
    order: input.order,
    sortBy: "dueAt",
  });
  const payment = await listPaymentRemindersPage({
    page: 1,
    pageSize: 500,
    status: input.status,
    search: input.search,
    sortBy: "createdAt",
    order: input.order,
  });
  const merged = [
    ...general.data.map((row) => ({
      id: row.id,
      sourceType: "general" as const,
      title: row.title,
      detail: row.detail,
      status: row.status,
      dueAt: (row.snoozedUntil ?? row.dueAt).toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
    ...payment.data.map((row) => ({
      id: row.id,
      sourceType: "payment" as const,
      title: `Invoice reminder ${row.invoiceId}`,
      detail: `${row.reminderType} via ${row.channel}`,
      status: row.status,
      dueAt: row.updatedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
  ].sort((a, b) =>
    input.order === "asc"
      ? a.dueAt.localeCompare(b.dueAt)
      : b.dueAt.localeCompare(a.dueAt),
  );
  const { page, pageSize, offset } = normalizePage(input);
  return {
    data: merged.slice(offset, offset + pageSize),
    meta: buildPageMeta(page, pageSize, merged.length),
  };
}

export async function listDueGeneralReminders(limit = 100) {
  return db
    .select()
    .from(generalReminders)
    .where(
      and(
        inArray(generalReminders.status, ["pending", "snoozed"]),
        lte(sql`coalesce(${generalReminders.snoozedUntil}, ${generalReminders.dueAt})`, new Date()),
      ),
    )
    .orderBy(asc(generalReminders.dueAt))
    .limit(limit);
}

export async function createNotification(input: { userId: string; sourceType: string; sourceId: string; title: string; body: string }) {
  const rowId = id("notif");
  await db.insert(notifications).values({
    id: rowId,
    userId: input.userId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    title: input.title,
    body: input.body,
  });
  const rows = await db.select().from(notifications).where(eq(notifications.id, rowId)).limit(1);
  return rows[0];
}

export async function listNotificationsPage(input: PageParams & { userId: string; unreadOnly?: boolean }) {
  const { page, pageSize, offset } = normalizePage(input);
  const where = input.unreadOnly
    ? and(eq(notifications.userId, input.userId), sql`${notifications.readAt} is null`)
    : eq(notifications.userId, input.userId);
  const rows = await db.select().from(notifications).where(where).orderBy(desc(notifications.createdAt)).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(notifications).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function upsertPushSubscription(input: { userId: string; endpoint: string; p256dh: string; auth: string }) {
  const existing = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, input.endpoint)).limit(1);
  if (existing[0]) {
    await db
      .update(pushSubscriptions)
      .set({
        userId: input.userId,
        p256dh: input.p256dh,
        auth: input.auth,
        updatedAt: new Date(),
      })
      .where(eq(pushSubscriptions.endpoint, input.endpoint));
  } else {
    await db.insert(pushSubscriptions).values({
      id: id("push"),
      userId: input.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
    });
  }
}

export async function deletePushSubscription(userId: string, endpoint: string) {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

export async function listPushSubscriptionsByUser(userId: string) {
  return db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
}

export async function getUserById(userId: string) {
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return rows[0] ?? null;
}

export async function getFinanceReport(input: { agingAsOf?: string }) {
  const now = input.agingAsOf ? new Date(input.agingAsOf) : new Date();
  const invoiceRows = await db.select().from(invoices);
  const reminderRows = await db.select().from(paymentReminders);

  let overdueCount = 0;
  let dueSoonCount = 0;
  const aging = {
    current: 0,
    days_1_30: 0,
    days_31_60: 0,
    days_61_90: 0,
    days_90_plus: 0,
  };

  for (const invoice of invoiceRows) {
    if (invoice.status === "paid" || invoice.status === "cancelled") continue;
    const diffDays = Math.floor((now.getTime() - invoice.dueDate.getTime()) / 86_400_000);
    if (diffDays > 0) overdueCount += 1;
    if (diffDays <= 0 && diffDays >= -7) dueSoonCount += 1;
    if (diffDays <= 0) aging.current += 1;
    else if (diffDays <= 30) aging.days_1_30 += 1;
    else if (diffDays <= 60) aging.days_31_60 += 1;
    else if (diffDays <= 90) aging.days_61_90 += 1;
    else aging.days_90_plus += 1;
  }

  const sent = reminderRows.filter((r) => r.status === "sent").length;
  const failed = reminderRows.filter((r) => r.status === "failed").length;
  const deliveryRate = sent + failed > 0 ? sent / (sent + failed) : 0;

  return {
    overdueCount,
    dueSoonCount,
    reminderDeliveryRate: deliveryRate,
    reminderSent: sent,
    reminderFailed: failed,
    aging,
  };
}

export async function getAgentFinanceSummary() {
  const now = new Date();
  const soon = new Date(now.getTime() + 7 * 86_400_000);
  const openStatuses = ["issued", "overdue"];

  const [overdueRows, dueSoonRows, expectedRows, approvalRows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(and(inArray(invoices.status, openStatuses), lte(invoices.dueDate, now))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(and(inArray(invoices.status, openStatuses), sql`${invoices.dueDate} > ${now}`, lte(invoices.dueDate, soon))),
    db
      .select({
        amount: sql<string>`coalesce(sum(${invoices.amountDue}), 0)::text`,
        currency: sql<string>`coalesce(max(${invoices.currency}), 'USD')`,
      })
      .from(invoices)
      .where(and(inArray(invoices.status, openStatuses), lte(invoices.dueDate, soon))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(approvals)
      .where(eq(approvals.status, "pending")),
  ]);

  return {
    overdueCount: overdueRows[0]?.count ?? 0,
    dueSoonCount: dueSoonRows[0]?.count ?? 0,
    expectedAmount: expectedRows[0]?.amount ?? "0",
    expectedCurrency: expectedRows[0]?.currency ?? "USD",
    pendingApprovalsCount: approvalRows[0]?.count ?? 0,
  };
}

export async function listTransactionsPage(input: PageParams & { userId?: string; limit?: number; type?: string; search?: string; order?: "asc" | "desc" }) {
  const requestedPageSize = input.limit ?? input.pageSize ?? 20;
  const { page, pageSize, offset } = normalizePage({ ...input, pageSize: requestedPageSize });
  const predicates: any[] = [];
  if (input.userId) predicates.push(eq(transactions.userId, input.userId));
  if (input.type) predicates.push(eq(transactions.type, input.type));
  if (input.search) {
    predicates.push(
      or(
        ilike(transactions.description, `%${input.search}%`),
        ilike(transactions.counterparty, `%${input.search}%`),
        ilike(transactions.category, `%${input.search}%`),
      ),
    );
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortDirection = input.order === "asc" ? asc(transactions.occurredAt) : desc(transactions.occurredAt);
  const rows = await db.select().from(transactions).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(transactions).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows, meta: buildPageMeta(page, pageSize, total) };
}

export async function createTransaction(input: {
  userId?: string;
  clientId?: string;
  invoiceId?: string;
  type: "income" | "expense" | "client_payment";
  amount: number;
  currency?: string;
  category?: string;
  counterparty?: string;
  description?: string;
  paymentMethod?: string;
  source?: "manual" | "agent" | "integration";
  status?: "posted" | "pending" | "ignored";
  occurredAt?: string;
}) {
  const rowId = id("txn");
  await db.insert(transactions).values({
    id: rowId,
    userId: input.userId,
    clientId: input.clientId,
    invoiceId: input.invoiceId,
    type: input.type,
    amount: String(input.amount),
    currency: input.currency ?? "USD",
    category: input.category,
    counterparty: input.counterparty,
    description: input.description,
    paymentMethod: input.paymentMethod,
    source: input.source ?? "manual",
    status: input.status ?? "posted",
    occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
  });
  const rows = await db.select().from(transactions).where(eq(transactions.id, rowId)).limit(1);
  await addAuditLog({
    actor: input.userId ?? "agent-user",
    action: "transaction_created",
    entityType: "transaction",
    entityId: rowId,
    metadata: JSON.stringify({ type: input.type, source: input.source ?? "manual" }),
  });
  return rows[0];
}

export async function updateTransaction(input: {
  id: string;
  amount?: number;
  currency?: string;
  category?: string;
  counterparty?: string;
  description?: string;
  paymentMethod?: string;
  occurredAt?: string;
}) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.amount !== undefined) patch.amount = String(input.amount);
  if (input.currency !== undefined) patch.currency = input.currency.toUpperCase();
  if (input.category !== undefined) patch.category = input.category;
  if (input.counterparty !== undefined) patch.counterparty = input.counterparty;
  if (input.description !== undefined) patch.description = input.description;
  if (input.paymentMethod !== undefined) patch.paymentMethod = input.paymentMethod;
  if (input.occurredAt !== undefined) patch.occurredAt = new Date(input.occurredAt);

  await db.update(transactions).set(patch).where(eq(transactions.id, input.id));
  const rows = await db.select().from(transactions).where(eq(transactions.id, input.id)).limit(1);
  return rows[0] ?? null;
}

export async function ignoreTransaction(id: string) {
  await db
    .update(transactions)
    .set({ status: "ignored", updatedAt: new Date() })
    .where(eq(transactions.id, id));
  const rows = await db.select().from(transactions).where(eq(transactions.id, id)).limit(1);
  return rows[0] ?? null;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfLocalWeek(date: Date) {
  const day = startOfLocalDay(date);
  const mondayOffset = (day.getDay() + 6) % 7;
  day.setDate(day.getDate() - mondayOffset);
  return day;
}

function parseDateOnly(value: string) {
  const [year, month, day] = value.split("-").map((part) => Number(part));
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function formatDateOnly(value: Date) {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, "0");
  const d = String(value.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type FinanceRange = "today" | "yesterday" | "week" | "custom";

function getFinanceBounds(input: {
  now: Date;
  range?: FinanceRange;
  date?: string;
  from?: string;
  to?: string;
}) {
  const nowDayStart = startOfLocalDay(input.now);
  const todayStart = nowDayStart;
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const weekStart = startOfLocalWeek(input.now);

  const range = input.range ?? "today";
  if (range === "yesterday") {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - 1);
    return { from: start, to: todayStart };
  }
  if (range === "week") {
    return { from: weekStart, to: todayEnd };
  }
  if (range === "custom") {
    if (input.date) {
      const parsed = parseDateOnly(input.date);
      if (parsed) {
        const end = new Date(parsed);
        end.setDate(end.getDate() + 1);
        return { from: parsed, to: end };
      }
    }
    if (input.from || input.to) {
      const from = input.from ? parseDateOnly(input.from) : null;
      const to = input.to ? parseDateOnly(input.to) : null;
      if (from && to) {
        const end = new Date(to);
        end.setDate(end.getDate() + 1);
        return { from, to: end };
      }
      if (from) {
        const end = new Date(from);
        end.setDate(end.getDate() + 1);
        return { from, to: end };
      }
      if (to) {
        const end = new Date(to);
        end.setDate(end.getDate() + 1);
        const start = new Date(to);
        return { from: start, to: end };
      }
    }
  }
  return { from: todayStart, to: todayEnd };
}

export async function getSimpleFinanceOverview(input: {
  userId?: string;
  now?: Date;
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  order?: "asc" | "desc";
  range?: FinanceRange;
  date?: string;
  from?: string;
  to?: string;
  category?: string;
  paymentMethod?: string;
} = {}) {
  const now = input.now ?? new Date();
  const { from, to } = getFinanceBounds({
    now,
    range: input.range,
    date: input.date,
    from: input.from,
    to: input.to,
  });
  const todayStart = startOfLocalDay(now);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const weekStart = startOfLocalWeek(now);
  const basePredicates: any[] = [
    eq(transactions.type, "expense"),
    eq(transactions.status, "posted"),
    ...(input.userId ? [eq(transactions.userId, input.userId)] : []),
  ];
  if (input.search) {
    basePredicates.push(
      or(
        ilike(transactions.description, `%${input.search}%`),
        ilike(transactions.counterparty, `%${input.search}%`),
        ilike(transactions.category, `%${input.search}%`),
        ilike(transactions.paymentMethod, `%${input.search}%`),
      ),
    );
  }
  if (input.category) basePredicates.push(eq(transactions.category, input.category));
  if (input.paymentMethod) basePredicates.push(eq(transactions.paymentMethod, input.paymentMethod));

  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const offset = (Math.max(1, page) - 1) * pageSize;
  const sortBy = assertAllowedSortBy(input.sortBy, ["occurredAt", "amount", "createdAt"], "occurredAt");
  const sortColumn = sortBy === "amount" ? transactions.amount : sortBy === "createdAt" ? transactions.createdAt : transactions.occurredAt;
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);

  const [todayRows, weekRows, categoryRows, rows, countRows, categoryOptionsRows, paymentMethodRows] = await Promise.all([
    db
      .select({
        total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text`,
        currency: sql<string>`coalesce(max(${transactions.currency}), 'TZS')`,
      })
      .from(transactions)
      .where(and(...basePredicates, gte(transactions.occurredAt, todayStart), lt(transactions.occurredAt, tomorrowStart))),
    db
      .select({
        total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text`,
        currency: sql<string>`coalesce(max(${transactions.currency}), 'TZS')`,
      })
      .from(transactions)
      .where(and(...basePredicates, gte(transactions.occurredAt, weekStart), lt(transactions.occurredAt, tomorrowStart))),
    db
      .select({
        category: sql<string>`coalesce(${transactions.category}, 'Other')`,
        total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(transactions)
      .where(and(...basePredicates, gte(transactions.occurredAt, todayStart), lt(transactions.occurredAt, tomorrowStart)))
      .groupBy(sql`coalesce(${transactions.category}, 'Other')`)
      .orderBy(sql`sum(${transactions.amount}) desc`),
    db
      .select()
      .from(transactions)
      .where(and(...basePredicates, gte(transactions.occurredAt, from), lt(transactions.occurredAt, to)))
      .orderBy(sortDirection)
      .limit(pageSize)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions)
      .where(and(...basePredicates, gte(transactions.occurredAt, from), lt(transactions.occurredAt, to))),
    db
      .selectDistinct({ category: sql<string>`coalesce(${transactions.category}, 'Other')` })
      .from(transactions)
      .where(and(eq(transactions.type, "expense"), eq(transactions.status, "posted")))
      .orderBy(sql`coalesce(${transactions.category}, 'Other') asc`),
    db
      .selectDistinct({ paymentMethod: sql<string>`coalesce(${transactions.paymentMethod}, 'other')` })
      .from(transactions)
      .where(and(eq(transactions.type, "expense"), eq(transactions.status, "posted")))
      .orderBy(sql`coalesce(${transactions.paymentMethod}, 'other') asc`),
  ]);

  const total = countRows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currency = todayRows[0]?.currency ?? weekRows[0]?.currency ?? rows[0]?.currency ?? "TZS";
  return {
    currency,
    todayTotal: todayRows[0]?.total ?? "0",
    weekTotal: weekRows[0]?.total ?? "0",
    todayByCategory: categoryRows,
    recentTransactions: rows,
    filters: {
      range: input.range ?? "today",
      date: input.date ?? formatDateOnly(now),
      from: formatDateOnly(from),
      to: formatDateOnly(new Date(to.getTime() - 86_400_000)),
      category: input.category ?? "",
      paymentMethod: input.paymentMethod ?? "",
      search: input.search ?? "",
      sortBy,
      order: input.order ?? "desc",
      page,
      pageSize,
    },
    categoryOptions: categoryOptionsRows.map((row) => row.category),
    paymentMethodOptions: paymentMethodRows.map((row) => row.paymentMethod),
    meta: {
      page,
      pageSize,
      total,
      totalPages,
    },
  };
}

export async function getDailyExpenseNote(input: { userId: string; noteDate: string }) {
  const rows = await db
    .select()
    .from(dailyExpenseNotes)
    .where(and(eq(dailyExpenseNotes.userId, input.userId), eq(dailyExpenseNotes.noteDate, input.noteDate)))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertDailyExpenseNote(input: { userId: string; noteDate: string; body: string }) {
  const existing = await getDailyExpenseNote({ userId: input.userId, noteDate: input.noteDate });
  if (!existing) {
    const rowId = id("dnote");
    await db.insert(dailyExpenseNotes).values({
      id: rowId,
      userId: input.userId,
      noteDate: input.noteDate,
      body: input.body,
    });
    const created = await getDailyExpenseNote({ userId: input.userId, noteDate: input.noteDate });
    return created;
  }

  await db
    .update(dailyExpenseNotes)
    .set({ body: input.body, updatedAt: new Date() })
    .where(eq(dailyExpenseNotes.id, existing.id));
  return getDailyExpenseNote({ userId: input.userId, noteDate: input.noteDate });
}

export async function getDashboardCommandCenter(input: { userId?: string } = {}) {
  const userId = input.userId ?? "user_owner";
  const [finance, reminders, proposals, events] = await Promise.all([
    getSimpleFinanceOverview(),
    listUnifiedRemindersPage({ userId, page: 1, pageSize: 6, status: "pending", order: "asc" }),
    listActionProposalsPage({ userId, page: 1, pageSize: 6, status: "pending", order: "desc" }),
    listEvents(8),
  ]);

  return {
    finance,
    reminders: reminders.data,
    pendingApprovals: proposals.data,
    recentActivity: events,
    connectedServices: [],
  };
}

export async function createEngagement(input: {
  userId?: string;
  clientId?: string;
  dealId?: string;
  title: string;
  type?: string;
  status?: string;
  currency: string;
  description?: string;
  notes?: string;
  actor?: string;
}) {
  if (!input.title?.trim()) throw new Error("engagement title required");
  if (!input.currency?.trim()) throw new Error("engagement currency required");
  const rowId = id("engagement");
  await db.insert(engagements).values({
    id: rowId,
    userId: input.userId,
    clientId: input.clientId,
    dealId: input.dealId,
    title: input.title.trim(),
    type: input.type ?? "other",
    status: input.status ?? "active",
    currency: input.currency.trim().toUpperCase(),
    description: input.description,
    notes: input.notes,
  });
  await recordEngagementAudit({
    engagementId: rowId,
    actor: input.actor ?? input.userId ?? "agent-user",
    action: "engagement_created",
    payload: { title: input.title, type: input.type ?? "other" },
  });
  const rows = await db.select().from(engagements).where(eq(engagements.id, rowId)).limit(1);
  return serializeEngagement(rows[0]);
}

export async function updateEngagement(engagementId: string, input: Partial<{
  title: string;
  type: string;
  status: string;
  currency: string;
  description: string | null;
  notes: string | null;
  clientId: string | null;
  dealId: string | null;
}>) {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  for (const key of ["title", "type", "status", "currency", "description", "notes", "clientId", "dealId"] as const) {
    if (input[key] !== undefined) patch[key] = key === "currency" && typeof input[key] === "string" ? input[key].toUpperCase() : input[key];
  }
  await db.update(engagements).set(patch).where(eq(engagements.id, engagementId));
  const rows = await db.select().from(engagements).where(eq(engagements.id, engagementId)).limit(1);
  if (!rows[0]) return null;
  await recordEngagementAudit({
    engagementId,
    actor: "agent-user",
    action: "engagement_updated",
    payload: input,
  });
  return serializeEngagement(rows[0]);
}

export async function listEngagementsPage(input: PageParams & { userId?: string; status?: string; type?: string; search?: string; sortBy?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.userId) predicates.push(eq(engagements.userId, input.userId));
  if (input.status) predicates.push(eq(engagements.status, input.status));
  if (input.type) predicates.push(eq(engagements.type, input.type));
  if (input.search) predicates.push(or(ilike(engagements.title, `%${input.search}%`), ilike(engagements.description, `%${input.search}%`), ilike(engagements.notes, `%${input.search}%`)));
  const where = predicates.length ? and(...predicates) : undefined;
  const sortBy = assertAllowedSortBy(input.sortBy, ["updatedAt", "createdAt", "title", "status", "type"], "updatedAt");
  const sortColumn = sortBy === "createdAt" ? engagements.createdAt : sortBy === "title" ? engagements.title : sortBy === "status" ? engagements.status : sortBy === "type" ? engagements.type : engagements.updatedAt;
  const sortDirection = input.order === "asc" ? asc(sortColumn) : desc(sortColumn);
  const rows = await db.select().from(engagements).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(engagements).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows.map(serializeEngagement), meta: buildPageMeta(page, pageSize, total) };
}

export async function getEngagement(engagementId: string) {
  const rows = await db.select().from(engagements).where(eq(engagements.id, engagementId)).limit(1);
  return rows[0] ? serializeEngagement(rows[0]) : null;
}

export async function addEngagementParticipant(input: {
  engagementId: string;
  name: string;
  role?: string;
  contact?: string;
  notes?: string;
  actor?: string;
}) {
  if (!input.name?.trim()) throw new Error("participant name required");
  const rowId = id("engpart");
  await db.insert(engagementParticipants).values({
    id: rowId,
    engagementId: input.engagementId,
    name: input.name.trim(),
    role: input.role ?? "other",
    contact: input.contact,
    notes: input.notes,
  });
  await recordEngagementAudit({
    engagementId: input.engagementId,
    actor: input.actor ?? "agent-user",
    action: "participant_added",
    payload: { name: input.name, role: input.role ?? "other" },
  });
  const rows = await db.select().from(engagementParticipants).where(eq(engagementParticipants.id, rowId)).limit(1);
  return serializeEngagementParticipant(rows[0]);
}

export async function listEngagementParticipants(engagementId: string) {
  const rows = await db.select().from(engagementParticipants).where(eq(engagementParticipants.engagementId, engagementId)).orderBy(asc(engagementParticipants.createdAt));
  return rows.map(serializeEngagementParticipant);
}

export async function addEngagementLedgerEntry(input: {
  engagementId: string;
  participantId?: string | null;
  entryType: string;
  label: string;
  amount: number;
  currency: string;
  occurredAt?: string;
  notes?: string;
  actor?: string;
}) {
  if (!input.entryType?.trim()) throw new Error("ledger entry type required");
  if (!input.label?.trim()) throw new Error("ledger label required");
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("ledger amount must be positive");
  if (!input.currency?.trim()) throw new Error("ledger currency required");
  const rowId = id("engentry");
  await db.insert(engagementLedgerEntries).values({
    id: rowId,
    engagementId: input.engagementId,
    participantId: input.participantId ?? null,
    entryType: input.entryType,
    label: input.label.trim(),
    amount: String(input.amount),
    currency: input.currency.trim().toUpperCase(),
    occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
    notes: input.notes,
  });
  await recordEngagementAudit({
    engagementId: input.engagementId,
    actor: input.actor ?? "agent-user",
    action: "ledger_entry_added",
    payload: { entryType: input.entryType, label: input.label, amount: input.amount },
  });
  const rows = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.id, rowId)).limit(1);
  return serializeEngagementLedgerEntry(rows[0]);
}

export async function updateEngagementLedgerEntry(entryId: string, input: Partial<{
  participantId: string | null;
  entryType: string;
  label: string;
  amount: number;
  currency: string;
  occurredAt: string;
  notes: string | null;
}>) {
  const existing = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.id, entryId)).limit(1);
  if (!existing[0]) return null;
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.participantId !== undefined) patch.participantId = input.participantId;
  if (input.entryType !== undefined) patch.entryType = input.entryType;
  if (input.label !== undefined) patch.label = input.label;
  if (input.amount !== undefined) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("ledger amount must be positive");
    patch.amount = String(input.amount);
  }
  if (input.currency !== undefined) patch.currency = input.currency.toUpperCase();
  if (input.occurredAt !== undefined) patch.occurredAt = new Date(input.occurredAt);
  if (input.notes !== undefined) patch.notes = input.notes;
  await db.update(engagementLedgerEntries).set(patch).where(eq(engagementLedgerEntries.id, entryId));
  await recordEngagementAudit({
    engagementId: existing[0].engagementId,
    actor: "agent-user",
    action: "ledger_entry_updated",
    payload: { before: serializeEngagementLedgerEntry(existing[0]), after: input },
  });
  const rows = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.id, entryId)).limit(1);
  return serializeEngagementLedgerEntry(rows[0]);
}

export async function deleteEngagementLedgerEntry(entryId: string) {
  const existing = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.id, entryId)).limit(1);
  if (!existing[0]) return false;
  await db.delete(engagementLedgerEntries).where(eq(engagementLedgerEntries.id, entryId));
  await recordEngagementAudit({
    engagementId: existing[0].engagementId,
    actor: "agent-user",
    action: "ledger_entry_deleted",
    payload: { entry: serializeEngagementLedgerEntry(existing[0]) },
  });
  return true;
}

export async function listEngagementLedgerEntries(engagementId: string) {
  const rows = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.engagementId, engagementId)).orderBy(asc(engagementLedgerEntries.occurredAt));
  return rows.map(serializeEngagementLedgerEntry);
}

export async function recordEngagementAudit(input: { engagementId: string; actor: string; action: string; payload?: Record<string, unknown> }) {
  await db.insert(engagementAuditEvents).values({
    id: id("engaudit"),
    engagementId: input.engagementId,
    actor: input.actor,
    action: input.action,
    payload: JSON.stringify(input.payload ?? {}),
  });
}

export async function listEngagementAuditEvents(engagementId: string) {
  return db.select().from(engagementAuditEvents).where(eq(engagementAuditEvents.engagementId, engagementId)).orderBy(desc(engagementAuditEvents.createdAt));
}

function moneyTotal(rows: Array<typeof engagementLedgerEntries.$inferSelect>, types: string[]) {
  return rows
    .filter((row) => types.includes(row.entryType))
    .reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
}

function fixedMoney(value: number) {
  return value.toFixed(2);
}

export async function getEngagementSummary(engagementId?: string | null): Promise<EngagementSummaryDTO> {
  if (!engagementId) throw new Error("engagement id required");
  const [engagement] = await db.select().from(engagements).where(eq(engagements.id, engagementId)).limit(1);
  if (!engagement) throw new Error("engagement not found");
  const rows = await db.select().from(engagementLedgerEntries).where(eq(engagementLedgerEntries.engagementId, engagementId));
  const grossIncome = moneyTotal(rows, ["income", "receivable_received"]);
  const expenses = moneyTotal(rows, ["expense"]);
  const userProfit = moneyTotal(rows, ["user_cut"]);
  const payables = moneyTotal(rows, ["payable"]);
  const payablesPaid = moneyTotal(rows, ["payable_paid"]);
  const receivables = moneyTotal(rows, ["receivable"]);
  const receivablesReceived = moneyTotal(rows, ["receivable_received"]);
  const refunds = moneyTotal(rows, ["refund"]);
  const adjustments = rows
    .filter((row) => row.entryType === "adjustment")
    .reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const remainingBalance = grossIncome - expenses - userProfit - payables - payablesPaid - refunds + adjustments;
  const netPosition = grossIncome + receivables - expenses - userProfit - payables - refunds + adjustments;
  return {
    engagementId,
    currency: engagement.currency,
    grossIncome: fixedMoney(grossIncome),
    expenses: fixedMoney(expenses),
    userProfit: fixedMoney(userProfit),
    payables: fixedMoney(payables),
    payablesPaid: fixedMoney(payablesPaid),
    receivables: fixedMoney(receivables),
    receivablesReceived: fixedMoney(receivablesReceived),
    refunds: fixedMoney(refunds),
    adjustments: fixedMoney(adjustments),
    remainingBalance: fixedMoney(remainingBalance),
    netPosition: fixedMoney(netPosition),
  };
}

export async function getEngagementDetail(engagementId: string) {
  const engagement = await getEngagement(engagementId);
  if (!engagement) return null;
  const [participants, ledger, summary, audit] = await Promise.all([
    listEngagementParticipants(engagementId),
    listEngagementLedgerEntries(engagementId),
    getEngagementSummary(engagementId),
    listEngagementAuditEvents(engagementId),
  ]);
  return { engagement, participants, ledger, summary, audit };
}

export async function listTasksPage(input: PageParams & {
  userId: string;
  search?: string;
  status?: string;
  priority?: string;
  dueBucket?: string;
  sortBy?: string;
  order?: "asc" | "desc";
}) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [eq(tasks.userId, input.userId)];
  if (input.search) predicates.push(or(ilike(tasks.title, `%${input.search}%`), ilike(tasks.notes, `%${input.search}%`)));
  if (input.status) predicates.push(eq(tasks.status, input.status));
  if (input.priority) predicates.push(eq(tasks.priority, input.priority));

  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  if (input.dueBucket === "today") predicates.push(and(gte(tasks.dueDate, dayStart), lt(tasks.dueDate, dayEnd)));
  if (input.dueBucket === "overdue") predicates.push(and(lt(tasks.dueDate, dayStart), eq(tasks.status, "open")));
  if (input.dueBucket === "upcoming") predicates.push(and(gte(tasks.dueDate, dayEnd), eq(tasks.status, "open")));
  if (input.dueBucket === "none") predicates.push(sql`${tasks.dueDate} is null`);

  const where = and(...predicates);
  const sortMap = {
    createdAt: tasks.createdAt,
    updatedAt: tasks.updatedAt,
    dueDate: tasks.dueDate,
    priority: tasks.priority,
    title: tasks.title,
    status: tasks.status,
  };
  const sortBy = assertAllowedSortBy(input.sortBy, Object.keys(sortMap), "updatedAt");
  const sortDirection = input.order === "asc" ? asc(sortMap[sortBy]) : desc(sortMap[sortBy]);

  const rows = await db.select().from(tasks).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(tasks).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows.map(serializeTask), meta: buildPageMeta(page, pageSize, total) };
}

export async function createTask(input: { userId: string; title: string; notes?: string; status?: TaskStatus; priority?: TaskPriority; dueDate?: string | null }) {
  const rowId = id("task");
  const normalizedStatus = (input.status ?? "open") as TaskStatus;
  const now = new Date();
  const dueDate = input.dueDate ? new Date(input.dueDate) : null;
  await db.insert(tasks).values({
    id: rowId,
    userId: input.userId,
    title: input.title.trim(),
    notes: input.notes?.trim() || null,
    status: normalizedStatus,
    priority: input.priority ?? "medium",
    dueDate: dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null,
    completedAt: normalizedStatus === "done" ? now : null,
  });
  const rows = await db.select().from(tasks).where(eq(tasks.id, rowId)).limit(1);
  return serializeTask(rows[0]);
}

export async function updateTask(input: { id: string; userId: string; title?: string; notes?: string | null; status?: TaskStatus; priority?: TaskPriority; dueDate?: string | null }) {
  const existing = await db.select().from(tasks).where(and(eq(tasks.id, input.id), eq(tasks.userId, input.userId))).limit(1);
  const row = existing[0];
  if (!row) return null;
  const dueDate = input.dueDate === undefined ? undefined : (input.dueDate ? new Date(input.dueDate) : null);
  const nextStatus = input.status ?? (row.status as TaskStatus);
  await db.update(tasks).set({
    title: input.title?.trim() || row.title,
    notes: input.notes === undefined ? row.notes : (input.notes?.trim() || null),
    status: nextStatus,
    priority: input.priority ?? (row.priority as TaskPriority),
    dueDate: dueDate === undefined ? row.dueDate : (dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null),
    completedAt: nextStatus === "done" ? (row.completedAt ?? new Date()) : null,
    updatedAt: new Date(),
  }).where(eq(tasks.id, input.id));
  const updated = await db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1);
  return serializeTask(updated[0]);
}

export async function archiveTask(input: { id: string; userId: string }) {
  return updateTask({ id: input.id, userId: input.userId, status: "archived" });
}

export async function upsertTrustedActionForProposal(input: { proposal: ActionProposalDTO; userId: string }) {
  const { signature, scope } = trustedSignatureForProposal({
    actionType: input.proposal.actionType,
    category: input.proposal.category,
    resourceType: input.proposal.resourceType,
    payload: input.proposal.payload,
  });
  const existing = await db.select().from(trustedActions).where(and(eq(trustedActions.userId, input.userId), eq(trustedActions.signature, signature))).limit(1);
  if (existing[0]) {
    await db.update(trustedActions).set({
      isActive: "true",
      actionType: input.proposal.actionType,
      category: input.proposal.category,
      resourceType: input.proposal.resourceType ?? null,
      scope: JSON.stringify(scope),
      updatedAt: new Date(),
    }).where(eq(trustedActions.id, existing[0].id));
    const updated = await db.select().from(trustedActions).where(eq(trustedActions.id, existing[0].id)).limit(1);
    return serializeTrustedAction(updated[0]);
  }
  const rowId = id("trust");
  await db.insert(trustedActions).values({
    id: rowId,
    userId: input.userId,
    actionType: input.proposal.actionType,
    category: input.proposal.category,
    resourceType: input.proposal.resourceType ?? null,
    signature,
    scope: JSON.stringify(scope),
    isActive: "true",
  });
  const rows = await db.select().from(trustedActions).where(eq(trustedActions.id, rowId)).limit(1);
  return serializeTrustedAction(rows[0]);
}

export async function resolveTrustedRuleForProposal(input: { userId?: string | null; actionType: string; category?: string | null; resourceType?: string | null; payload: Record<string, unknown> }) {
  if (!input.userId) return null;
  const { signature } = trustedSignatureForProposal(input);
  const rows = await db.select().from(trustedActions).where(and(eq(trustedActions.userId, input.userId), eq(trustedActions.signature, signature), eq(trustedActions.isActive, "true"))).limit(1);
  if (!rows[0]) return null;
  await db.update(trustedActions).set({ lastUsedAt: new Date(), updatedAt: new Date() }).where(eq(trustedActions.id, rows[0].id));
  const updated = await db.select().from(trustedActions).where(eq(trustedActions.id, rows[0].id)).limit(1);
  return serializeTrustedAction(updated[0]);
}

export async function listTrustedActionsPage(input: PageParams & { userId: string; search?: string; actionType?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [eq(trustedActions.userId, input.userId), eq(trustedActions.isActive, "true")];
  if (input.search) predicates.push(or(ilike(trustedActions.actionType, `%${input.search}%`), ilike(trustedActions.category, `%${input.search}%`)));
  if (input.actionType) predicates.push(eq(trustedActions.actionType, input.actionType));
  const where = and(...predicates);
  const rows = await db.select().from(trustedActions).where(where).orderBy(input.order === "asc" ? asc(trustedActions.createdAt) : desc(trustedActions.createdAt)).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(trustedActions).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows.map(serializeTrustedAction), meta: buildPageMeta(page, pageSize, total) };
}

export async function revokeTrustedAction(input: { id: string; userId: string }) {
  const rows = await db.select().from(trustedActions).where(and(eq(trustedActions.id, input.id), eq(trustedActions.userId, input.userId))).limit(1);
  if (!rows[0]) return null;
  await db.update(trustedActions).set({ isActive: "false", updatedAt: new Date() }).where(eq(trustedActions.id, input.id));
  return { id: input.id, revoked: true };
}

export async function getHomeAssistantSettings(userId: string) {
  const rows = await db.select().from(homeAssistantSettings).where(eq(homeAssistantSettings.userId, userId)).limit(1);
  return rows[0] ? serializeHomeAssistantSettings(rows[0]) : null;
}

export async function getHomeAssistantSettingsRaw(userId: string) {
  const rows = await db.select().from(homeAssistantSettings).where(eq(homeAssistantSettings.userId, userId)).limit(1);
  return rows[0] ?? null;
}

export async function upsertHomeAssistantSettings(input: { userId: string; baseUrl: string; accessToken?: string; enabled?: boolean }) {
  const existing = await getHomeAssistantSettingsRaw(input.userId);
  if (!existing) {
    const rowId = id("ha");
    if (!input.accessToken?.trim()) {
      throw new Error("accessToken is required on first Home Assistant setup");
    }
    await db.insert(homeAssistantSettings).values({
      id: rowId,
      userId: input.userId,
      baseUrl: input.baseUrl.trim(),
      accessToken: encryptHomeAssistantToken(input.accessToken.trim()),
      enabled: input.enabled === false ? 0 : 1,
    });
    const rows = await db.select().from(homeAssistantSettings).where(eq(homeAssistantSettings.id, rowId)).limit(1);
    return serializeHomeAssistantSettings(rows[0]);
  }
  const nextToken = input.accessToken === undefined
    ? existing.accessToken
    : (input.accessToken.trim() ? encryptHomeAssistantToken(input.accessToken.trim()) : existing.accessToken);
  await db.update(homeAssistantSettings).set({
    baseUrl: input.baseUrl.trim(),
    accessToken: nextToken,
    enabled: input.enabled === undefined ? existing.enabled : (input.enabled ? 1 : 0),
    updatedAt: new Date(),
  }).where(eq(homeAssistantSettings.id, existing.id));
  const updated = await db.select().from(homeAssistantSettings).where(eq(homeAssistantSettings.id, existing.id)).limit(1);
  return serializeHomeAssistantSettings(updated[0]);
}

export async function testAndPersistHomeAssistantConnection(userId: string): Promise<HomeAssistantConnectionTestDTO> {
  const settings = await getHomeAssistantSettingsRaw(userId);
  if (!settings || !settings.baseUrl || !settings.accessToken) {
    throw new Error("Home Assistant is not configured yet");
  }
  const token = decryptHomeAssistantToken(settings.accessToken);
  const checkedAt = new Date();
  try {
    const result = await testHomeAssistantConnection({ baseUrl: settings.baseUrl, token });
    await db.update(homeAssistantSettings).set({
      lastCheckAt: checkedAt,
      lastCheckOk: 1,
      lastCheckMessage: result.message,
      updatedAt: checkedAt,
    }).where(eq(homeAssistantSettings.id, settings.id));
    return { ok: true, message: result.message, checkedAt: checkedAt.toISOString() };
  } catch (error) {
    const message = error instanceof Error ? error.message : "connection failed";
    await db.update(homeAssistantSettings).set({
      lastCheckAt: checkedAt,
      lastCheckOk: 0,
      lastCheckMessage: message,
      updatedAt: checkedAt,
    }).where(eq(homeAssistantSettings.id, settings.id));
    return { ok: false, message, checkedAt: checkedAt.toISOString() };
  }
}

export async function getHomeAssistantOverview(input: {
  userId: string;
  search?: string;
  room?: string;
  domain?: string;
  state?: string;
  page?: number;
  pageSize?: number;
  scenesPage?: number;
  scenesPageSize?: number;
}) {
  const settings = await getHomeAssistantSettingsRaw(input.userId);
  if (!settings || !settings.enabled || !settings.baseUrl || !settings.accessToken) {
    throw new Error("Home Assistant is not configured or enabled");
  }
  const token = decryptHomeAssistantToken(settings.accessToken);
  const states = await fetchHomeAssistantStates({ baseUrl: settings.baseUrl, token });
  const entities = normalizeHomeAssistantEntities(states);
  const scenes = entities.filter((item) => item.domain === "scene").map<HomeAssistantSceneDTO>((item) => ({
    entityId: item.entityId,
    name: item.name,
    room: item.room,
    state: item.state,
  }));
  const roomMap = new Map<string, number>();
  for (const entity of entities) roomMap.set(entity.room, (roomMap.get(entity.room) ?? 0) + 1);
  const rooms: HomeAssistantRoomDTO[] = [...roomMap.entries()].map(([name, entityCount]) => ({
    id: name.toLowerCase().replace(/\s+/g, "_"),
    name,
    entityCount,
  })).sort((a, b) => a.name.localeCompare(b.name));

  const filteredEntities = entities.filter((item) => {
    if (input.search) {
      const q = input.search.toLowerCase();
      if (!item.entityId.toLowerCase().includes(q) && !item.name.toLowerCase().includes(q)) return false;
    }
    if (input.room && item.room !== input.room) return false;
    if (input.domain && item.domain !== input.domain) return false;
    if (input.state && item.state !== input.state) return false;
    return true;
  });
  const entityPage = normalizePage({ page: input.page, pageSize: input.pageSize });
  const scenePage = normalizePage({ page: input.scenesPage, pageSize: input.scenesPageSize });
  return {
    settings: serializeHomeAssistantSettings(settings),
    rooms,
    entities: {
      data: filteredEntities.slice(entityPage.offset, entityPage.offset + entityPage.pageSize),
      meta: buildPageMeta(entityPage.page, entityPage.pageSize, filteredEntities.length),
    },
    scenes: {
      data: scenes.slice(scenePage.offset, scenePage.offset + scenePage.pageSize),
      meta: buildPageMeta(scenePage.page, scenePage.pageSize, scenes.length),
    },
  };
}

export async function executeHomeAssistantService(input: {
  userId: string;
  domain: string;
  service: string;
  entityId?: string;
  data?: Record<string, unknown>;
}) {
  const settings = await getHomeAssistantSettingsRaw(input.userId);
  if (!settings || !settings.enabled || !settings.baseUrl || !settings.accessToken) {
    throw new Error("Home Assistant is not configured or enabled");
  }
  const token = decryptHomeAssistantToken(settings.accessToken);
  const payload = {
    ...(input.data ?? {}),
    ...(input.entityId ? { entity_id: input.entityId } : {}),
  };
  return callHomeAssistantService({
    baseUrl: settings.baseUrl,
    token,
    domain: input.domain,
    service: input.service,
    data: payload,
  });
}

export async function createActionProposal(input: {
  conversationId: string;
  turnId?: string;
  userId?: string;
  category: string;
  actionType: string;
  resourceType?: string;
  resourceId?: string | null;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  riskLevel?: "low" | "medium" | "high" | "critical";
  expiresAt?: string;
}) {
  const rowId = id("proposal");
  await db.insert(actionProposals).values({
    id: rowId,
    conversationId: input.conversationId,
    userId: input.userId,
    category: input.category,
    actionType: input.actionType,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    title: input.title,
    summary: input.summary,
    payload: JSON.stringify(input.payload),
    before: input.before ? JSON.stringify(input.before) : null,
    after: input.after ? JSON.stringify(input.after) : null,
    riskLevel: input.riskLevel ?? "low",
    expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
  });
  const rows = await db.select().from(actionProposals).where(eq(actionProposals.id, rowId)).limit(1);
  let proposal = serializeProposal(rows[0]);
  const trusted = await resolveTrustedRuleForProposal({
    userId: input.userId,
    actionType: proposal.actionType,
    category: proposal.category,
    resourceType: proposal.resourceType,
    payload: proposal.payload,
  });
  const canAutoExecuteTrusted = !(proposal.category === "home_assistant" && ["high", "critical"].includes(proposal.riskLevel));
  if (trusted && canAutoExecuteTrusted) {
    const approved = await approveActionProposal({
      proposalId: proposal.id,
      actor: "trusted-rule",
      confirmationText: "APPROVE",
      alwaysAllow: true,
    });
    if (approved) proposal = approved;
  }
  if (input.turnId) {
    await saveConversationEvent({
      conversationId: input.conversationId,
      turnId: input.turnId,
      type: proposal.status === "pending" ? "proposal_created" : "receipt",
      resourceType: "action_proposal",
      resourceId: rowId,
      payload: proposal.status === "pending"
        ? { proposalId: rowId, title: input.title, actionType: input.actionType }
        : {
          status: proposal.status,
          title: proposal.title,
          summary: "Trusted rule applied · Executed automatically",
          trustedActionRuleId: trusted?.id ?? null,
        },
    });
  }
  return proposal;
}

export async function getActionProposal(proposalId: string) {
  const rows = await db.select().from(actionProposals).where(eq(actionProposals.id, proposalId)).limit(1);
  return rows[0] ? serializeProposal(rows[0]) : null;
}

export async function markActionProposalExecuted(input: {
  proposalId: string;
  actor: string;
  resourceType?: string | null;
  resourceId?: string | null;
  result?: Record<string, unknown> | string | null;
}) {
  const beforeRows = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  const proposal = beforeRows[0];
  await db
    .update(actionProposals)
    .set({
      status: "executed",
      resourceType: input.resourceType ?? undefined,
      resourceId: input.resourceId ?? undefined,
      resolvedAt: new Date(),
      resolvedBy: input.actor,
      executionResult: input.result === undefined ? null : JSON.stringify(input.result),
      updatedAt: new Date(),
    })
    .where(eq(actionProposals.id, input.proposalId));
  await addAuditLog({
    actor: input.actor,
    action: "action_proposal_executed",
    entityType: "action_proposal",
    entityId: input.proposalId,
    metadata: { resourceType: input.resourceType, resourceId: input.resourceId },
  });
  if (proposal) {
    await saveConversationEvent({
      conversationId: proposal.conversationId,
      turnId: null,
      type: "receipt",
      resourceType: "action_proposal",
      resourceId: input.proposalId,
      payload: {
        status: "executed",
        title: proposal.title,
        summary: "Approved · Action completed",
        result: input.result ?? null,
      },
    });
  }
  return getActionProposal(input.proposalId);
}

export async function markActionProposalFailed(input: { proposalId: string; actor: string; error: string }) {
  const beforeRows = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  const proposal = beforeRows[0];
  await db
    .update(actionProposals)
    .set({
      status: "failed",
      resolvedAt: new Date(),
      resolvedBy: input.actor,
      executionResult: JSON.stringify({ error: input.error }),
      updatedAt: new Date(),
    })
    .where(eq(actionProposals.id, input.proposalId));
  if (proposal) {
    await saveConversationEvent({
      conversationId: proposal.conversationId,
      turnId: null,
      type: "error",
      resourceType: "action_proposal",
      resourceId: input.proposalId,
      payload: {
        status: "failed",
        title: proposal.title,
        summary: "Failed · Could not complete action",
        error: input.error,
      },
    });
  }
  return getActionProposal(input.proposalId);
}

export async function listActionProposalsPage(input: PageParams & { userId?: string; conversationId?: string; status?: string; category?: string; search?: string; order?: "asc" | "desc" }) {
  const { page, pageSize, offset } = normalizePage(input);
  const predicates: any[] = [];
  if (input.userId) predicates.push(eq(actionProposals.userId, input.userId));
  if (input.conversationId) predicates.push(eq(actionProposals.conversationId, input.conversationId));
  if (input.status) predicates.push(eq(actionProposals.status, input.status));
  if (input.category) predicates.push(eq(actionProposals.category, input.category));
  if (input.search) {
    predicates.push(
      or(
        ilike(actionProposals.title, `%${input.search}%`),
        ilike(actionProposals.summary, `%${input.search}%`),
        ilike(actionProposals.actionType, `%${input.search}%`),
      ),
    );
  }
  const where = predicates.length ? and(...predicates) : undefined;
  const sortDirection = input.order === "asc" ? asc(actionProposals.createdAt) : desc(actionProposals.createdAt);
  const rows = await db.select().from(actionProposals).where(where).orderBy(sortDirection).limit(pageSize).offset(offset);
  const countRows = await db.select({ count: sql<number>`count(*)::int` }).from(actionProposals).where(where);
  const total = countRows[0]?.count ?? 0;
  return { data: rows.map(serializeProposal), meta: buildPageMeta(page, pageSize, total) };
}

export async function declineActionProposal(input: { proposalId: string; actor: string; reason?: string }) {
  const rows = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  const proposal = rows[0];
  if (!proposal) return null;
  if (proposal.status !== "pending") return serializeProposal(proposal);
  const result = input.reason ? { reason: input.reason } : null;
  await db
    .update(actionProposals)
    .set({
      status: "declined",
      resolvedAt: new Date(),
      resolvedBy: input.actor,
      executionResult: result ? JSON.stringify(result) : null,
      updatedAt: new Date(),
    })
    .where(eq(actionProposals.id, input.proposalId));
  await addAuditLog({
    actor: input.actor,
    action: "action_proposal_declined",
    entityType: "action_proposal",
    entityId: input.proposalId,
    metadata: result,
  });
  await saveConversationEvent({
    conversationId: proposal.conversationId,
    turnId: null,
    type: "receipt",
    resourceType: "action_proposal",
    resourceId: input.proposalId,
    payload: {
      status: "declined",
      title: proposal.title,
      summary: "Declined · No changes made",
      reason: input.reason,
    },
  });
  const updated = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  return serializeProposal(updated[0]);
}

function stringFromPayload(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numberFromPayload(payload: Record<string, unknown>, key: string): number | undefined {
  const value = payload[key];
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function arrayFromPayload(payload: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const value = payload[key];
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
    : [];
}

async function executeActionProposal(proposal: typeof actionProposals.$inferSelect, actor: string, opts?: { allowHighRisk?: boolean }) {
  const payload = parseJsonObject(proposal.payload) ?? {};
  if (["high", "critical"].includes(proposal.riskLevel) && !opts?.allowHighRisk) {
    throw new Error("high-risk proposal requires an explicit safe handler before execution");
  }

  if (proposal.actionType === "create_transaction" || proposal.actionType === "record_client_payment") {
    const amount = numberFromPayload(payload, "amount");
    const type = stringFromPayload(payload, "type");
    if (!amount || !type || !["income", "expense", "client_payment"].includes(type)) {
      throw new Error("transaction proposal requires type and positive amount");
    }
    const row = await createTransaction({
      userId: proposal.userId ?? undefined,
      clientId: stringFromPayload(payload, "clientId"),
      invoiceId: stringFromPayload(payload, "invoiceId"),
      type: type as "income" | "expense" | "client_payment",
      amount,
      currency: stringFromPayload(payload, "currency") ?? "USD",
      category: stringFromPayload(payload, "category"),
      counterparty: stringFromPayload(payload, "counterparty"),
      description: stringFromPayload(payload, "description") ?? proposal.summary,
      paymentMethod: stringFromPayload(payload, "paymentMethod"),
      source: "agent",
      status: "posted",
      occurredAt: stringFromPayload(payload, "occurredAt"),
    });
    return { executed: true, resourceType: "transaction", resourceId: row.id, result: row };
  }

  if (proposal.actionType === "create_engagement_with_ledger") {
    const title = stringFromPayload(payload, "title");
    const currency = stringFromPayload(payload, "currency");
    if (!title) throw new Error("engagement proposal requires title");
    if (!currency) throw new Error("engagement proposal requires explicit currency");
    const entries = arrayFromPayload(payload, "entries");
    if (!entries.length) throw new Error("engagement proposal requires ledger entries");
    const engagement = await createEngagement({
      userId: proposal.userId ?? undefined,
      clientId: stringFromPayload(payload, "clientId"),
      dealId: stringFromPayload(payload, "dealId"),
      title,
      type: stringFromPayload(payload, "type") ?? "other",
      status: stringFromPayload(payload, "status") ?? "active",
      currency,
      description: stringFromPayload(payload, "description") ?? proposal.summary,
      notes: stringFromPayload(payload, "notes"),
      actor,
    });
    const participantsByName = new Map<string, string>();
    for (const participant of arrayFromPayload(payload, "participants")) {
      const name = stringFromPayload(participant, "name");
      if (!name) continue;
      const row = await addEngagementParticipant({
        engagementId: engagement.id,
        name,
        role: stringFromPayload(participant, "role") ?? "other",
        contact: stringFromPayload(participant, "contact"),
        notes: stringFromPayload(participant, "notes"),
        actor,
      });
      participantsByName.set(name.toLowerCase(), row.id);
    }
    for (const entry of entries) {
      const entryType = stringFromPayload(entry, "entryType");
      const label = stringFromPayload(entry, "label");
      const amount = numberFromPayload(entry, "amount");
      if (!entryType || !label || !amount) throw new Error("each engagement ledger entry requires entryType, label, and positive amount");
      const participantName = stringFromPayload(entry, "participantName");
      await addEngagementLedgerEntry({
        engagementId: engagement.id,
        participantId: stringFromPayload(entry, "participantId") ?? (participantName ? participantsByName.get(participantName.toLowerCase()) : undefined),
        entryType,
        label,
        amount,
        currency: stringFromPayload(entry, "currency") ?? currency,
        occurredAt: stringFromPayload(entry, "occurredAt"),
        notes: stringFromPayload(entry, "notes"),
        actor,
      });
    }
    const summary = await getEngagementSummary(engagement.id);
    return { executed: true, resourceType: "engagement", resourceId: engagement.id, result: { engagement, summary } };
  }

  if (proposal.actionType === "add_engagement_ledger_entry") {
    const engagementId = proposal.resourceId ?? stringFromPayload(payload, "engagementId");
    const entryType = stringFromPayload(payload, "entryType");
    const label = stringFromPayload(payload, "label");
    const amount = numberFromPayload(payload, "amount");
    const currency = stringFromPayload(payload, "currency");
    if (!engagementId || !entryType || !label || !amount || !currency) throw new Error("ledger proposal requires engagementId, entryType, label, amount, and currency");
    const row = await addEngagementLedgerEntry({
      engagementId,
      participantId: stringFromPayload(payload, "participantId"),
      entryType,
      label,
      amount,
      currency,
      occurredAt: stringFromPayload(payload, "occurredAt"),
      notes: stringFromPayload(payload, "notes"),
      actor,
    });
    const summary = await getEngagementSummary(engagementId);
    return { executed: true, resourceType: "engagement", resourceId: engagementId, result: { entry: row, summary } };
  }

  if (proposal.actionType === "update_engagement_ledger_entry") {
    const entryId = proposal.resourceId ?? stringFromPayload(payload, "entryId");
    if (!entryId) throw new Error("ledger update proposal requires entryId");
    const row = await updateEngagementLedgerEntry(entryId, {
      participantId: payload.participantId === null ? null : stringFromPayload(payload, "participantId"),
      entryType: stringFromPayload(payload, "entryType"),
      label: stringFromPayload(payload, "label"),
      amount: numberFromPayload(payload, "amount"),
      currency: stringFromPayload(payload, "currency"),
      occurredAt: stringFromPayload(payload, "occurredAt"),
      notes: payload.notes === null ? null : stringFromPayload(payload, "notes"),
    });
    if (!row) throw new Error("ledger entry not found");
    const summary = await getEngagementSummary(row.engagementId);
    return { executed: true, resourceType: "engagement", resourceId: row.engagementId, result: { entry: row, summary } };
  }

  if (proposal.actionType === "mark_engagement_settled") {
    const engagementId = proposal.resourceId ?? stringFromPayload(payload, "engagementId");
    const amount = numberFromPayload(payload, "amount");
    const currency = stringFromPayload(payload, "currency");
    if (!engagementId || !amount || !currency) throw new Error("settlement proposal requires engagementId, amount, and currency");
    const row = await addEngagementLedgerEntry({
      engagementId,
      entryType: "payable_paid",
      label: stringFromPayload(payload, "label") ?? "Settlement paid",
      amount,
      currency,
      occurredAt: stringFromPayload(payload, "occurredAt"),
      notes: stringFromPayload(payload, "notes"),
      actor,
    });
    const summary = await getEngagementSummary(engagementId);
    if (Number(summary.remainingBalance) === 0) await updateEngagement(engagementId, { status: "settled" });
    return { executed: true, resourceType: "engagement", resourceId: engagementId, result: { entry: row, summary } };
  }

  if (proposal.actionType === "create_general_reminder") {
    const title = stringFromPayload(payload, "title");
    const dueAt = stringFromPayload(payload, "dueAt");
    if (!title || !dueAt) throw new Error("reminder proposal requires title and dueAt");
    const row = await createGeneralReminder({
      userId: proposal.userId ?? "user_owner",
      title,
      detail: stringFromPayload(payload, "detail"),
      dueAt,
      notifyEmail: payload.notifyEmail !== false,
      notifyPush: payload.notifyPush !== false,
    });
    return { executed: true, resourceType: "general_reminder", resourceId: row.id, result: row };
  }

  if (proposal.actionType === "update_general_reminder" || proposal.actionType === "complete_general_reminder" || proposal.actionType === "snooze_general_reminder" || proposal.actionType === "cancel_general_reminder") {
    const reminderId = proposal.resourceId ?? stringFromPayload(payload, "id");
    if (!reminderId) throw new Error("reminder update proposal requires resourceId");
    const row = await updateGeneralReminder(reminderId, payload as any);
    if (!row) throw new Error("reminder not found");
    return { executed: true, resourceType: "general_reminder", resourceId: row.id, result: row };
  }

  if (proposal.actionType === "create_client") {
    const name = stringFromPayload(payload, "name");
    if (!name) throw new Error("client proposal requires name");
    const row = await createClient({
      name,
      email: stringFromPayload(payload, "email"),
      phone: stringFromPayload(payload, "phone"),
      status: stringFromPayload(payload, "status") ?? "active",
      notes: stringFromPayload(payload, "notes"),
    });
    return { executed: true, resourceType: "client", resourceId: row.id, result: row };
  }

  if (proposal.actionType === "create_deal") {
    const clientId = stringFromPayload(payload, "clientId");
    const title = stringFromPayload(payload, "title");
    if (!clientId || !title) throw new Error("deal proposal requires clientId and title");
    const row = await createDeal({
      clientId,
      title,
      stage: stringFromPayload(payload, "stage") ?? "lead",
      owner: stringFromPayload(payload, "owner"),
      amount: numberFromPayload(payload, "amount") ?? 0,
      currency: stringFromPayload(payload, "currency") ?? "USD",
      notes: stringFromPayload(payload, "notes"),
    });
    return { executed: true, resourceType: "deal", resourceId: row.id, result: row };
  }

  if (proposal.actionType === "home_assistant_service") {
    const domain = stringFromPayload(payload, "domain");
    const service = stringFromPayload(payload, "service");
    if (!domain || !service) throw new Error("home assistant proposal requires domain and service");
    const entityId = stringFromPayload(payload, "entityId");
    const data = payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? payload.data as Record<string, unknown>
      : {};
    const result = await executeHomeAssistantService({
      userId: proposal.userId ?? "user_owner",
      domain,
      service,
      entityId,
      data,
    });
    return {
      executed: true,
      resourceType: "home_assistant_entity",
      resourceId: entityId ?? proposal.resourceId,
      result: { domain, service, entityId, result },
    };
  }

  return {
    executed: false,
    resourceType: proposal.resourceType,
    resourceId: proposal.resourceId,
    result: { message: `No executor is enabled for ${proposal.actionType}.` },
  };
}

export async function approveActionProposal(input: { proposalId: string; actor: string; confirmationText?: string; alwaysAllow?: boolean }) {
  const rows = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  const proposal = rows[0];
  if (!proposal) return null;
  if (proposal.status !== "pending") return serializeProposal(proposal);
  if (proposal.expiresAt && proposal.expiresAt.getTime() < Date.now()) {
    await db.update(actionProposals).set({ status: "expired", resolvedAt: new Date(), resolvedBy: input.actor, updatedAt: new Date() }).where(eq(actionProposals.id, proposal.id));
    const expired = await db.select().from(actionProposals).where(eq(actionProposals.id, proposal.id)).limit(1);
    return serializeProposal(expired[0]);
  }
  if (["high", "critical"].includes(proposal.riskLevel) && input.confirmationText !== "APPROVE") {
    throw new Error("high-risk proposal requires confirmation text APPROVE");
  }

  try {
    const execution = await executeActionProposal(proposal, input.actor, {
      allowHighRisk: Boolean(input.alwaysAllow || ["high", "critical"].includes(proposal.riskLevel)),
    });
    const status = execution.executed ? "executed" : "approved";
    await db
      .update(actionProposals)
      .set({
        status,
        resourceType: execution.resourceType ?? proposal.resourceType,
        resourceId: execution.resourceId ?? proposal.resourceId,
        resolvedAt: new Date(),
        resolvedBy: input.actor,
        executionResult: JSON.stringify(execution.result),
        updatedAt: new Date(),
      })
      .where(eq(actionProposals.id, proposal.id));
    await addAuditLog({
      actor: input.actor,
      action: status === "executed" ? "action_proposal_executed" : "action_proposal_approved",
      entityType: "action_proposal",
      entityId: proposal.id,
      metadata: { actionType: proposal.actionType, resourceType: execution.resourceType, resourceId: execution.resourceId },
    });
    const canPersistTrusted = !(proposal.category === "home_assistant" && ["high", "critical"].includes(proposal.riskLevel));
    if (input.alwaysAllow && proposal.userId && canPersistTrusted) {
      await upsertTrustedActionForProposal({ proposal: serializeProposal(proposal), userId: proposal.userId });
    }
    await saveConversationEvent({
      conversationId: proposal.conversationId,
      turnId: null,
      type: "receipt",
      resourceType: "action_proposal",
      resourceId: proposal.id,
      payload: {
        status,
        title: proposal.title,
        summary: status === "executed" ? "Approved · Action completed" : "Approved · Waiting for execution",
        result: execution.result,
      },
    });
  } catch (err) {
    await db
      .update(actionProposals)
      .set({
        status: "failed",
        resolvedAt: new Date(),
        resolvedBy: input.actor,
        executionResult: JSON.stringify({ error: err instanceof Error ? err.message : "execution failed" }),
        updatedAt: new Date(),
      })
      .where(eq(actionProposals.id, proposal.id));
    await saveConversationEvent({
      conversationId: proposal.conversationId,
      turnId: null,
      type: "error",
      resourceType: "action_proposal",
      resourceId: proposal.id,
      payload: {
        status: "failed",
        title: proposal.title,
        summary: "Failed · Could not complete action",
        error: err instanceof Error ? err.message : "execution failed",
      },
    });
  }

  const updated = await db.select().from(actionProposals).where(eq(actionProposals.id, proposal.id)).limit(1);
  return serializeProposal(updated[0]);
}

export async function retryActionProposal(input: { proposalId: string; actor: string }) {
  const existing = await getActionProposal(input.proposalId);
  if (!existing) return null;
  const retriableStatuses = new Set(["failed", "stale", "declined", "approved", "expired"]);
  if (!retriableStatuses.has(existing.status)) return existing;
  const cloned = await createActionProposal({
    conversationId: existing.conversationId,
    userId: existing.userId ?? undefined,
    category: existing.category,
    actionType: existing.actionType,
    resourceType: existing.resourceType ?? undefined,
    resourceId: existing.resourceId ?? undefined,
    title: existing.title,
    summary: existing.summary,
    payload: existing.payload,
    before: existing.before ?? undefined,
    after: existing.after ?? undefined,
    riskLevel: existing.riskLevel,
  });
  await addAuditLog({
    actor: input.actor,
    action: "action_proposal_retried",
    entityType: "action_proposal",
    entityId: input.proposalId,
    metadata: { clonedProposalId: cloned.id },
  });
  return cloned;
}

export async function editDraftProposal(input: {
  proposalId: string;
  actor: string;
  title?: string;
  summary?: string;
  payload?: Record<string, unknown>;
}) {
  const rows = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  const proposal = rows[0];
  if (!proposal) return null;
  if (proposal.actionType !== "execute_draft") {
    throw new Error("only execute_draft proposals are editable");
  }
  const nextPayload = input.payload ? JSON.stringify(input.payload) : proposal.payload;
  await db
    .update(actionProposals)
    .set({
      title: input.title?.trim() ? input.title.trim() : proposal.title,
      summary: input.summary?.trim() ? input.summary.trim() : proposal.summary,
      payload: nextPayload,
      status: "pending",
      resolvedAt: null,
      resolvedBy: null,
      executionResult: null,
      updatedAt: new Date(),
    })
    .where(eq(actionProposals.id, input.proposalId));
  await addAuditLog({
    actor: input.actor,
    action: "action_proposal_edited",
    entityType: "action_proposal",
    entityId: input.proposalId,
    metadata: {
      title: input.title,
      summary: input.summary,
      payloadEdited: Boolean(input.payload),
    },
  });
  const updated = await db.select().from(actionProposals).where(eq(actionProposals.id, input.proposalId)).limit(1);
  return serializeProposal(updated[0]);
}

export async function listOverdueInvoices(limit = 200, agingAsOf?: string) {
  const now = agingAsOf ? new Date(agingAsOf) : new Date();
  return db
    .select()
    .from(invoices)
    .where(and(inArray(invoices.status, ["issued", "overdue"]), lte(invoices.dueDate, now)))
    .orderBy(desc(invoices.dueDate))
    .limit(limit);
}

export async function createApproval(input: { actionType: string; resourceId: string; payload: unknown }) {
  const rowId = id("appr");
  await db.insert(approvals).values({
    id: rowId,
    actionType: input.actionType,
    resourceId: input.resourceId,
    status: "pending",
    payload: JSON.stringify(input.payload),
  });
  await addAuditLog({
    actor: "system",
    action: "approval_requested",
    entityType: "approval",
    entityId: rowId,
    metadata: { actionType: input.actionType, resourceId: input.resourceId },
  });
  const rows = await db.select().from(approvals).where(eq(approvals.id, rowId)).limit(1);
  return rows[0];
}

export async function resolveApproval(input: { approvalId: string; approved: boolean; actor?: string; reason?: string }) {
  const rows = await db.select().from(approvals).where(eq(approvals.id, input.approvalId)).limit(1);
  const approval = rows[0];
  if (!approval) return null;
  if (approval.status !== "pending") return approval;
  const nextStatus = input.approved ? "approved" : "rejected";
  await db
    .update(approvals)
    .set({
      status: nextStatus,
      approvedBy: input.actor ?? "dashboard-user",
      rejectedReason: input.approved ? null : (input.reason ?? "rejected"),
      resolvedAt: new Date(),
      consumedAt: input.approved ? null : new Date(),
      consumedBy: input.approved ? null : (input.actor ?? "dashboard-user"),
    })
    .where(eq(approvals.id, input.approvalId));
  await addAuditLog({
    actor: input.actor ?? "dashboard-user",
    action: "approval_resolved",
    entityType: "approval",
    entityId: input.approvalId,
    metadata: { status: nextStatus, reason: input.reason },
  });
  const updated = await db.select().from(approvals).where(eq(approvals.id, input.approvalId)).limit(1);
  return updated[0] ?? null;
}

export async function claimApprovedReminderApprovals(workerId: string, limit = 50) {
  const claimed = await db.execute(sql`
    with due as (
      select id
      from approvals
      where status = 'approved'
        and action_type = 'send_payment_reminder'
        and consumed_at is null
      order by resolved_at asc nulls last, created_at asc
      limit ${limit}
      for update skip locked
    )
    update approvals a
      set consumed_at = now(),
          consumed_by = ${workerId}
    from due
    where a.id = due.id
    returning a.*
  `) as any;
  return (claimed.rows ?? claimed) as Array<typeof approvals.$inferSelect>;
}

export async function addAuditLog(input: { actor: string; action: string; entityType: string; entityId: string; metadata?: unknown }) {
  await db.insert(auditLogs).values({
    id: id("audit"),
    actor: input.actor,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    metadata: input.metadata ? JSON.stringify(input.metadata) : null,
  });
}

export async function claimDuePaymentSchedules(workerId: string, limit = 10) {
  const claimed = await db.execute(sql`
    with due as (
      select id
      from payment_schedules
      where enabled = 1
        and next_run_at is not null
        and next_run_at <= now()
        and (lease_expires_at is null or lease_expires_at < now())
      order by next_run_at asc
      limit ${limit}
      for update skip locked
    )
    update payment_schedules s
      set lease_owner = ${workerId},
          lease_expires_at = now() + interval '60 seconds',
          updated_at = now()
    from due
    where s.id = due.id
    returning s.*
  `) as any;
  return (claimed.rows ?? claimed) as Array<typeof paymentSchedules.$inferSelect>;
}

export async function releasePaymentScheduleLease(scheduleId: string, cadence: string, timezone = "UTC") {
  await db
    .update(paymentSchedules)
    .set({
      nextRunAt: computeNextRunAt(cadence, timezone),
      leaseOwner: null,
      leaseExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(paymentSchedules.id, scheduleId));
}

export async function createPaymentReminder(input: {
  scheduleId: string;
  invoiceId: string;
  clientId: string;
  reminderType: "upcoming" | "overdue" | "follow_up";
  status?: string;
  approvalId?: string;
}) {
  const rowId = id("pr");
  await db.insert(paymentReminders).values({
    id: rowId,
    scheduleId: input.scheduleId,
    invoiceId: input.invoiceId,
    clientId: input.clientId,
    reminderType: input.reminderType,
    status: input.status ?? "queued",
    approvalId: input.approvalId,
    channel: "email",
  });
  const rows = await db.select().from(paymentReminders).where(eq(paymentReminders.id, rowId)).limit(1);
  await addAuditLog({
    actor: "worker",
    action: "reminder_queued",
    entityType: "payment_reminder",
    entityId: rowId,
  });
  return rows[0];
}

export async function updatePaymentReminder(reminderId: string, patch: Partial<{
  status: string;
  providerMessageId: string | null;
  providerStatus: string | null;
  retries: number;
  lastError: string | null;
  sentAt: Date | null;
  approvalId: string | null;
}>) {
  await db.update(paymentReminders).set({ ...patch, updatedAt: new Date() }).where(eq(paymentReminders.id, reminderId));
  const rows = await db.select().from(paymentReminders).where(eq(paymentReminders.id, reminderId)).limit(1);
  return rows[0] ?? null;
}

export async function getPaymentReminder(reminderId: string) {
  const rows = await db.select().from(paymentReminders).where(eq(paymentReminders.id, reminderId)).limit(1);
  return rows[0] ?? null;
}

export async function getPaymentScheduleContext(scheduleId: string) {
  const schedules = await db.select().from(paymentSchedules).where(eq(paymentSchedules.id, scheduleId)).limit(1);
  const schedule = schedules[0];
  if (!schedule) return null;
  const invRows = await db.select().from(invoices).where(eq(invoices.id, schedule.invoiceId)).limit(1);
  const invoice = invRows[0];
  if (!invoice) return null;
  const clientRows = await db.select().from(clients).where(eq(clients.id, invoice.clientId)).limit(1);
  const client = clientRows[0] ?? null;
  return { schedule, invoice, client };
}
