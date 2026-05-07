import { and, asc, desc, eq, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db } from "@boop/db";
import {
  agentLogs,
  approvals,
  auditLogs,
  automationRuns,
  automations,
  clients,
  conversations,
  deals,
  drafts,
  eventSnapshots,
  executionAgents,
  invoices,
  memories,
  memoryEmbeddings,
  messages,
  paymentReminders,
  paymentSchedules,
  sendblueDedup,
  settings,
  usageRecords,
} from "@boop/db";
import { embed } from "./embeddings.js";
import { computeNextRunAt } from "./schedule.js";
import { assertAllowedSortBy, buildPageMeta, normalizePage, type PageMeta, type PageParams } from "./list-query.js";

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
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
