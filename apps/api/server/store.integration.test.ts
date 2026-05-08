import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";

function loadDatabaseUrlFromEnvFiles(): string | undefined {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();

  const root = resolve(process.cwd(), "../..");
  for (const name of [".env.local", ".env"]) {
    const file = resolve(root, name);
    if (!existsSync(file)) continue;
    const lines = readFileSync(file, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^DATABASE_URL=(.*)$/);
      if (!match) continue;
      const value = match[1].trim();
      if (!value) continue;
      process.env.DATABASE_URL = value;
      return value;
    }
  }
  return undefined;
}

const hasDb = Boolean(loadDatabaseUrlFromEnvFiles());
const describeIfDb = hasDb ? describe : describe.skip;

describeIfDb("store integration (postgres)", () => {
  let db: any;
  let pool: any;
  let schema: any;
  let store: any;
  let sqlTag: any;

  async function resetDb() {
    await db.execute(sqlTag`
      truncate table
        conversation_events,
        action_proposals,
        notifications,
        push_subscriptions,
        general_reminders,
        payment_reminders,
        approvals,
        payment_schedules,
        invoices,
        deals,
        clients,
        transactions,
        audit_logs,
        agent_logs,
        execution_agents,
        usage_records,
        event_snapshots,
        drafts,
        memory_embeddings,
        memories,
        automation_runs,
        automations,
        messages,
        conversations,
        sessions,
        accounts,
        verifications,
        users
      restart identity cascade
    `);
  }

  async function seedUser(id: string) {
    await db.insert(schema.users).values({
      id,
      email: `${id}@test.local`,
      name: `User ${id}`,
      role: "owner",
      emailVerified: 1,
    });
  }

  beforeAll(async () => {
    const orm = await import("@boop/db");
    const drizzle = await import("drizzle-orm");
    db = orm.db;
    pool = orm.pool;
    schema = orm;
    store = await import("./store.js");
    sqlTag = drizzle.sql;
    await migrate(db, { migrationsFolder: resolve(process.cwd(), "../../packages/db/drizzle") });
    await db.execute(sqlTag`select 1`);
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("creates proposal, approves it, and persists timeline receipt", async () => {
    await seedUser("user_store_1");

    await store.saveMessage({
      conversationId: "conv_store_1",
      role: "user",
      content: "create reminder",
      turnId: "turn_store_1",
    });

    const proposal = await store.createActionProposal({
      conversationId: "conv_store_1",
      turnId: "turn_store_1",
      userId: "user_store_1",
      category: "reminders",
      actionType: "create_general_reminder",
      title: "Create reminder",
      summary: "Create reminder for follow-up",
      payload: {
        title: "Follow up client",
        dueAt: new Date(Date.now() + 3600_000).toISOString(),
      },
    });

    expect(proposal.status).toBe("pending");

    const approved = await store.approveActionProposal({
      proposalId: proposal.id,
      actor: "tester",
    });

    expect(approved?.status).toBe("executed");

    const reminders = await store.listUnifiedRemindersPage({
      userId: "user_store_1",
      page: 1,
      pageSize: 20,
      order: "desc",
    });
    expect(reminders.data.some((row: any) => row.title.includes("Follow up client"))).toBe(true);

    const timeline = await store.listConversationTimelinePage("conv_store_1", {
      page: 1,
      pageSize: 50,
      order: "asc",
    });
    expect(timeline.data.some((item: any) => item.type === "proposal")).toBe(true);
    expect(
      timeline.data.some(
        (item: any) =>
          item.type === "receipt" &&
          typeof item.event?.payload?.summary === "string" &&
          item.event.payload.summary.includes("Approved"),
      ),
    ).toBe(true);
  }, 20000);

  it("declines a proposal and stores declined receipt event", async () => {
    await seedUser("user_store_2");
    await store.saveMessage({
      conversationId: "conv_store_2",
      role: "user",
      content: "no changes",
      turnId: "turn_store_2",
    });

    const proposal = await store.createActionProposal({
      conversationId: "conv_store_2",
      turnId: "turn_store_2",
      userId: "user_store_2",
      category: "finance",
      actionType: "create_transaction",
      title: "Create transaction",
      summary: "Create expense transaction",
      payload: { type: "expense", amount: 24 },
    });

    const declined = await store.declineActionProposal({
      proposalId: proposal.id,
      actor: "tester",
      reason: "not needed",
    });
    expect(declined?.status).toBe("declined");

    const timeline = await store.listConversationTimelinePage("conv_store_2", {
      page: 1,
      pageSize: 50,
      order: "asc",
    });
    expect(
      timeline.data.some(
        (item: any) =>
          item.type === "receipt" &&
          typeof item.event?.payload?.summary === "string" &&
          item.event.payload.summary.includes("Declined"),
      ),
    ).toBe(true);
  }, 20000);

  it("resolves and consumes reminder approvals safely", async () => {
    const approval = await store.createApproval({
      actionType: "send_payment_reminder",
      resourceId: "rem_test_1",
      payload: { channel: "email" },
    });

    const resolved = await store.resolveApproval({
      approvalId: approval.id,
      approved: true,
      actor: "approver",
    });
    expect(resolved?.status).toBe("approved");

    const claimed = await store.claimApprovedReminderApprovals("worker_test", 10);
    expect(claimed.length).toBe(1);
    expect(claimed[0].consumedBy ?? claimed[0].consumed_by).toBe("worker_test");

    const approvalsPage = await store.listApprovalsPage({
      page: 1,
      pageSize: 20,
      consumed: "yes",
      order: "desc",
    });
    expect(approvalsPage.data.some((row: any) => row.id === approval.id)).toBe(true);
  }, 20000);
});
