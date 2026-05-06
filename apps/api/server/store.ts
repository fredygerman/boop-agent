import { and, asc, desc, eq, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db } from "@boop/db";
import {
  agentLogs,
  automationRuns,
  automations,
  conversations,
  drafts,
  executionAgents,
  memories,
  memoryEmbeddings,
  messages,
  sendblueDedup,
  settings,
  usageRecords,
} from "@boop/db";
import { embed } from "./embeddings.js";

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export type EventDTO = {
  id: string;
  source: "message" | "agent_log" | "automation_run" | "usage";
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
  await db.insert(messages).values({
    id: rowId,
    conversationId: input.conversationId,
    role: input.role,
    content: input.content,
    agentId: input.agentId,
    turnId: input.turnId,
  });

  const existing = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(conversations).values({
      id: input.conversationId,
      messageCount: 1,
    });
  } else {
    await db
      .update(conversations)
      .set({
        messageCount: existing[0].messageCount + 1,
        lastActivityAt: new Date(),
      })
      .where(eq(conversations.id, input.conversationId));
  }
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

function computeNextRunAt(schedule: string): Date | null {
  const now = Date.now();
  // Very small cron parser for minute/hour/day/month/dow. Good enough for phase bootstrapping.
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return null;

  const [minField, hourField] = parts;
  const minutes = minField === "*" ? [...Array(60).keys()] : [Number(minField)].filter((n) => Number.isInteger(n) && n >= 0 && n < 60);
  const hours = hourField === "*" ? [...Array(24).keys()] : [Number(hourField)].filter((n) => Number.isInteger(n) && n >= 0 && n < 24);
  if (minutes.length === 0 || hours.length === 0) return null;

  for (let offset = 1; offset <= 60 * 24 * 14; offset += 1) {
    const candidate = new Date(now + offset * 60_000);
    if (hours.includes(candidate.getHours()) && minutes.includes(candidate.getMinutes())) {
      return candidate;
    }
  }
  return null;
}

export async function listAutomations(limit = 200) {
  const rows = await db.select().from(automations).orderBy(desc(automations.createdAt)).limit(limit);
  return rows.map((r) => ({ ...r, integrations: parseJsonArray(r.integrations), enabled: Boolean(r.enabled) }));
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
    nextRunAt: input.enabled === false ? null : computeNextRunAt(input.schedule),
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
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.task !== undefined) patch.task = updates.task;
  if (updates.integrations !== undefined) patch.integrations = JSON.stringify(updates.integrations);
  if (updates.schedule !== undefined) patch.schedule = updates.schedule;
  if (updates.timezone !== undefined) patch.timezone = updates.timezone;
  if (updates.enabled !== undefined) patch.enabled = updates.enabled ? 1 : 0;
  if (updates.notifyConversationId !== undefined) patch.notifyConversationId = updates.notifyConversationId;
  if (updates.schedule !== undefined || updates.enabled !== undefined) {
    patch.nextRunAt = updates.enabled === false ? null : computeNextRunAt(String(patch.schedule ?? "* * * * *"));
  }

  await db.update(automations).set(patch as any).where(eq(automations.id, automationId));
  const rows = await db.select().from(automations).where(eq(automations.id, automationId)).limit(1);
  if (!rows[0]) return null;
  return { ...rows[0], integrations: parseJsonArray(rows[0].integrations), enabled: Boolean(rows[0].enabled) };
}

export async function deleteAutomation(automationId: string) {
  await db.delete(automations).where(eq(automations.id, automationId));
}

export async function listAutomationRuns(limit = 200) {
  return db.select().from(automationRuns).orderBy(desc(automationRuns.startedAt)).limit(limit);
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
      nextRunAt: computeNextRunAt(input.schedule),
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
  const [messageRows, agentRows, runRows, usageRows] = await Promise.all([
    db.select().from(messages).orderBy(desc(messages.createdAt)).limit(limit),
    db.select().from(agentLogs).orderBy(desc(agentLogs.createdAt)).limit(limit),
    db.select().from(automationRuns).orderBy(desc(automationRuns.startedAt)).limit(limit),
    db.select().from(usageRecords).orderBy(desc(usageRecords.createdAt)).limit(limit),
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
  ];

  events.sort((a, b) => (a.at < b.at ? 1 : -1));
  return events.slice(0, limit);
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
