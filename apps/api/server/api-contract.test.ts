import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";

vi.mock("./readiness.js", () => ({
  runReadinessChecks: vi.fn(async () => ({ ok: true })),
  validateRuntimeEnvOrThrow: vi.fn(() => {}),
}));

vi.mock("./sendblue.js", () => ({
  createSendblueRouter: vi.fn(() => express.Router()),
}));

vi.mock("./composio-routes.js", () => ({
  createComposioRouter: vi.fn(() => express.Router()),
}));

vi.mock("./integrations/registry.js", () => ({
  loadIntegrations: vi.fn(async () => {}),
}));

vi.mock("./embeddings.js", () => ({
  preloadLocalModel: vi.fn(() => {}),
}));

vi.mock("./interaction-agent.js", () => ({
  handleUserMessage: vi.fn(async () => ({ reply: "ok", proposals: [] })),
}));

vi.mock("./execution-agent.js", () => ({
  cancelAgent: vi.fn(() => true),
  retryAgent: vi.fn(async () => ({ id: "agent_1" })),
}));

vi.mock("./store.js", () => {
  const page = { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } };
  return {
    createClient: vi.fn(async () => ({ id: "client_1", name: "Acme", status: "active" })),
    createDeal: vi.fn(async () => ({ id: "deal_1", title: "Deal", stage: "lead", amount: "10", currency: "USD", clientId: "client_1" })),
    createEngagement: vi.fn(async () => ({ id: "engagement_1", title: "Laptop sale", type: "resale", status: "active", currency: "TZS" })),
    addEngagementLedgerEntry: vi.fn(async () => ({ id: "engentry_1", engagementId: "engagement_1", entryType: "income", label: "Payment", amount: "10", currency: "TZS" })),
    addEngagementParticipant: vi.fn(async () => ({ id: "engpart_1", engagementId: "engagement_1", name: "Hamidu", role: "owner" })),
    createInvoice: vi.fn(async () => ({ id: "inv_1", number: "INV-1", status: "draft", amountDue: "10", currency: "USD", dueDate: new Date().toISOString(), clientId: "client_1" })),
    countMemoriesByTier: vi.fn(async () => ({ short: 0, long: 0, permanent: 0 })),
    createAutomation: vi.fn(async () => ({ id: "auto_1", name: "Auto", enabled: true })),
    createPaymentSchedule: vi.fn(async () => ({ id: "ps_1" })),
    deleteAutomation: vi.fn(async () => {}),
    getMemoryGraph: vi.fn(async () => ({ nodes: [], links: [] })),
    getFinanceReport: vi.fn(async () => ({ overdueCount: 0, dueSoonCount: 0, reminderDeliveryRate: 0, reminderSent: 0, reminderFailed: 0, aging: { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_90_plus: 0 } })),
    getAgentFinanceSummary: vi.fn(async () => ({ overdueCount: 0, dueSoonCount: 0, expectedAmount: "0", expectedCurrency: "USD", pendingApprovalsCount: 0 })),
    getSimpleFinanceOverview: vi.fn(async () => ({ currency: "USD", todayTotal: "0", weekTotal: "0", todayByCategory: [], recentTransactions: [] })),
    getDailyExpenseNote: vi.fn(async () => ({ id: "dnote_1", userId: "user_owner", noteDate: "2026-05-10", body: "note" })),
    getDashboardCommandCenter: vi.fn(async () => ({ finance: { currency: "USD", todayTotal: "0", weekTotal: "0" }, reminders: [], pendingApprovals: [], recentActivity: [], connectedServices: [] })),
    getEngagement: vi.fn(async () => ({ id: "engagement_1", userId: "user_1", title: "Laptop sale", currency: "TZS" })),
    getEngagementDetail: vi.fn(async () => ({ engagement: { id: "engagement_1", title: "Laptop sale" }, participants: [], ledger: [], summary: { remainingBalance: "0.00" }, audit: [] })),
    getEngagementSummary: vi.fn(async () => ({ engagementId: "engagement_1", currency: "TZS", grossIncome: "0.00", expenses: "0.00", userProfit: "0.00", payables: "0.00", payablesPaid: "0.00", receivables: "0.00", receivablesReceived: "0.00", refunds: "0.00", adjustments: "0.00", remainingBalance: "0.00", netPosition: "0.00" })),
    getHomeAssistantSettings: vi.fn(async () => ({ userId: "user_owner", baseUrl: "http://ha.local:8123", tokenConfigured: true, enabled: true, lastCheckAt: null, lastCheckOk: null, lastCheckMessage: null })),
    upsertHomeAssistantSettings: vi.fn(async () => ({ userId: "user_owner", baseUrl: "http://ha.local:8123", tokenConfigured: true, enabled: true, lastCheckAt: null, lastCheckOk: null, lastCheckMessage: null })),
    testAndPersistHomeAssistantConnection: vi.fn(async () => ({ ok: true, message: "Connected", checkedAt: new Date().toISOString() })),
    getHomeAssistantOverview: vi.fn(async () => ({ settings: { userId: "user_owner", baseUrl: "http://ha.local:8123", tokenConfigured: true, enabled: true }, rooms: [], entities: page, scenes: page })),
    classifyHomeAssistantActionRisk: vi.fn(() => "low"),
    executeHomeAssistantService: vi.fn(async () => ({ ok: true })),
    getSettings: vi.fn(async () => ({})),
    hybridRecallMemories: vi.fn(async () => []),
    listApprovalsPage: vi.fn(async () => page),
    listAgentLogs: vi.fn(async () => []),
    listAgents: vi.fn(async () => []),
    listAutomationRunsPage: vi.fn(async () => page),
    listAutomationRuns: vi.fn(async () => []),
    listAutomationsPage: vi.fn(async () => page),
    listAutomations: vi.fn(async () => []),
    listClientsPage: vi.fn(async () => page),
    listClients: vi.fn(async () => []),
    listDealsPage: vi.fn(async () => page),
    listDeals: vi.fn(async () => []),
    listEngagementsPage: vi.fn(async () => page),
    listEngagementLedgerEntries: vi.fn(async () => []),
    listEngagementParticipants: vi.fn(async () => []),
    listEventsPage: vi.fn(async () => page),
    listEvents: vi.fn(async () => []),
    listInvoicesPage: vi.fn(async () => page),
    listInvoices: vi.fn(async () => []),
    listMemories: vi.fn(async () => []),
    listOverdueInvoices: vi.fn(async () => []),
    listPaymentRemindersPage: vi.fn(async () => page),
    listConversationsPage: vi.fn(async () => page),
    listConversationMessagesPage: vi.fn(async () => page),
    listTasksPage: vi.fn(async () => page),
    createTask: vi.fn(async () => ({ id: "task_1", title: "Task" })),
    updateTask: vi.fn(async () => ({ id: "task_1", title: "Task" })),
    archiveTask: vi.fn(async () => ({ id: "task_1", title: "Task", status: "archived" })),
    listTrustedActionsPage: vi.fn(async () => page),
    revokeTrustedAction: vi.fn(async () => ({ id: "trust_1", revoked: true })),
    upsertTrustedActionForProposal: vi.fn(async () => ({ id: "trust_1" })),
    createGeneralReminder: vi.fn(async () => ({ id: "rem_1" })),
    updateGeneralReminder: vi.fn(async () => ({ id: "rem_1" })),
    listUnifiedRemindersPage: vi.fn(async () => page),
    listNotificationsPage: vi.fn(async () => page),
    upsertPushSubscription: vi.fn(async () => {}),
    deletePushSubscription: vi.fn(async () => {}),
    listTransactionsPage: vi.fn(async () => page),
    createTransaction: vi.fn(async () => ({ id: "txn_1", type: "income", amount: "10", currency: "USD" })),
    updateTransaction: vi.fn(async () => ({ id: "txn_1", type: "expense", amount: "12", currency: "TZS" })),
    ignoreTransaction: vi.fn(async () => ({ id: "txn_1", status: "ignored" })),
    upsertDailyExpenseNote: vi.fn(async () => ({ id: "dnote_1", userId: "user_owner", noteDate: "2026-05-10", body: "saved note" })),
    createActionProposal: vi.fn(async () => ({ id: "proposal_1", status: "pending" })),
    getActionProposal: vi.fn(async () => ({ id: "proposal_1", status: "pending", actionType: "create_transaction", riskLevel: "low" })),
    listActionProposalsPage: vi.fn(async () => page),
    approveActionProposal: vi.fn(async () => ({ id: "proposal_1", status: "executed" })),
    declineActionProposal: vi.fn(async () => ({ id: "proposal_1", status: "declined" })),
    recentMessages: vi.fn(async () => []),
    resolveApproval: vi.fn(async () => ({ id: "approval_1", status: "approved" })),
    setSetting: vi.fn(async () => {}),
    updateClient: vi.fn(async () => null),
    updateDeal: vi.fn(async () => null),
    updateEngagement: vi.fn(async () => null),
    updateEngagementLedgerEntry: vi.fn(async () => null),
    deleteEngagementLedgerEntry: vi.fn(async () => true),
    updateInvoice: vi.fn(async () => null),
    updateAutomation: vi.fn(async () => null),
  };
});

import * as store from "./store.js";
import { createApp } from "./index.js";

describe("API contract envelopes", () => {
  let server: Server;
  let baseUrl = "";

  beforeAll(async () => {
    process.env.INTERNAL_API_KEY = "test-internal";
    const app = await createApp({ skipBootChecks: true });
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("returns standardized success envelope for paged list endpoints", async () => {
    vi.mocked(store.listClientsPage).mockResolvedValueOnce({
      data: [{ id: "c1", name: "Acme", status: "active" }] as any,
      meta: { page: 2, pageSize: 10, total: 31, totalPages: 4 },
    });
    const res = await fetch(`${baseUrl}/api/clients?page=2&pageSize=10&sortBy=name&order=asc`);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.data.length).toBe(1);
    expect(body.data.meta.page).toBe(2);
    expect(body.data.meta.totalPages).toBe(4);
    expect(body.data.meta.total).toBe(31);
  });

  it("returns standardized error envelope for invalid sortBy", async () => {
    const res = await fetch(`${baseUrl}/api/clients?sortBy=bad_field`);
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(String(body.error.message)).toContain("invalid sortBy");
  });

  it("returns standardized not-found envelope for patch endpoints", async () => {
    vi.mocked(store.updateClient).mockResolvedValueOnce(null as any);
    const res = await fetch(`${baseUrl}/api/clients/missing`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "inactive" }),
    });
    const body = await res.json();
    expect(res.status).toBe(404);
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("keeps envelope + pagination shape for page endpoint bundles", async () => {
    vi.mocked(store.listClientsPage).mockResolvedValueOnce({
      data: [{ id: "c1", name: "Acme", status: "active" }] as any,
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(store.listDealsPage).mockResolvedValueOnce({
      data: [{ id: "d1", title: "Deal", stage: "lead", amount: "50", currency: "USD", clientId: "c1" }] as any,
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(store.listInvoicesPage).mockResolvedValueOnce({
      data: [{ id: "i1", number: "INV-1", status: "issued", amountDue: "50", currency: "USD", dueDate: new Date().toISOString() }] as any,
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    vi.mocked(store.listEngagementsPage).mockResolvedValueOnce({
      data: [{ id: "e1", title: "Laptop sale", status: "active", type: "resale", currency: "TZS" }] as any,
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    const res = await fetch(`${baseUrl}/api/page/finance`);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.clients.meta.total).toBe(1);
    expect(body.data.deals.meta.total).toBe(1);
    expect(body.data.invoices.meta.total).toBe(1);
    expect(body.data.engagements.meta.total).toBe(1);
  });

  it("returns engagement list and detail envelopes", async () => {
    vi.mocked(store.listEngagementsPage).mockResolvedValueOnce({
      data: [{ id: "engagement_1", title: "Laptop sale", status: "active", type: "resale", currency: "TZS" }] as any,
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    const listRes = await fetch(`${baseUrl}/api/engagements?pageSize=10&sortBy=updatedAt`);
    const listBody = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listBody.ok).toBe(true);
    expect(listBody.data.data[0].title).toBe("Laptop sale");
    expect(listBody.data.meta.total).toBe(1);

    const detailRes = await fetch(`${baseUrl}/api/engagements/engagement_1`);
    const detailBody = await detailRes.json();
    expect(detailRes.status).toBe(200);
    expect(detailBody.ok).toBe(true);
    expect(detailBody.data.engagement.id).toBe("engagement_1");
  });

  it("returns finance simple + note envelopes and supports transaction patch/delete", async () => {
    const financeRes = await fetch(`${baseUrl}/api/page/finance-simple?range=today&page=1&pageSize=20`);
    const financeBody = await financeRes.json();
    expect(financeRes.status).toBe(200);
    expect(financeBody.ok).toBe(true);
    expect(financeBody.data.currency).toBeTruthy();
    expect(typeof financeBody.data.dailyNote).toBe("string");

    const noteRes = await fetch(`${baseUrl}/api/finance/daily-note?date=2026-05-10`);
    const noteBody = await noteRes.json();
    expect(noteRes.status).toBe(200);
    expect(noteBody.ok).toBe(true);
    expect(noteBody.data.noteDate).toBe("2026-05-10");

    const putRes = await fetch(`${baseUrl}/api/finance/daily-note`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noteDate: "2026-05-10", body: "new note" }),
    });
    const putBody = await putRes.json();
    expect(putRes.status).toBe(200);
    expect(putBody.ok).toBe(true);

    const patchRes = await fetch(`${baseUrl}/api/finance/transactions/txn_1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 12 }),
    });
    const patchBody = await patchRes.json();
    expect(patchRes.status).toBe(200);
    expect(patchBody.ok).toBe(true);

    const deleteRes = await fetch(`${baseUrl}/api/finance/transactions/txn_1`, {
      method: "DELETE",
    });
    const deleteBody = await deleteRes.json();
    expect(deleteRes.status).toBe(200);
    expect(deleteBody.ok).toBe(true);
  });

  it("returns chat proposal cards in the standardized chat response", async () => {
    const proposal = {
      id: "proposal_1",
      conversationId: "web:user_1",
      userId: "user_1",
      category: "finance",
      actionType: "create_transaction",
      resourceType: "transaction",
      resourceId: null,
      title: "Record income",
      summary: "Record USD 100 income.",
      payload: { type: "income", amount: 100, currency: "USD" },
      before: null,
      after: { amount: "100" },
      riskLevel: "low",
      status: "pending",
      createdAt: new Date().toISOString(),
      expiresAt: null,
      resolvedAt: null,
      resolvedBy: null,
      executionResult: null,
    };
    const interaction = await import("./interaction-agent.js");
    vi.mocked(interaction.handleUserMessage).mockResolvedValueOnce({ reply: "Review this first.", proposals: [proposal] } as any);
    const res = await fetch(`${baseUrl}/api/agent/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-api-key": "test-internal",
        "x-agent-user-id": "user_1",
      },
      body: JSON.stringify({
        conversationId: "web:user_1",
        content: "Add income: $100",
        category: "finance",
        intent: "add_income",
        source: "quick_action",
      }),
    });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.reply).toBe("Review this first.");
    expect(body.data.proposals[0].id).toBe("proposal_1");
  });

  it("returns proposal list and decision envelopes", async () => {
    vi.mocked(store.listActionProposalsPage).mockResolvedValueOnce({
      data: [{ id: "proposal_1", status: "pending", title: "Record income" }] as any,
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    const listRes = await fetch(`${baseUrl}/api/agent/proposals?status=pending`, {
      headers: { "x-internal-api-key": "test-internal", "x-agent-user-id": "user_1" },
    });
    const listBody = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listBody.ok).toBe(true);
    expect(listBody.data.meta.total).toBe(1);

    const approveRes = await fetch(`${baseUrl}/api/agent/proposals/proposal_1/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-api-key": "test-internal", "x-agent-user-id": "user_1" },
      body: JSON.stringify({ confirmationText: "APPROVE" }),
    });
    const approveBody = await approveRes.json();
    expect(approveRes.status).toBe(200);
    expect(approveBody.ok).toBe(true);
    expect(approveBody.data.status).toBe("executed");
  });

  it("routes high-risk home assistant actions to proposals and low-risk actions to direct execution", async () => {
    vi.mocked(store.classifyHomeAssistantActionRisk).mockReturnValueOnce("high");
    vi.mocked(store.createActionProposal).mockResolvedValueOnce({ id: "proposal_ha_1", status: "pending" } as any);
    const highRes = await fetch(`${baseUrl}/api/home-assistant/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: "lock", service: "unlock", entityId: "lock.front_door" }),
    });
    const highBody = await highRes.json();
    expect(highRes.status).toBe(202);
    expect(highBody.ok).toBe(true);
    expect(highBody.data.executed).toBe(false);
    expect(highBody.data.proposalId).toBe("proposal_ha_1");

    vi.mocked(store.classifyHomeAssistantActionRisk).mockReturnValueOnce("low");
    vi.mocked(store.executeHomeAssistantService).mockResolvedValueOnce({ success: true } as any);
    const lowRes = await fetch(`${baseUrl}/api/home-assistant/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: "light", service: "turn_on", entityId: "light.kitchen" }),
    });
    const lowBody = await lowRes.json();
    expect(lowRes.status).toBe(200);
    expect(lowBody.ok).toBe(true);
    expect(lowBody.data.executed).toBe(true);
  });
});
