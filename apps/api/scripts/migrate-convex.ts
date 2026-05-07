#!/usr/bin/env tsx
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, inArray } from "drizzle-orm";
import {
  automations,
  conversations,
  db,
  eventSnapshots,
  memories,
  memoryEmbeddings,
  messages,
  settings,
} from "@boop/db";
import { backfillMissingMemoryEmbeddings } from "../server/store.js";

type Entity = "messages" | "memories" | "automations" | "events";

type MigrationReport = {
  entity: Entity;
  sourceCount: number;
  processed: number;
  inserted: number;
  skipped: number;
  conflicts: number;
  invalid: number;
  checkpoint: number;
  dryRun: boolean;
  timestamp: string;
  notes: string[];
};

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../..");
const exportDir = resolve(repoRoot, "data/convex-export");
const reportDir = resolve(repoRoot, "data/migration-reports");

function readJsonArray(file: string): any[] {
  if (!existsSync(file)) return [];
  const raw = JSON.parse(readFileSync(file, "utf8"));
  return Array.isArray(raw) ? raw : [];
}

function fingerprint(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function getCheckpoint(entity: Entity): Promise<number> {
  const key = `migration.convex.${entity}.checkpoint`;
  const row = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  const value = Number(row[0]?.value ?? 0);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

async function setCheckpoint(entity: Entity, value: number): Promise<void> {
  const key = `migration.convex.${entity}.checkpoint`;
  await db
    .insert(settings)
    .values({ key, value: String(value) })
    .onConflictDoUpdate({ target: settings.key, set: { value: String(value), updatedAt: new Date() } });
}

function ensureReportDir() {
  if (!existsSync(reportDir)) mkdirSync(reportDir, { recursive: true });
}

function writeReport(report: MigrationReport) {
  ensureReportDir();
  const ts = report.timestamp.replace(/[:.]/g, "-");
  const jsonPath = resolve(reportDir, `convex-${report.entity}-${ts}.json`);
  const mdPath = resolve(reportDir, `convex-${report.entity}-${ts}.md`);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(
    mdPath,
    `# Convex Migration Report: ${report.entity}

- timestamp: ${report.timestamp}
- dryRun: ${report.dryRun}
- sourceCount: ${report.sourceCount}
- processed: ${report.processed}
- inserted: ${report.inserted}
- skipped: ${report.skipped}
- conflicts: ${report.conflicts}
- invalid: ${report.invalid}
- checkpoint: ${report.checkpoint}

## Notes
${report.notes.length ? report.notes.map((n) => `- ${n}`).join("\n") : "- none"}
`,
  );
  return { jsonPath, mdPath };
}

async function migrateMessages(dryRun: boolean): Promise<MigrationReport> {
  const source = readJsonArray(resolve(exportDir, "messages.json"));
  const start = await getCheckpoint("messages");
  let processed = 0;
  let inserted = 0;
  let skipped = 0;
  let conflicts = 0;
  let invalid = 0;
  const notes: string[] = [];

  for (let i = start; i < source.length; i += 1) {
    const row = source[i];
    if (!row?.id || !row?.conversationId || !row?.role || !row?.content) {
      invalid += 1;
      continue;
    }
    processed += 1;
    if (dryRun) continue;
    const msg = {
      id: String(row.id),
      conversationId: String(row.conversationId),
      role: String(row.role),
      content: String(row.content),
      agentId: row.agentId ? String(row.agentId) : null,
      turnId: row.turnId ? String(row.turnId) : null,
      createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
    };
    await db
      .insert(conversations)
      .values({
        id: msg.conversationId,
        messageCount: 0,
        lastActivityAt: msg.createdAt,
      })
      .onConflictDoNothing();

    const existing = await db.select().from(messages).where(eq(messages.id, msg.id)).limit(1);
    if (existing[0]) {
      const same = fingerprint(existing[0]) === fingerprint({ ...existing[0], createdAt: existing[0].createdAt.toISOString() });
      if (same) skipped += 1;
      else conflicts += 1;
      continue;
    }
    await db.insert(messages).values(msg as any);
    inserted += 1;
    await setCheckpoint("messages", i + 1);
  }

  if (!dryRun) {
    notes.push("Conversation message_count is not recomputed in this command; runtime updates it incrementally.");
  }

  return {
    entity: "messages",
    sourceCount: source.length,
    processed,
    inserted,
    skipped,
    conflicts,
    invalid,
    checkpoint: dryRun ? start : await getCheckpoint("messages"),
    dryRun,
    timestamp: new Date().toISOString(),
    notes,
  };
}

async function migrateMemories(dryRun: boolean): Promise<MigrationReport> {
  const source = readJsonArray(resolve(exportDir, "memories.json"));
  const start = await getCheckpoint("memories");
  let processed = 0;
  let inserted = 0;
  let skipped = 0;
  let conflicts = 0;
  let invalid = 0;
  const notes: string[] = [];

  for (let i = start; i < source.length; i += 1) {
    const row = source[i];
    if (!row?.id || !row?.content) {
      invalid += 1;
      continue;
    }
    processed += 1;
    if (dryRun) continue;
    const mem = {
      id: String(row.id),
      content: String(row.content),
      tier: String(row.tier ?? "long"),
      segment: String(row.segment ?? "context"),
      lifecycle: String(row.lifecycle ?? "active"),
      importance: Number(row.importance ?? 5),
      createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
    };
    const existing = await db.select().from(memories).where(eq(memories.id, mem.id)).limit(1);
    if (existing[0]) {
      const same = fingerprint(existing[0]) === fingerprint({ ...existing[0], createdAt: existing[0].createdAt.toISOString() });
      if (same) skipped += 1;
      else conflicts += 1;
      continue;
    }
    await db.insert(memories).values(mem as any);
    inserted += 1;

    if (Array.isArray(row.embedding) && row.embedding.length > 0) {
      await db
        .insert(memoryEmbeddings)
        .values({
          id: `memb_migr_${createHash("sha1").update(mem.id).digest("hex").slice(0, 16)}`,
          memoryId: mem.id,
          embedding: JSON.stringify(row.embedding),
        })
        .onConflictDoNothing();
    }

    await setCheckpoint("memories", i + 1);
  }

  if (!dryRun) {
    const backfill = await backfillMissingMemoryEmbeddings(10000);
    notes.push(`Embedding backfill completed: ${backfill.embedded} newly embedded memories.`);
  }

  return {
    entity: "memories",
    sourceCount: source.length,
    processed,
    inserted,
    skipped,
    conflicts,
    invalid,
    checkpoint: dryRun ? start : await getCheckpoint("memories"),
    dryRun,
    timestamp: new Date().toISOString(),
    notes,
  };
}

async function migrateAutomations(dryRun: boolean): Promise<MigrationReport> {
  const source = readJsonArray(resolve(exportDir, "automations.json"));
  const start = await getCheckpoint("automations");
  let processed = 0;
  let inserted = 0;
  let skipped = 0;
  let conflicts = 0;
  let invalid = 0;

  for (let i = start; i < source.length; i += 1) {
    const row = source[i];
    if (!row?.id || !row?.name || !row?.task || !row?.schedule) {
      invalid += 1;
      continue;
    }
    processed += 1;
    if (dryRun) continue;
    const auto = {
      id: String(row.id),
      name: String(row.name),
      task: String(row.task),
      integrations: JSON.stringify(Array.isArray(row.integrations) ? row.integrations : []),
      schedule: String(row.schedule),
      timezone: String(row.timezone ?? "UTC"),
      enabled: row.enabled === false || row.enabled === 0 ? 0 : 1,
      nextRunAt: row.nextRunAt ? new Date(row.nextRunAt) : null,
      lastRunAt: row.lastRunAt ? new Date(row.lastRunAt) : null,
      notifyConversationId: row.notifyConversationId ? String(row.notifyConversationId) : null,
      createdAt: row.createdAt ? new Date(row.createdAt) : new Date(),
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : new Date(),
    };
    const existing = await db.select().from(automations).where(eq(automations.id, auto.id)).limit(1);
    if (existing[0]) {
      const same = fingerprint(existing[0]) === fingerprint({
        ...existing[0],
        nextRunAt: existing[0].nextRunAt?.toISOString() ?? null,
        lastRunAt: existing[0].lastRunAt?.toISOString() ?? null,
        createdAt: existing[0].createdAt.toISOString(),
        updatedAt: existing[0].updatedAt.toISOString(),
      });
      if (same) skipped += 1;
      else conflicts += 1;
      continue;
    }
    await db.insert(automations).values(auto as any);
    inserted += 1;
    await setCheckpoint("automations", i + 1);
  }

  return {
    entity: "automations",
    sourceCount: source.length,
    processed,
    inserted,
    skipped,
    conflicts,
    invalid,
    checkpoint: dryRun ? start : await getCheckpoint("automations"),
    dryRun,
    timestamp: new Date().toISOString(),
    notes: [],
  };
}

async function migrateEvents(dryRun: boolean): Promise<MigrationReport> {
  const source = readJsonArray(resolve(exportDir, "events.json"));
  const start = await getCheckpoint("events");
  let processed = 0;
  let inserted = 0;
  let skipped = 0;
  let conflicts = 0;
  let invalid = 0;

  for (let i = start; i < source.length; i += 1) {
    const row = source[i];
    if (!row?.id || !row?.title || !row?.detail || !row?.at) {
      invalid += 1;
      continue;
    }
    processed += 1;
    if (dryRun) continue;
    const event = {
      id: String(row.id),
      source: String(row.source ?? "legacy"),
      title: String(row.title).slice(0, 128),
      detail: String(row.detail),
      at: new Date(row.at),
      originMetadata: row.metadata ? JSON.stringify(row.metadata) : null,
    };
    const existing = await db.select().from(eventSnapshots).where(eq(eventSnapshots.id, event.id)).limit(1);
    if (existing[0]) {
      const same = fingerprint(existing[0]) === fingerprint({ ...existing[0], at: existing[0].at.toISOString(), createdAt: existing[0].createdAt.toISOString() });
      if (same) skipped += 1;
      else conflicts += 1;
      continue;
    }
    await db.insert(eventSnapshots).values(event as any);
    inserted += 1;
    await setCheckpoint("events", i + 1);
  }

  return {
    entity: "events",
    sourceCount: source.length,
    processed,
    inserted,
    skipped,
    conflicts,
    invalid,
    checkpoint: dryRun ? start : await getCheckpoint("events"),
    dryRun,
    timestamp: new Date().toISOString(),
    notes: [],
  };
}

async function validateCore4() {
  const messagesSource = readJsonArray(resolve(exportDir, "messages.json"));
  const memoriesSource = readJsonArray(resolve(exportDir, "memories.json"));
  const automationsSource = readJsonArray(resolve(exportDir, "automations.json"));
  const eventsSource = readJsonArray(resolve(exportDir, "events.json"));

  const messageIds = messagesSource.map((x) => String(x.id)).filter(Boolean);
  const memoryIds = memoriesSource.map((x) => String(x.id)).filter(Boolean);
  const automationIds = automationsSource.map((x) => String(x.id)).filter(Boolean);
  const eventIds = eventsSource.map((x) => String(x.id)).filter(Boolean);

  const [msgRows, memRows, autoRows, eventRows] = await Promise.all([
    messageIds.length ? db.select({ id: messages.id }).from(messages).where(inArray(messages.id, messageIds)) : Promise.resolve([]),
    memoryIds.length ? db.select({ id: memories.id }).from(memories).where(inArray(memories.id, memoryIds)) : Promise.resolve([]),
    automationIds.length ? db.select({ id: automations.id }).from(automations).where(inArray(automations.id, automationIds)) : Promise.resolve([]),
    eventIds.length ? db.select({ id: eventSnapshots.id }).from(eventSnapshots).where(inArray(eventSnapshots.id, eventIds)) : Promise.resolve([]),
  ]);

  const report = {
    timestamp: new Date().toISOString(),
    source: {
      messages: messageIds.length,
      memories: memoryIds.length,
      automations: automationIds.length,
      events: eventIds.length,
    },
    targetMatched: {
      messages: msgRows.length,
      memories: memRows.length,
      automations: autoRows.length,
      events: eventRows.length,
    },
    gaps: {
      messages: messageIds.length - msgRows.length,
      memories: memoryIds.length - memRows.length,
      automations: automationIds.length - autoRows.length,
      events: eventIds.length - eventRows.length,
    },
    pass: messageIds.length === msgRows.length
      && memoryIds.length === memRows.length
      && automationIds.length === autoRows.length
      && eventIds.length === eventRows.length,
  };

  ensureReportDir();
  const ts = report.timestamp.replace(/[:.]/g, "-");
  const jsonPath = resolve(reportDir, `convex-validate-${ts}.json`);
  const mdPath = resolve(reportDir, `convex-validate-${ts}.md`);
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(
    mdPath,
    `# Convex Migration Validation

- timestamp: ${report.timestamp}
- pass: ${report.pass ? "yes" : "no"}

## Source counts
- messages: ${report.source.messages}
- memories: ${report.source.memories}
- automations: ${report.source.automations}
- events: ${report.source.events}

## Target matched
- messages: ${report.targetMatched.messages}
- memories: ${report.targetMatched.memories}
- automations: ${report.targetMatched.automations}
- events: ${report.targetMatched.events}

## Gaps
- messages: ${report.gaps.messages}
- memories: ${report.gaps.memories}
- automations: ${report.gaps.automations}
- events: ${report.gaps.events}
`,
  );
  console.log(`[validate] wrote ${jsonPath}`);
  console.log(`[validate] wrote ${mdPath}`);
  if (!report.pass) process.exitCode = 2;
}

async function runEntity(entity: Entity, dryRun: boolean) {
  const runner =
    entity === "messages"
      ? migrateMessages
      : entity === "memories"
        ? migrateMemories
        : entity === "automations"
          ? migrateAutomations
          : migrateEvents;

  const report = await runner(dryRun);
  const paths = writeReport(report);
  console.log(`[${entity}] wrote ${paths.jsonPath}`);
  console.log(`[${entity}] wrote ${paths.mdPath}`);
}

async function main() {
  const mode = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");
  if (!existsSync(exportDir)) {
    console.error(`[convex-migrate] missing export dir: ${exportDir}`);
    console.error("Expected JSON files: messages.json, memories.json, automations.json, events.json");
    process.exit(1);
  }

  if (mode === "validate") {
    await validateCore4();
    return;
  }
  if (mode === "all") {
    await runEntity("messages", dryRun);
    await runEntity("memories", dryRun);
    await runEntity("automations", dryRun);
    await runEntity("events", dryRun);
    return;
  }
  if (mode === "messages" || mode === "memories" || mode === "automations" || mode === "events") {
    await runEntity(mode, dryRun);
    return;
  }
  console.log("Usage: tsx scripts/migrate-convex.ts <messages|memories|automations|events|all|validate> [--dry-run]");
  process.exit(1);
}

main().catch((error) => {
  console.error("[convex-migrate] fatal", error);
  process.exit(1);
});
