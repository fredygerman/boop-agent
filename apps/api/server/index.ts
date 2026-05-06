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
  listAutomationRuns,
  listAutomations,
  listClients,
  listDeals,
  listEvents,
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

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "boop-agent" });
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
    res.json({ ok });
  });

  app.post("/agents/:id/retry", async (req, res) => {
    const result = await retryAgent(req.params.id);
    if (!result) {
      res.status(404).json({ error: "agent not found" });
      return;
    }
    res.json(result);
  });

  app.get("/api/agents", async (_req, res) => {
    const agents = await listAgents(200);
    res.json(agents.map((a) => ({ ...a, mcpServers: JSON.parse(a.mcpServers || "[]") })));
  });

  app.get("/api/agents/:id/logs", async (req, res) => {
    const logs = await listAgentLogs(req.params.id, 500);
    res.json(logs.map((l) => ({ ...l, accounts: l.accounts ? JSON.parse(l.accounts) : [] })));
  });

  app.get("/api/dashboard/summary", async (req, res) => {
    const conversationId = String(req.query.conversationId || "sms:default");
    const [messages, agents, memoryCounts] = await Promise.all([
      recentMessages(conversationId, 20),
      listAgents(100),
      countMemoriesByTier(),
    ]);
    res.json({
      messageCount: messages.length,
      activeAgentCount: agents.filter((a) => a.status === "running" || a.status === "spawned").length,
      memoryCounts,
      latestMessages: messages,
      latestAgents: agents.slice(0, 20).map((a) => ({ ...a, mcpServers: JSON.parse(a.mcpServers || "[]") })),
    });
  });

  app.get("/api/automations", async (_req, res) => {
    res.json(await listAutomations(300));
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
    res.status(201).json(created);
  });

  app.patch("/api/automations/:id", async (req, res) => {
    const updated = await updateAutomation(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: "automation not found" });
      return;
    }
    res.json(updated);
  });

  app.delete("/api/automations/:id", async (req, res) => {
    await deleteAutomation(req.params.id);
    res.json({ ok: true });
  });

  app.get("/api/automations/runs", async (_req, res) => {
    res.json(await listAutomationRuns(500));
  });

  app.get("/api/events", async (_req, res) => {
    res.json(await listEvents(500));
  });

  app.get("/api/settings", async (_req, res) => {
    const map = await getSettings();
    res.json({
      model: map["runtime.model"] ?? null,
      timezone: map["runtime.timezone"] ?? null,
      toggles: {
        automationsEnabled: map["toggle.automationsEnabled"] !== "false",
        memoryWriteEnabled: map["toggle.memoryWriteEnabled"] !== "false",
      },
      raw: map,
    });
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
    res.json({ ok: true });
  });

  app.get("/api/memory", async (req, res) => {
    const query = req.query.q ? String(req.query.q) : "";
    if (query) {
      res.json(await hybridRecallMemories(query, 50));
      return;
    }
    res.json(await listMemories(500));
  });

  app.get("/api/memory/graph", async (_req, res) => {
    res.json(await getMemoryGraph(500));
  });

  app.get("/api/clients", async (_req, res) => {
    res.json(await listClients(500));
  });

  app.post("/api/clients", async (req, res) => {
    const row = await createClient({
      name: String(req.body?.name || "").trim(),
      email: req.body?.email ? String(req.body.email) : undefined,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      status: req.body?.status ? String(req.body.status) : "active",
      notes: req.body?.notes ? String(req.body.notes) : undefined,
    });
    res.status(201).json(row);
  });

  app.patch("/api/clients/:id", async (req, res) => {
    const row = await updateClient(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json({ error: "client not found" });
      return;
    }
    res.json(row);
  });

  app.get("/api/deals", async (_req, res) => {
    res.json(await listDeals(500));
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
    res.status(201).json(row);
  });

  app.patch("/api/deals/:id", async (req, res) => {
    const row = await updateDeal(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json({ error: "deal not found" });
      return;
    }
    res.json(row);
  });

  app.get("/api/invoices", async (_req, res) => {
    res.json(await listInvoices(500));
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
    res.status(201).json(row);
  });

  app.patch("/api/invoices/:id", async (req, res) => {
    try {
      const row = await updateInvoice(req.params.id, req.body ?? {});
      if (!row) {
        res.status(404).json({ error: "invoice not found" });
        return;
      }
      res.json(row);
    } catch (err) {
      res.status(400).json({ error: String(err) });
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
    res.status(201).json(row);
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
    res.json({ ok: true, data: { reminders, approvals } });
  });

  app.get("/api/reports/finance", async (req, res) => {
    const report = await getFinanceReport({
      agingAsOf: req.query.agingAsOf ? String(req.query.agingAsOf) : undefined,
    });
    res.json({ ok: true, data: report });
  });

  app.get("/api/page/finance", async (_req, res) => {
    const [clients, deals, invoices] = await Promise.all([
      listClients(500),
      listDeals(500),
      listInvoices(500),
    ]);
    res.json({ ok: true, data: { clients, deals, invoices } });
  });

  app.get("/api/page/automations", async (_req, res) => {
    const [automations, runs] = await Promise.all([
      listAutomations(300),
      listAutomationRuns(500),
    ]);
    res.json({ ok: true, data: { automations, runs } });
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
      listInvoices(500),
      listPaymentRemindersPage({ page, pageSize, status, search, sortBy: remindersSortBy, order: remindersOrder }),
      listApprovalsPage({ page, pageSize, status: approvalStatus, consumed, search, sortBy: approvalsSortBy, order: approvalsOrder }),
    ]);
    res.json({ ok: true, data: { invoices, reminders, approvals } });
  });

  app.get("/api/page/reports", async (req, res) => {
    const agingAsOf = req.query.agingAsOf ? String(req.query.agingAsOf) : undefined;
    const [report, overdueInvoices] = await Promise.all([
      getFinanceReport({ agingAsOf }),
      listOverdueInvoices(300, agingAsOf),
    ]);
    res.json({ ok: true, data: { report, overdueInvoices } });
  });

  app.post("/api/approvals/:id/approve", async (req, res) => {
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: true,
      actor: req.body?.actor ? String(req.body.actor) : "dashboard-user",
    });
    if (!row) {
      res.status(404).json({ error: "approval not found" });
      return;
    }
    res.json(row);
  });

  app.post("/api/approvals/:id/reject", async (req, res) => {
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: false,
      actor: req.body?.actor ? String(req.body.actor) : "dashboard-user",
      reason: req.body?.reason ? String(req.body.reason) : "rejected",
    });
    if (!row) {
      res.status(404).json({ error: "approval not found" });
      return;
    }
    res.json(row);
  });

  app.post("/chat", async (req, res) => {
    const { conversationId, content } = req.body ?? {};
    if (!conversationId || !content) {
      res.status(400).json({ error: "conversationId and content required" });
      return;
    }
    try {
      const reply = await handleUserMessage({ conversationId, content });
      res.json({ reply });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: String(err) });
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
