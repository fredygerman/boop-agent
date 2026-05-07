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
  handleUserMessage: vi.fn(async () => "ok"),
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
    createInvoice: vi.fn(async () => ({ id: "inv_1", number: "INV-1", status: "draft", amountDue: "10", currency: "USD", dueDate: new Date().toISOString(), clientId: "client_1" })),
    countMemoriesByTier: vi.fn(async () => ({ short: 0, long: 0, permanent: 0 })),
    createAutomation: vi.fn(async () => ({ id: "auto_1", name: "Auto", enabled: true })),
    createPaymentSchedule: vi.fn(async () => ({ id: "ps_1" })),
    deleteAutomation: vi.fn(async () => {}),
    getMemoryGraph: vi.fn(async () => ({ nodes: [], links: [] })),
    getFinanceReport: vi.fn(async () => ({ overdueCount: 0, dueSoonCount: 0, reminderDeliveryRate: 0, reminderSent: 0, reminderFailed: 0, aging: { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_90_plus: 0 } })),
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
    listEventsPage: vi.fn(async () => page),
    listEvents: vi.fn(async () => []),
    listInvoicesPage: vi.fn(async () => page),
    listInvoices: vi.fn(async () => []),
    listMemories: vi.fn(async () => []),
    listOverdueInvoices: vi.fn(async () => []),
    listPaymentRemindersPage: vi.fn(async () => page),
    recentMessages: vi.fn(async () => []),
    resolveApproval: vi.fn(async () => ({ id: "approval_1", status: "approved" })),
    setSetting: vi.fn(async () => {}),
    updateClient: vi.fn(async () => null),
    updateDeal: vi.fn(async () => null),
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
    const res = await fetch(`${baseUrl}/api/page/finance`);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.clients.meta.total).toBe(1);
    expect(body.data.deals.meta.total).toBe(1);
    expect(body.data.invoices.meta.total).toBe(1);
  });
});
