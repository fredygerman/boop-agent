import "./env-setup.js";
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { addClient } from "./broadcast.js";
import { createSendblueRouter } from "./sendblue.js";
import { handleUserMessage } from "./interaction-agent.js";
import { loadIntegrations } from "./integrations/registry.js";
import { cancelAgent, retryAgent } from "./execution-agent.js";
import { createComposioRouter } from "./composio-routes.js";
import { preloadLocalModel } from "./embeddings.js";
import { runReadinessChecks, validateRuntimeEnvOrThrow } from "./readiness.js";
import { err, ok } from "./response.js";
import {
  createClient,
  createDeal,
  createInvoice,
  countMemoriesByTier,
  createAutomation,
  createPaymentSchedule,
  deleteAutomation,
  getMemoryGraph,
  getFinanceReport,
  getSettings,
  hybridRecallMemories,
  listApprovalsPage,
  listAgentLogs,
  listAgents,
  listAutomationRunsPage,
  listAutomationRuns,
  listAutomationsPage,
  listAutomations,
  listClientsPage,
  listClients,
  listDealsPage,
  listDeals,
  listEventsPage,
  listEvents,
  listInvoicesPage,
  listInvoices,
  listMemories,
  listOverdueInvoices,
  listPaymentRemindersPage,
  recentMessages,
  resolveApproval,
  setSetting,
  updateClient,
  updateDeal,
  updateInvoice,
  updateAutomation,
} from "./store.js";

async function main() {
  validateRuntimeEnvOrThrow();

  await loadIntegrations();
  preloadLocalModel();

  const app = express();
  app.use(cors());
  app.use("/composio/webhook", express.raw({ type: "application/json", limit: "2mb" }));
  app.use(express.json({ limit: "2mb" }));

  function parsePageQuery(req: express.Request) {
    return {
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 20),
      sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
      order: req.query.order === "asc" ? "asc" : "desc",
      search: req.query.search ? String(req.query.search) : undefined,
    } as const;
  }

  app.get("/health", (_req, res) => {
    res.json(ok({ service: "boop-agent" }));
  });

  app.get("/ready", async (_req, res) => {
    const ready = await runReadinessChecks();
    if (!ready.ok) {
      res.status(503).json(ready);
      return;
    }
    res.json(ready);
  });

  app.use("/sendblue", createSendblueRouter());
  app.use("/composio", createComposioRouter());

  app.post("/agents/:id/cancel", (req, res) => {
    const ok = cancelAgent(req.params.id);
    res.json(ok ? { ok: true } : err("AGENT_NOT_RUNNING", "agent not running"));
  });

  app.post("/agents/:id/retry", async (req, res) => {
    const result = await retryAgent(req.params.id);
    if (!result) {
      res.status(404).json(err("NOT_FOUND", "agent not found"));
      return;
    }
    res.json(ok(result));
  });

  app.get("/api/agents", async (req, res) => {
    const q = parsePageQuery(req);
    const agents = await listAgents(Math.max(200, q.pageSize * q.page));
    const mapped = agents.map((a) => ({ ...a, mcpServers: JSON.parse(a.mcpServers || "[]") }));
    const start = (q.page - 1) * q.pageSize;
    const total = mapped.length;
    res.json(ok({
      data: mapped.slice(start, start + q.pageSize),
      meta: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
      },
    }));
  });

  app.get("/api/agents/:id/logs", async (req, res) => {
    const logs = await listAgentLogs(req.params.id, 500);
    res.json(ok(logs.map((l) => ({ ...l, accounts: l.accounts ? JSON.parse(l.accounts) : [] }))));
  });

  app.get("/api/dashboard/summary", async (req, res) => {
    const conversationId = String(req.query.conversationId || "sms:default");
    const [messages, agents, memoryCounts] = await Promise.all([
      recentMessages(conversationId, 20),
      listAgents(100),
      countMemoriesByTier(),
    ]);
    res.json(ok({
      messageCount: messages.length,
      activeAgentCount: agents.filter((a) => a.status === "running" || a.status === "spawned").length,
      memoryCounts,
      latestMessages: messages,
      latestAgents: agents.slice(0, 20).map((a) => ({ ...a, mcpServers: JSON.parse(a.mcpServers || "[]") })),
    }));
  });

  app.get("/api/automations", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listAutomationsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "createdAt",
      order: q.order,
      search: q.search,
      enabled: req.query.enabled ? String(req.query.enabled) : undefined,
    });
    res.json(ok(page));
  });

  app.post("/api/automations", async (req, res) => {
    const created = await createAutomation({
      name: String(req.body?.name || "Untitled automation"),
      task: String(req.body?.task || ""),
      schedule: String(req.body?.schedule || "0 9 * * *"),
      integrations: Array.isArray(req.body?.integrations) ? req.body.integrations.map(String) : [],
      timezone: req.body?.timezone ? String(req.body.timezone) : "UTC",
      enabled: req.body?.enabled !== false,
      notifyConversationId: req.body?.notifyConversationId ? String(req.body.notifyConversationId) : undefined,
    });
    res.status(201).json(ok(created));
  });

  app.patch("/api/automations/:id", async (req, res) => {
    const updated = await updateAutomation(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json(err("NOT_FOUND", "automation not found"));
      return;
    }
    res.json(ok(updated));
  });

  app.delete("/api/automations/:id", async (req, res) => {
    await deleteAutomation(req.params.id);
    res.json(ok({ id: req.params.id, deleted: true }));
  });

  app.get("/api/automations/runs", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listAutomationRunsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "startedAt",
      order: q.order,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json(ok(page));
  });

  app.get("/api/events", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listEventsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "at",
      order: q.order,
      search: q.search,
      source: req.query.source ? String(req.query.source) : undefined,
    });
    res.json(ok(page));
  });

  app.get("/api/settings", async (_req, res) => {
    const map = await getSettings();
    res.json(ok({
      model: map["runtime.model"] ?? null,
      timezone: map["runtime.timezone"] ?? null,
      toggles: {
        automationsEnabled: map["toggle.automationsEnabled"] !== "false",
        memoryWriteEnabled: map["toggle.memoryWriteEnabled"] !== "false",
      },
      raw: map,
    }));
  });

  app.patch("/api/settings", async (req, res) => {
    const body = req.body ?? {};
    if (body.model !== undefined) await setSetting("runtime.model", String(body.model));
    if (body.timezone !== undefined) await setSetting("runtime.timezone", String(body.timezone));
    if (body.toggles?.automationsEnabled !== undefined) {
      await setSetting("toggle.automationsEnabled", String(Boolean(body.toggles.automationsEnabled)));
    }
    if (body.toggles?.memoryWriteEnabled !== undefined) {
      await setSetting("toggle.memoryWriteEnabled", String(Boolean(body.toggles.memoryWriteEnabled)));
    }
    res.json(ok({ saved: true }));
  });

  app.get("/api/memory", async (req, res) => {
    const query = req.query.q ? String(req.query.q) : "";
    if (query) {
      const rows = await hybridRecallMemories(query, 50);
      res.json(ok({ data: rows, meta: { page: 1, pageSize: rows.length || 1, total: rows.length, totalPages: 1 } }));
      return;
    }
    const rows = await listMemories(500);
    res.json(ok({ data: rows, meta: { page: 1, pageSize: rows.length || 1, total: rows.length, totalPages: 1 } }));
  });

  app.get("/api/memory/graph", async (_req, res) => {
    res.json(ok(await getMemoryGraph(500)));
  });

  app.get("/api/clients", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listClientsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "createdAt",
      order: q.order,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json(ok(page));
  });

  app.post("/api/clients", async (req, res) => {
    const row = await createClient({
      name: String(req.body?.name || "").trim(),
      email: req.body?.email ? String(req.body.email) : undefined,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      status: req.body?.status ? String(req.body.status) : "active",
      notes: req.body?.notes ? String(req.body.notes) : undefined,
    });
    res.status(201).json(ok(row));
  });

  app.patch("/api/clients/:id", async (req, res) => {
    const row = await updateClient(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "client not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/deals", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listDealsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "updatedAt",
      order: q.order,
      search: q.search,
      stage: req.query.stage ? String(req.query.stage) : undefined,
    });
    res.json(ok(page));
  });

  app.post("/api/deals", async (req, res) => {
    const row = await createDeal({
      clientId: String(req.body?.clientId || ""),
      title: String(req.body?.title || ""),
      stage: req.body?.stage ? String(req.body.stage) : undefined,
      owner: req.body?.owner ? String(req.body.owner) : undefined,
      amount: req.body?.amount !== undefined ? Number(req.body.amount) : undefined,
      currency: req.body?.currency ? String(req.body.currency) : undefined,
      notes: req.body?.notes ? String(req.body.notes) : undefined,
    });
    res.status(201).json(ok(row));
  });

  app.patch("/api/deals/:id", async (req, res) => {
    const row = await updateDeal(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "deal not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/invoices", async (req, res) => {
    const q = parsePageQuery(req);
    const page = await listInvoicesPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: q.sortBy ?? "dueDate",
      order: q.order,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json(ok(page));
  });

  app.post("/api/invoices", async (req, res) => {
    const row = await createInvoice({
      clientId: String(req.body?.clientId || ""),
      dealId: req.body?.dealId ? String(req.body.dealId) : undefined,
      number: String(req.body?.number || ""),
      amountDue: Number(req.body?.amountDue || 0),
      currency: req.body?.currency ? String(req.body.currency) : "USD",
      dueDate: String(req.body?.dueDate || new Date().toISOString()),
      status: req.body?.status ? String(req.body.status) : "draft",
      notes: req.body?.notes ? String(req.body.notes) : undefined,
    });
    res.status(201).json(ok(row));
  });

  app.patch("/api/invoices/:id", async (req, res) => {
    try {
      const row = await updateInvoice(req.params.id, req.body ?? {});
      if (!row) {
        res.status(404).json(err("NOT_FOUND", "invoice not found"));
        return;
      }
      res.json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", String(error)));
    }
  });

  app.post("/api/invoices/:id/schedule-reminders", async (req, res) => {
    const row = await createPaymentSchedule({
      invoiceId: req.params.id,
      cadence: String(req.body?.cadence || "0 9 * * *"),
      timezone: req.body?.timezone ? String(req.body.timezone) : "UTC",
      enabled: req.body?.enabled !== false,
      requireApproval: req.body?.requireApproval !== false,
    });
    res.status(201).json(ok(row));
  });

  app.get("/api/payments/reminders", async (_req, res) => {
    const page = Number(_req.query.page || 1);
    const pageSize = Number(_req.query.pageSize || 20);
    const status = _req.query.status ? String(_req.query.status) : undefined;
    const search = _req.query.search ? String(_req.query.search) : undefined;
    const approvalStatus = _req.query.approvalStatus ? String(_req.query.approvalStatus) : undefined;
    const consumed = _req.query.consumed ? String(_req.query.consumed) : undefined;
    const remindersSortBy = _req.query.remindersSortBy ? String(_req.query.remindersSortBy) : "createdAt";
    const remindersOrder = _req.query.remindersOrder === "asc" ? "asc" : "desc";
    const approvalsSortBy = _req.query.approvalsSortBy ? String(_req.query.approvalsSortBy) : "createdAt";
    const approvalsOrder = _req.query.approvalsOrder === "asc" ? "asc" : "desc";
    const [reminders, approvals] = await Promise.all([
      listPaymentRemindersPage({ page, pageSize, status, search, sortBy: remindersSortBy, order: remindersOrder }),
      listApprovalsPage({ page, pageSize, status: approvalStatus, consumed, search, sortBy: approvalsSortBy, order: approvalsOrder }),
    ]);
    res.json(ok({ reminders, approvals }));
  });

  app.get("/api/reports/finance", async (req, res) => {
    const report = await getFinanceReport({
      agingAsOf: req.query.agingAsOf ? String(req.query.agingAsOf) : undefined,
    });
    res.json(ok(report));
  });

  app.get("/api/page/finance", async (req, res) => {
    const [clients, deals, invoices] = await Promise.all([
      listClientsPage({
        page: Number(req.query.clientsPage || 1),
        pageSize: Number(req.query.clientsPageSize || 20),
        sortBy: req.query.clientsSortBy ? String(req.query.clientsSortBy) : "createdAt",
        order: req.query.clientsOrder === "asc" ? "asc" : "desc",
        search: req.query.clientsSearch ? String(req.query.clientsSearch) : undefined,
        status: req.query.clientsStatus ? String(req.query.clientsStatus) : undefined,
      }),
      listDealsPage({
        page: Number(req.query.dealsPage || 1),
        pageSize: Number(req.query.dealsPageSize || 20),
        sortBy: req.query.dealsSortBy ? String(req.query.dealsSortBy) : "updatedAt",
        order: req.query.dealsOrder === "asc" ? "asc" : "desc",
        search: req.query.dealsSearch ? String(req.query.dealsSearch) : undefined,
        stage: req.query.dealsStage ? String(req.query.dealsStage) : undefined,
      }),
      listInvoicesPage({
        page: Number(req.query.invoicesPage || 1),
        pageSize: Number(req.query.invoicesPageSize || 20),
        sortBy: req.query.invoicesSortBy ? String(req.query.invoicesSortBy) : "dueDate",
        order: req.query.invoicesOrder === "asc" ? "asc" : "desc",
        search: req.query.invoicesSearch ? String(req.query.invoicesSearch) : undefined,
        status: req.query.invoicesStatus ? String(req.query.invoicesStatus) : undefined,
      }),
    ]);
    res.json(ok({ clients, deals, invoices }));
  });

  app.get("/api/page/automations", async (req, res) => {
    const [automations, runs] = await Promise.all([
      listAutomationsPage({
        page: Number(req.query.automationsPage || 1),
        pageSize: Number(req.query.automationsPageSize || 20),
        sortBy: req.query.automationsSortBy ? String(req.query.automationsSortBy) : "createdAt",
        order: req.query.automationsOrder === "asc" ? "asc" : "desc",
        search: req.query.automationsSearch ? String(req.query.automationsSearch) : undefined,
        enabled: req.query.automationsEnabled ? String(req.query.automationsEnabled) : undefined,
      }),
      listAutomationRunsPage({
        page: Number(req.query.runsPage || 1),
        pageSize: Number(req.query.runsPageSize || 20),
        sortBy: req.query.runsSortBy ? String(req.query.runsSortBy) : "startedAt",
        order: req.query.runsOrder === "asc" ? "asc" : "desc",
        search: req.query.runsSearch ? String(req.query.runsSearch) : undefined,
        status: req.query.runsStatus ? String(req.query.runsStatus) : undefined,
      }),
    ]);
    res.json(ok({ automations, runs }));
  });

  app.get("/api/page/reminders", async (_req, res) => {
    const page = Number(_req.query.page || 1);
    const pageSize = Number(_req.query.pageSize || 20);
    const status = _req.query.status ? String(_req.query.status) : undefined;
    const search = _req.query.search ? String(_req.query.search) : undefined;
    const approvalStatus = _req.query.approvalStatus ? String(_req.query.approvalStatus) : undefined;
    const consumed = _req.query.consumed ? String(_req.query.consumed) : undefined;
    const remindersSortBy = _req.query.remindersSortBy ? String(_req.query.remindersSortBy) : "createdAt";
    const remindersOrder = _req.query.remindersOrder === "asc" ? "asc" : "desc";
    const approvalsSortBy = _req.query.approvalsSortBy ? String(_req.query.approvalsSortBy) : "createdAt";
    const approvalsOrder = _req.query.approvalsOrder === "asc" ? "asc" : "desc";
    const [invoices, reminders, approvals] = await Promise.all([
      listInvoicesPage({ page: 1, pageSize: 500, sortBy: "dueDate", order: "desc" }).then((x) => x.data),
      listPaymentRemindersPage({ page, pageSize, status, search, sortBy: remindersSortBy, order: remindersOrder }),
      listApprovalsPage({ page, pageSize, status: approvalStatus, consumed, search, sortBy: approvalsSortBy, order: approvalsOrder }),
    ]);
    res.json(ok({ invoices, reminders, approvals }));
  });

  app.get("/api/page/reports", async (req, res) => {
    const agingAsOf = req.query.agingAsOf ? String(req.query.agingAsOf) : undefined;
    const [report, overdueInvoices] = await Promise.all([
      getFinanceReport({ agingAsOf }),
      listOverdueInvoices(300, agingAsOf),
    ]);
    res.json(ok({ report, overdueInvoices }));
  });

  app.post("/api/approvals/:id/approve", async (req, res) => {
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: true,
      actor: req.body?.actor ? String(req.body.actor) : "dashboard-user",
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "approval not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/api/approvals/:id/reject", async (req, res) => {
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: false,
      actor: req.body?.actor ? String(req.body.actor) : "dashboard-user",
      reason: req.body?.reason ? String(req.body.reason) : "rejected",
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "approval not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/chat", async (req, res) => {
    const { conversationId, content } = req.body ?? {};
    if (!conversationId || !content) {
      res.status(400).json(err("VALIDATION_ERROR", "conversationId and content required"));
      return;
    }
    try {
      const reply = await handleUserMessage({ conversationId, content });
      res.json(ok({ reply }));
    } catch (error) {
      console.error(error);
      res.status(500).json(err("INTERNAL_ERROR", String(error)));
    }
  });

  const server = createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    addClient(ws);
    ws.send(JSON.stringify({ event: "hello", data: { ok: true }, at: Date.now() }));
  });

  const port = Number(process.env.PORT ?? 3456);
  server.listen(port, () => {
    console.log(`boop-agent server listening on :${port}`);
    console.log(`  health      GET  http://localhost:${port}/health`);
    console.log(`  chat        POST http://localhost:${port}/chat`);
    console.log(`  sendblue    POST http://localhost:${port}/sendblue/webhook`);
    console.log(`  websocket   WS   ws://localhost:${port}/ws`);
  });
}

main().catch((err) => {
  console.error("fatal", err);
  process.exit(1);
});
