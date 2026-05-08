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
        engagement_audit_events,
        engagement_ledger_entries,
        engagement_participants,
        engagements,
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

  it("creates an engagement ledger and computes full accounting summary", async () => {
    await seedUser("user_engagement_1");

    const engagement = await store.createEngagement({
      userId: "user_engagement_1",
      title: "Hamidu laptop sale",
      type: "resale",
      status: "active",
      currency: "TZS",
      description: "Sell a friend's laptop and settle the balance.",
    });

    await store.addEngagementParticipant({
      engagementId: engagement.id,
      name: "Hamidu",
      role: "owner",
    });

    await store.addEngagementParticipant({
      engagementId: engagement.id,
      name: "Customer",
      role: "customer",
    });

    await store.addEngagementLedgerEntry({
      engagementId: engagement.id,
      entryType: "income",
      label: "Customer payment",
      amount: 360000,
      currency: "TZS",
    });
    await store.addEngagementLedgerEntry({
      engagementId: engagement.id,
      entryType: "expense",
      label: "Transport",
      amount: 2000,
      currency: "TZS",
    });
    await store.addEngagementLedgerEntry({
      engagementId: engagement.id,
      entryType: "expense",
      label: "Transport",
      amount: 8000,
      currency: "TZS",
    });
    await store.addEngagementLedgerEntry({
      engagementId: engagement.id,
      entryType: "user_cut",
      label: "Fredy cut",
      amount: 20000,
      currency: "TZS",
    });
    await store.addEngagementLedgerEntry({
      engagementId: engagement.id,
      entryType: "payable",
      label: "Hamidu cut",
      amount: 20000,
      currency: "TZS",
    });

    const summary = await store.getEngagementSummary(engagement.id);

    expect(summary.grossIncome).toBe("360000.00");
    expect(summary.expenses).toBe("10000.00");
    expect(summary.userProfit).toBe("20000.00");
    expect(summary.payables).toBe("20000.00");
    expect(summary.remainingBalance).toBe("310000.00");
    expect(summary.currency).toBe("TZS");
  }, 20000);

  it("approves an engagement proposal and creates ledger records with receipt", async () => {
    await seedUser("user_engagement_2");
    await store.saveMessage({
      conversationId: "conv_engagement_1",
      role: "user",
      content: "Laptop sale customer paid 360k transport 2k transport 8k Fredy cut 20k Hamidu cut 20k",
      turnId: "turn_engagement_1",
    });

    const proposal = await store.createActionProposal({
      conversationId: "conv_engagement_1",
      turnId: "turn_engagement_1",
      userId: "user_engagement_2",
      category: "finance",
      actionType: "create_engagement_with_ledger",
      resourceType: "engagement",
      title: "Create engagement: Hamidu laptop sale",
      summary: "Review the laptop sale ledger before saving it.",
      payload: {
        title: "Hamidu laptop sale",
        type: "resale",
        currency: "TZS",
        participants: [
          { name: "Hamidu", role: "owner" },
          { name: "Customer", role: "customer" },
        ],
        entries: [
          { entryType: "income", label: "Customer payment", amount: 360000 },
          { entryType: "expense", label: "Transport", amount: 2000 },
          { entryType: "expense", label: "Transport", amount: 8000 },
          { entryType: "user_cut", label: "Fredy cut", amount: 20000 },
          { entryType: "payable", label: "Hamidu cut", amount: 20000 },
        ],
      },
    });

    const approved = await store.approveActionProposal({
      proposalId: proposal.id,
      actor: "tester",
    });

    expect(approved?.status).toBe("executed");
    expect(approved?.resourceType).toBe("engagement");
    expect(approved?.resourceId).toMatch(/^engagement_/);

    const summary = await store.getEngagementSummary(approved?.resourceId);
    expect(summary.remainingBalance).toBe("310000.00");

    const timeline = await store.listConversationTimelinePage("conv_engagement_1", {
      page: 1,
      pageSize: 50,
      order: "asc",
    });
    expect(
      timeline.data.some(
        (item: any) =>
          item.type === "receipt" &&
          typeof item.event?.payload?.summary === "string" &&
          item.event.payload.summary.includes("Approved"),
      ),
    ).toBe(true);
  }, 20000);
});
