import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@boop/db";
import {
  agentLogs,
  conversations,
  executionAgents,
  messages,
  sendblueDedup,
  usageRecords,
} from "@boop/db";

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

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
