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
import { approveDraftProposal, rejectDraftProposal } from "./draft-tools.js";
import { preloadLocalModel } from "./embeddings.js";
import { runReadinessChecks, validateRuntimeEnvOrThrow } from "./readiness.js";
import { ValidationError, assertAllowedSortBy, parseListQuery, parseScopedListQuery } from "./list-query.js";
import { err, ok } from "./response.js";
import { emitLog, newTraceId } from "./observability.js";
import {
  createClient,
  createDeal,
  createEngagement,
  addEngagementLedgerEntry,
  addEngagementParticipant,
  createInvoice,
  countMemoriesByTier,
  createAutomation,
  createPaymentSchedule,
  deleteAutomation,
  getMemoryGraph,
  getFinanceReport,
  getAgentFinanceSummary,
  getDashboardCommandCenter,
  getEngagement,
  getEngagementDetail,
  getEngagementSummary,
  getSimpleFinanceOverview,
  getDailyExpenseNote,
  listTasksPage,
  createTask,
  updateTask,
  archiveTask,
  listTrustedActionsPage,
  revokeTrustedAction,
  getHomeAssistantSettings,
  upsertHomeAssistantSettings,
  testAndPersistHomeAssistantConnection,
  getHomeAssistantOverview,
  classifyHomeAssistantActionRisk,
  executeHomeAssistantService,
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
  listEngagementsPage,
  listEngagementLedgerEntries,
  listEngagementParticipants,
  listEventsPage,
  listEvents,
  listInvoicesPage,
  listInvoices,
  listMemories,
  listOverdueInvoices,
  listPaymentRemindersPage,
  listTransactionsPage,
  createTransaction,
  updateTransaction,
  ignoreTransaction,
  listConversationsPage,
  listConversationMessagesPage,
  listConversationTimelinePage,
  createGeneralReminder,
  listActionProposalsPage,
  createActionProposal,
  getActionProposal,
  approveActionProposal,
  declineActionProposal,
  retryActionProposal,
  editDraftProposal,
  pruneConversationEventsOlderThan,
  upsertTrustedActionForProposal,
  updateGeneralReminder,
  upsertDailyExpenseNote,
  listUnifiedRemindersPage,
  listNotificationsPage,
  upsertPushSubscription,
  deletePushSubscription,
  recentMessages,
  resolveApproval,
  setSetting,
  updateClient,
  updateDeal,
  updateEngagement,
  updateEngagementLedgerEntry,
  deleteEngagementLedgerEntry,
  updateInvoice,
  updateAutomation,
} from "./store.js";

export async function createApp(options?: { skipBootChecks?: boolean }) {
  if (!options?.skipBootChecks) {
    validateRuntimeEnvOrThrow();
    await loadIntegrations();
    preloadLocalModel();
  }

  const app = express();
  app.use(cors());
  app.use("/composio/webhook", express.raw({ type: "application/json", limit: "2mb" }));
  app.use(express.json({ limit: "2mb" }));

  function requireInternal(req: express.Request, res: express.Response): { userId: string; actor: string } | null {
    const expected = process.env.INTERNAL_API_KEY ?? "";
    const provided = String(req.header("x-internal-api-key") ?? "");
    if (!expected || provided !== expected) {
      res.status(401).json(err("UNAUTHORIZED", "internal api key missing or invalid"));
      return null;
    }
    const userId = String(req.header("x-agent-user-id") ?? "user_owner");
    const actor = String(req.header("x-agent-actor") ?? "agent-user");
    return { userId, actor };
  }

  app.get("/health", (_req, res) => {
    res.json(ok({ service: "boop-agent" }));
  });

  app.get("/ready", async (_req, res) => {
    const traceId = newTraceId("ready");
    const ready = await runReadinessChecks();
    await emitLog({
      traceId,
      component: "api.readiness",
      severity: ready.ok ? "info" : "warn",
      message: "readiness check",
      data: ready as unknown as Record<string, unknown>,
    });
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
    const q = parseListQuery(req);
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

  app.get("/api/dashboard/command-center", async (_req, res) => {
    const summary = await getDashboardCommandCenter({ userId: "user_owner" });
    res.json(ok(summary));
  });

  app.get("/api/automations", async (req, res) => {
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["createdAt", "updatedAt", "name", "nextRunAt", "enabled"], "createdAt");
    const page = await listAutomationsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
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
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["startedAt", "completedAt", "status", "automationId"], "startedAt");
    const page = await listAutomationRunsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
      order: q.order,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
    });
    res.json(ok(page));
  });

  app.get("/api/events", async (req, res) => {
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["at", "source"], "at");
    const page = await listEventsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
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

  app.get("/api/home-assistant/settings", async (_req, res) => {
    const settings = await getHomeAssistantSettings("user_owner");
    res.json(ok(settings ?? {
      userId: "user_owner",
      baseUrl: "",
      tokenConfigured: false,
      enabled: false,
      lastCheckAt: null,
      lastCheckOk: null,
      lastCheckMessage: null,
    }));
  });

  app.put("/api/home-assistant/settings", async (req, res) => {
    const baseUrl = String(req.body?.baseUrl ?? "").trim();
    if (!baseUrl) {
      res.status(400).json(err("VALIDATION_ERROR", "baseUrl is required"));
      return;
    }
    const token = req.body?.accessToken !== undefined ? String(req.body.accessToken) : undefined;
    const row = await upsertHomeAssistantSettings({
      userId: "user_owner",
      baseUrl,
      accessToken: token,
      enabled: req.body?.enabled === undefined ? undefined : Boolean(req.body.enabled),
    });
    res.json(ok(row));
  });

  app.post("/api/home-assistant/test-connection", async (_req, res) => {
    try {
      const result = await testAndPersistHomeAssistantConnection("user_owner");
      if (!result.ok) {
        res.status(400).json(err("INTEGRATION_ERROR", result.message));
        return;
      }
      res.json(ok(result));
    } catch (error) {
      res.status(400).json(err("INTEGRATION_ERROR", error instanceof Error ? error.message : "connection test failed"));
    }
  });

  app.get("/api/home-assistant/overview", async (req, res) => {
    const q = parseListQuery(req);
    const scenesQ = parseScopedListQuery(req, "scenes");
    try {
      const data = await getHomeAssistantOverview({
        userId: "user_owner",
        search: q.search,
        room: req.query.room ? String(req.query.room) : undefined,
        domain: req.query.domain ? String(req.query.domain) : undefined,
        state: req.query.state ? String(req.query.state) : undefined,
        page: q.page,
        pageSize: q.pageSize,
        scenesPage: scenesQ.page,
        scenesPageSize: scenesQ.pageSize,
      });
      res.json(ok(data));
    } catch (error) {
      res.status(400).json(err("INTEGRATION_ERROR", error instanceof Error ? error.message : "home assistant overview failed"));
    }
  });

  app.post("/api/home-assistant/actions", async (req, res) => {
    const domain = String(req.body?.domain ?? "").trim().toLowerCase();
    const service = String(req.body?.service ?? "").trim().toLowerCase();
    const entityId = req.body?.entityId ? String(req.body.entityId) : undefined;
    if (!domain || !service) {
      res.status(400).json(err("VALIDATION_ERROR", "domain and service are required"));
      return;
    }
    const risk = classifyHomeAssistantActionRisk({ domain, service, entityId });
    if (risk === "high" || risk === "critical") {
      const proposal = await createActionProposal({
        conversationId: req.body?.conversationId ? String(req.body.conversationId) : "web:user_owner",
        userId: "user_owner",
        category: "home_assistant",
        actionType: "home_assistant_service",
        resourceType: "home_assistant_entity",
        resourceId: entityId ?? null,
        title: `Home Assistant: ${service.replaceAll("_", " ")} ${entityId ?? domain}`,
        summary: `Review before running ${domain}.${service}${entityId ? ` on ${entityId}` : ""}.`,
        payload: {
          domain,
          service,
          entityId,
          data: req.body?.data && typeof req.body.data === "object" ? req.body.data : {},
        },
        after: { domain, service, entityId },
        riskLevel: risk,
      });
      res.status(202).json(ok({ executed: false, risk, proposalId: proposal.id, result: proposal }));
      return;
    }
    try {
      const result = await executeHomeAssistantService({
        userId: "user_owner",
        domain,
        service,
        entityId,
        data: req.body?.data && typeof req.body.data === "object" ? req.body.data as Record<string, unknown> : undefined,
      });
      res.json(ok({ executed: true, risk, result }));
    } catch (error) {
      res.status(400).json(err("INTEGRATION_ERROR", error instanceof Error ? error.message : "home assistant action failed"));
    }
  });

  app.post("/api/home-assistant/scenes/:id/activate", async (req, res) => {
    const domain = "scene";
    const service = "turn_on";
    const entityId = req.params.id;
    const risk = classifyHomeAssistantActionRisk({ domain, service, entityId });
    if (risk === "high" || risk === "critical") {
      const proposal = await createActionProposal({
        conversationId: req.body?.conversationId ? String(req.body.conversationId) : "web:user_owner",
        userId: "user_owner",
        category: "home_assistant",
        actionType: "home_assistant_service",
        resourceType: "home_assistant_entity",
        resourceId: entityId,
        title: `Home Assistant: activate scene ${entityId}`,
        summary: `Review before activating ${entityId}.`,
        payload: { domain, service, entityId, data: {} },
        after: { domain, service, entityId },
        riskLevel: risk,
      });
      res.status(202).json(ok({ executed: false, risk, proposalId: proposal.id, result: proposal }));
      return;
    }
    try {
      const result = await executeHomeAssistantService({ userId: "user_owner", domain, service, entityId });
      res.json(ok({ executed: true, risk, result }));
    } catch (error) {
      res.status(400).json(err("INTEGRATION_ERROR", error instanceof Error ? error.message : "home assistant scene activation failed"));
    }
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
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["createdAt", "updatedAt", "name", "status"], "createdAt");
    const page = await listClientsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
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
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["updatedAt", "createdAt", "title", "stage", "amount"], "updatedAt");
    const page = await listDealsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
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

  app.get("/api/engagements", async (req, res) => {
    const q = parseListQuery(req);
    const page = await listEngagementsPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy: assertAllowedSortBy(q.sortBy, ["updatedAt", "createdAt", "title", "status", "type"], "updatedAt"),
      order: q.order,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
    });
    res.json(ok(page));
  });

  app.post("/api/engagements", async (req, res) => {
    try {
      const row = await createEngagement({
        userId: req.body?.userId ? String(req.body.userId) : undefined,
        clientId: req.body?.clientId ? String(req.body.clientId) : undefined,
        dealId: req.body?.dealId ? String(req.body.dealId) : undefined,
        title: String(req.body?.title || ""),
        type: req.body?.type ? String(req.body.type) : "other",
        status: req.body?.status ? String(req.body.status) : "active",
        currency: String(req.body?.currency || ""),
        description: req.body?.description ? String(req.body.description) : undefined,
        notes: req.body?.notes ? String(req.body.notes) : undefined,
      });
      res.status(201).json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "engagement create failed"));
    }
  });

  app.get("/api/engagements/:id", async (req, res) => {
    const detail = await getEngagementDetail(req.params.id);
    if (!detail) {
      res.status(404).json(err("NOT_FOUND", "engagement not found"));
      return;
    }
    res.json(ok(detail));
  });

  app.patch("/api/engagements/:id", async (req, res) => {
    const row = await updateEngagement(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "engagement not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/engagements/:id/summary", async (req, res) => {
    try {
      res.json(ok(await getEngagementSummary(req.params.id)));
    } catch (error) {
      res.status(404).json(err("NOT_FOUND", error instanceof Error ? error.message : "engagement not found"));
    }
  });

  app.get("/api/engagements/:id/ledger", async (req, res) => {
    res.json(ok(await listEngagementLedgerEntries(req.params.id)));
  });

  app.post("/api/engagements/:id/ledger", async (req, res) => {
    try {
      const row = await addEngagementLedgerEntry({
        engagementId: req.params.id,
        participantId: req.body?.participantId ? String(req.body.participantId) : undefined,
        entryType: String(req.body?.entryType || ""),
        label: String(req.body?.label || ""),
        amount: Number(req.body?.amount),
        currency: String(req.body?.currency || ""),
        occurredAt: req.body?.occurredAt ? String(req.body.occurredAt) : undefined,
        notes: req.body?.notes ? String(req.body.notes) : undefined,
      });
      res.status(201).json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "ledger entry create failed"));
    }
  });

  app.patch("/api/engagements/:id/ledger/:entryId", async (req, res) => {
    try {
      const row = await updateEngagementLedgerEntry(req.params.entryId, req.body ?? {});
      if (!row) {
        res.status(404).json(err("NOT_FOUND", "ledger entry not found"));
        return;
      }
      res.json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "ledger entry update failed"));
    }
  });

  app.delete("/api/engagements/:id/ledger/:entryId", async (req, res) => {
    const deleted = await deleteEngagementLedgerEntry(req.params.entryId);
    if (!deleted) {
      res.status(404).json(err("NOT_FOUND", "ledger entry not found"));
      return;
    }
    res.json(ok({ deleted: true }));
  });

  app.get("/api/engagements/:id/participants", async (req, res) => {
    res.json(ok(await listEngagementParticipants(req.params.id)));
  });

  app.post("/api/engagements/:id/participants", async (req, res) => {
    try {
      const row = await addEngagementParticipant({
        engagementId: req.params.id,
        name: String(req.body?.name || ""),
        role: req.body?.role ? String(req.body.role) : "other",
        contact: req.body?.contact ? String(req.body.contact) : undefined,
        notes: req.body?.notes ? String(req.body.notes) : undefined,
      });
      res.status(201).json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "participant create failed"));
    }
  });

  app.get("/api/invoices", async (req, res) => {
    const q = parseListQuery(req);
    const sortBy = assertAllowedSortBy(q.sortBy, ["dueDate", "updatedAt", "number", "status", "amountDue"], "dueDate");
    const page = await listInvoicesPage({
      page: q.page,
      pageSize: q.pageSize,
      sortBy,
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
    const clientsQ = parseScopedListQuery(req, "clients");
    const dealsQ = parseScopedListQuery(req, "deals");
    const invoicesQ = parseScopedListQuery(req, "invoices");
    const engagementsQ = parseScopedListQuery(req, "engagements");
    const [clients, deals, invoices, engagements] = await Promise.all([
      listClientsPage({
        page: clientsQ.page,
        pageSize: clientsQ.pageSize,
        sortBy: assertAllowedSortBy(clientsQ.sortBy, ["createdAt", "updatedAt", "name", "status"], "createdAt"),
        order: clientsQ.order,
        search: clientsQ.search,
        status: req.query.clientsStatus ? String(req.query.clientsStatus) : undefined,
      }),
      listDealsPage({
        page: dealsQ.page,
        pageSize: dealsQ.pageSize,
        sortBy: assertAllowedSortBy(dealsQ.sortBy, ["updatedAt", "createdAt", "title", "stage", "amount"], "updatedAt"),
        order: dealsQ.order,
        search: dealsQ.search,
        stage: req.query.dealsStage ? String(req.query.dealsStage) : undefined,
      }),
      listInvoicesPage({
        page: invoicesQ.page,
        pageSize: invoicesQ.pageSize,
        sortBy: assertAllowedSortBy(invoicesQ.sortBy, ["dueDate", "updatedAt", "number", "status", "amountDue"], "dueDate"),
        order: invoicesQ.order,
        search: invoicesQ.search,
        status: req.query.invoicesStatus ? String(req.query.invoicesStatus) : undefined,
      }),
      listEngagementsPage({
        page: engagementsQ.page,
        pageSize: engagementsQ.pageSize,
        sortBy: assertAllowedSortBy(engagementsQ.sortBy, ["updatedAt", "createdAt", "title", "status", "type"], "updatedAt"),
        order: engagementsQ.order,
        search: engagementsQ.search,
        status: req.query.engagementsStatus ? String(req.query.engagementsStatus) : undefined,
        type: req.query.engagementsType ? String(req.query.engagementsType) : undefined,
      }),
    ]);
    res.json(ok({ clients, deals, invoices, engagements }));
  });

  app.get("/api/page/finance-simple", async (_req, res) => {
    const range = _req.query.range ? String(_req.query.range) : undefined;
    const date = _req.query.date ? String(_req.query.date) : undefined;
    const from = _req.query.from ? String(_req.query.from) : undefined;
    const to = _req.query.to ? String(_req.query.to) : undefined;
    const category = _req.query.category ? String(_req.query.category) : undefined;
    const paymentMethod = _req.query.paymentMethod ? String(_req.query.paymentMethod) : undefined;
    const search = _req.query.search ? String(_req.query.search) : undefined;
    const sortBy = _req.query.sortBy ? String(_req.query.sortBy) : undefined;
    const order = _req.query.order === "asc" ? "asc" : "desc";
    const page = Number(_req.query.page || 1);
    const pageSize = Number(_req.query.pageSize || 20);
    const summary = await getSimpleFinanceOverview({
      userId: "user_owner",
      range: range as any,
      date,
      from,
      to,
      category,
      paymentMethod,
      search,
      sortBy,
      order,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 20,
    });
    const noteDate = summary.filters?.date ?? date ?? new Date().toISOString().slice(0, 10);
    const dailyNote = await getDailyExpenseNote({ userId: "user_owner", noteDate });
    res.json(ok({ ...summary, dailyNote: dailyNote?.body ?? "", noteDate }));
  });

  app.get("/api/finance/daily-note", async (req, res) => {
    const noteDate = req.query.date ? String(req.query.date) : new Date().toISOString().slice(0, 10);
    const row = await getDailyExpenseNote({ userId: "user_owner", noteDate });
    res.json(ok({ noteDate, body: row?.body ?? "" }));
  });

  app.put("/api/finance/daily-note", async (req, res) => {
    const noteDate = req.body?.noteDate ? String(req.body.noteDate) : new Date().toISOString().slice(0, 10);
    const body = req.body?.body ? String(req.body.body) : "";
    const row = await upsertDailyExpenseNote({ userId: "user_owner", noteDate, body });
    res.json(ok({ noteDate, body: row?.body ?? "" }));
  });

  app.patch("/api/finance/transactions/:id", async (req, res) => {
    const amount = req.body?.amount !== undefined ? Number(req.body.amount) : undefined;
    if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) {
      res.status(400).json(err("VALIDATION_ERROR", "amount must be greater than 0"));
      return;
    }
    const row = await updateTransaction({
      id: req.params.id,
      amount,
      currency: req.body?.currency ? String(req.body.currency).toUpperCase() : undefined,
      category: req.body?.category !== undefined ? String(req.body.category) : undefined,
      counterparty: req.body?.counterparty !== undefined ? String(req.body.counterparty) : undefined,
      description: req.body?.description !== undefined ? String(req.body.description) : undefined,
      paymentMethod: req.body?.paymentMethod !== undefined ? String(req.body.paymentMethod) : undefined,
      occurredAt: req.body?.occurredAt ? String(req.body.occurredAt) : undefined,
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "transaction not found"));
      return;
    }
    res.json(ok(row));
  });

  app.delete("/api/finance/transactions/:id", async (req, res) => {
    const row = await ignoreTransaction(req.params.id);
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "transaction not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/api/finance/transactions", async (req, res) => {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json(err("VALIDATION_ERROR", "amount must be greater than 0"));
      return;
    }
    const occurredAt = req.body?.occurredAt ? new Date(String(req.body.occurredAt)) : new Date();
    if (Number.isNaN(occurredAt.getTime())) {
      res.status(400).json(err("VALIDATION_ERROR", "occurredAt must be a valid date"));
      return;
    }
    const row = await createTransaction({
      userId: "user_owner",
      type: "expense",
      amount,
      currency: req.body?.currency ? String(req.body.currency).toUpperCase() : "TZS",
      category: req.body?.category ? String(req.body.category) : "Other",
      counterparty: req.body?.counterparty ? String(req.body.counterparty) : undefined,
      description: req.body?.description ? String(req.body.description) : undefined,
      paymentMethod: req.body?.paymentMethod ? String(req.body.paymentMethod) : undefined,
      source: "manual",
      status: "posted",
      occurredAt: occurredAt.toISOString(),
    });
    res.status(201).json(ok(row));
  });

  app.get("/api/tasks", async (req, res) => {
    const q = parseListQuery(req);
    const page = await listTasksPage({
      userId: "user_owner",
      page: q.page,
      pageSize: q.pageSize,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
      priority: req.query.priority ? String(req.query.priority) : undefined,
      dueBucket: req.query.dueBucket ? String(req.query.dueBucket) : undefined,
      sortBy: assertAllowedSortBy(q.sortBy, ["createdAt", "updatedAt", "dueDate", "priority", "title", "status"], "updatedAt"),
      order: q.order,
    });
    res.json(ok(page));
  });

  app.post("/api/tasks", async (req, res) => {
    const title = String(req.body?.title ?? "").trim();
    if (!title) {
      res.status(400).json(err("VALIDATION_ERROR", "title is required"));
      return;
    }
    const row = await createTask({
      userId: "user_owner",
      title,
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      status: req.body?.status ? String(req.body.status) as any : undefined,
      priority: req.body?.priority ? String(req.body.priority) as any : undefined,
      dueDate: req.body?.dueDate ? String(req.body.dueDate) : undefined,
    });
    res.status(201).json(ok(row));
  });

  app.patch("/api/tasks/:id", async (req, res) => {
    const row = await updateTask({
      id: req.params.id,
      userId: "user_owner",
      title: req.body?.title !== undefined ? String(req.body.title) : undefined,
      notes: req.body?.notes !== undefined ? (req.body.notes === null ? null : String(req.body.notes)) : undefined,
      status: req.body?.status ? String(req.body.status) as any : undefined,
      priority: req.body?.priority ? String(req.body.priority) as any : undefined,
      dueDate: req.body?.dueDate !== undefined ? (req.body.dueDate ? String(req.body.dueDate) : null) : undefined,
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "task not found"));
      return;
    }
    res.json(ok(row));
  });

  app.delete("/api/tasks/:id", async (req, res) => {
    const row = await archiveTask({ id: req.params.id, userId: "user_owner" });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "task not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/trusted-actions", async (req, res) => {
    const q = parseListQuery(req);
    const page = await listTrustedActionsPage({
      userId: "user_owner",
      page: q.page,
      pageSize: q.pageSize,
      search: q.search,
      actionType: req.query.actionType ? String(req.query.actionType) : undefined,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.delete("/api/trusted-actions/:id", async (req, res) => {
    const row = await revokeTrustedAction({ id: req.params.id, userId: "user_owner" });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "trusted action not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/page/tasks", async (req, res) => {
    const q = parseListQuery(req);
    const tasksPage = await listTasksPage({
      userId: "user_owner",
      page: q.page,
      pageSize: q.pageSize,
      search: q.search,
      status: req.query.status ? String(req.query.status) : undefined,
      priority: req.query.priority ? String(req.query.priority) : undefined,
      dueBucket: req.query.dueBucket ? String(req.query.dueBucket) : undefined,
      sortBy: assertAllowedSortBy(q.sortBy, ["createdAt", "updatedAt", "dueDate", "priority", "title", "status"], "updatedAt"),
      order: q.order,
    });
    const trusted = await listTrustedActionsPage({
      userId: "user_owner",
      page: Number(req.query.trustedPage || 1),
      pageSize: Number(req.query.trustedPageSize || 20),
      search: req.query.trustedSearch ? String(req.query.trustedSearch) : undefined,
      order: req.query.trustedOrder === "asc" ? "asc" : "desc",
    });
    res.json(ok({ tasks: tasksPage, trustedActions: trusted }));
  });

  app.get("/api/page/automations", async (req, res) => {
    const autosQ = parseScopedListQuery(req, "automations");
    const runsQ = parseScopedListQuery(req, "runs");
    const [automations, runs] = await Promise.all([
      listAutomationsPage({
        page: autosQ.page,
        pageSize: autosQ.pageSize,
        sortBy: assertAllowedSortBy(autosQ.sortBy, ["createdAt", "updatedAt", "name", "nextRunAt", "enabled"], "createdAt"),
        order: autosQ.order,
        search: autosQ.search,
        enabled: req.query.automationsEnabled ? String(req.query.automationsEnabled) : undefined,
      }),
      listAutomationRunsPage({
        page: runsQ.page,
        pageSize: runsQ.pageSize,
        sortBy: assertAllowedSortBy(runsQ.sortBy, ["startedAt", "completedAt", "status", "automationId"], "startedAt"),
        order: runsQ.order,
        search: runsQ.search,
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

  app.get("/api/agent/conversations", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listConversationsPage({
      page: q.page,
      pageSize: q.pageSize,
      search: q.search,
      sortBy: q.sortBy,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.get("/api/agent/conversations/:id/messages", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listConversationMessagesPage(req.params.id, {
      page: q.page,
      pageSize: q.pageSize,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.get("/api/agent/conversations/:id/timeline", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listConversationTimelinePage(req.params.id, {
      page: q.page,
      pageSize: q.pageSize,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.post("/api/agent/chat", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const { conversationId, content, category, intent, source } = req.body ?? {};
    if (!conversationId || !content) {
      res.status(400).json(err("VALIDATION_ERROR", "conversationId and content required"));
      return;
    }
    const chat = await handleUserMessage({
      conversationId,
      content,
      quickAction: {
        category: category ? String(category) : undefined,
        intent: intent ? String(intent) : undefined,
        source: source === "quick_action" ? "quick_action" : "chat",
        userId: identity.userId,
      },
    });
    res.json(ok(typeof chat === "string" ? { reply: chat } : chat));
  });

  app.get("/api/agent/proposals", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listActionProposalsPage({
      userId: identity.userId,
      page: q.page,
      pageSize: q.pageSize,
      status: req.query.status ? String(req.query.status) : undefined,
      category: req.query.category ? String(req.query.category) : undefined,
      search: q.search,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.post("/api/agent/proposals/:id/approve", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    try {
      const proposal = await getActionProposal(req.params.id);
      if (!proposal) {
        res.status(404).json(err("NOT_FOUND", "proposal not found"));
        return;
      }
      if (proposal.actionType === "execute_draft") {
        const row = await approveDraftProposal({
          proposal,
          actor: identity.actor,
          confirmationText: req.body?.confirmationText ? String(req.body.confirmationText) : undefined,
          integrations: Array.isArray(proposal.payload.integrations)
            ? proposal.payload.integrations.filter((item): item is string => typeof item === "string")
            : [],
        });
        res.json(ok(row ?? proposal));
        return;
      }
      const row = await approveActionProposal({
        proposalId: req.params.id,
        actor: identity.actor,
        confirmationText: req.body?.confirmationText ? String(req.body.confirmationText) : undefined,
        alwaysAllow: req.body?.alwaysAllow === true,
      });
      if (!row) {
        res.status(404).json(err("NOT_FOUND", "proposal not found"));
        return;
      }
      res.json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "proposal approval failed"));
    }
  });

  app.post("/api/agent/proposals/:id/trust", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const proposal = await getActionProposal(req.params.id);
    if (!proposal || !proposal.userId) {
      res.status(404).json(err("NOT_FOUND", "proposal not found"));
      return;
    }
    const row = await upsertTrustedActionForProposal({ proposal, userId: proposal.userId });
    res.status(201).json(ok(row));
  });

  app.post("/api/agent/proposals/:id/decline", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await declineActionProposal({
      proposalId: req.params.id,
      actor: identity.actor,
      reason: req.body?.reason ? String(req.body.reason) : undefined,
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "proposal not found"));
      return;
    }
    await rejectDraftProposal(row);
    res.json(ok(row));
  });

  app.post("/api/agent/proposals/:id/retry", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await retryActionProposal({
      proposalId: req.params.id,
      actor: identity.actor,
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "proposal not found"));
      return;
    }
    res.json(ok(row));
  });

  app.patch("/api/agent/proposals/:id/edit", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    try {
      const row = await editDraftProposal({
        proposalId: req.params.id,
        actor: identity.actor,
        title: req.body?.title ? String(req.body.title) : undefined,
        summary: req.body?.summary ? String(req.body.summary) : undefined,
        payload: req.body?.payload && typeof req.body.payload === "object"
          ? req.body.payload as Record<string, unknown>
          : undefined,
      });
      if (!row) {
        res.status(404).json(err("NOT_FOUND", "proposal not found"));
        return;
      }
      res.json(ok(row));
    } catch (error) {
      res.status(400).json(err("VALIDATION_ERROR", error instanceof Error ? error.message : "proposal edit failed"));
    }
  });

  app.post("/api/agent/maintenance/timeline-retention", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const days = req.body?.days ? Number(req.body.days) : Number(process.env.TIMELINE_RETENTION_DAYS ?? 90);
    const maxRows = req.body?.maxRows ? Number(req.body.maxRows) : Number(process.env.TIMELINE_RETENTION_BATCH_SIZE ?? 5000);
    const result = await pruneConversationEventsOlderThan(days, maxRows);
    res.json(ok(result));
  });

  app.get("/api/agent/finance/summary", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const summary = await getAgentFinanceSummary();
    res.json(ok(summary));
  });

  app.get("/api/agent/transactions", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const page = await listTransactionsPage({
      userId: identity.userId,
      page: q.page,
      pageSize: q.pageSize,
      limit: Number.isFinite(limit) && limit && limit > 0 ? Math.min(limit, 100) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      search: q.search,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.get("/api/agent/engagements/recent", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const page = await listEngagementsPage({
      userId: identity.userId,
      page: 1,
      pageSize: req.query.limit ? Math.min(Math.max(Number(req.query.limit), 1), 20) : 6,
      sortBy: "updatedAt",
      order: "desc",
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json(ok(page));
  });

  app.get("/api/agent/engagements/:id/summary", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const engagement = await getEngagement(req.params.id);
    if (!engagement || engagement.userId !== identity.userId) {
      res.status(404).json(err("NOT_FOUND", "engagement not found"));
      return;
    }
    res.json(ok(await getEngagementSummary(req.params.id)));
  });

  app.post("/api/agent/transactions", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const type = String(req.body?.type ?? "");
    const amount = Number(req.body?.amount);
    if (!["income", "expense", "client_payment"].includes(type) || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json(err("VALIDATION_ERROR", "type and positive amount required"));
      return;
    }
    const currency = req.body?.currency ? String(req.body.currency).toUpperCase() : "";
    if (!currency) {
      res.status(400).json(err("VALIDATION_ERROR", "currency required"));
      return;
    }
    const row = await createActionProposal({
      conversationId: req.body?.conversationId ? String(req.body.conversationId) : `web:${identity.userId}`,
      userId: identity.userId,
      category: "finance",
      actionType: type === "client_payment" ? "record_client_payment" : "create_transaction",
      resourceType: "transaction",
      title: type === "client_payment" ? "Record client payment" : type === "income" ? "Record income" : "Record expense",
      summary: `Review before recording ${currency} ${amount} as ${type.replace("_", " ")}.`,
      payload: {
        type,
        amount,
        currency,
        clientId: req.body?.clientId ? String(req.body.clientId) : undefined,
        invoiceId: req.body?.invoiceId ? String(req.body.invoiceId) : undefined,
        category: req.body?.category ? String(req.body.category) : undefined,
        counterparty: req.body?.counterparty ? String(req.body.counterparty) : undefined,
        description: req.body?.description ? String(req.body.description) : undefined,
        paymentMethod: req.body?.paymentMethod ? String(req.body.paymentMethod) : undefined,
        occurredAt: req.body?.occurredAt ? String(req.body.occurredAt) : undefined,
      },
      after: {
        type,
        amount,
        currency,
        description: req.body?.description ? String(req.body.description) : undefined,
      },
      riskLevel: "low",
    });
    res.status(201).json(ok(row));
  });

  app.get("/api/agent/reminders", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listUnifiedRemindersPage({
      userId: identity.userId,
      page: q.page,
      pageSize: q.pageSize,
      status: req.query.status ? String(req.query.status) : undefined,
      search: q.search,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.post("/api/agent/reminders", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await createGeneralReminder({
      userId: identity.userId,
      title: String(req.body?.title ?? ""),
      detail: req.body?.detail ? String(req.body.detail) : undefined,
      dueAt: String(req.body?.dueAt ?? new Date().toISOString()),
      notifyEmail: req.body?.notifyEmail !== false,
      notifyPush: req.body?.notifyPush !== false,
    });
    res.status(201).json(ok(row));
  });

  app.patch("/api/agent/reminders/:id", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await updateGeneralReminder(req.params.id, req.body ?? {});
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "reminder not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/api/agent/reminders/:id/complete", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await updateGeneralReminder(req.params.id, { status: "done", snoozedUntil: null });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "reminder not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/api/agent/reminders/:id/snooze", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const snoozeUntil = String(req.body?.snoozedUntil ?? "");
    if (!snoozeUntil) {
      res.status(400).json(err("VALIDATION_ERROR", "snoozedUntil required"));
      return;
    }
    const row = await updateGeneralReminder(req.params.id, { status: "snoozed", snoozedUntil: snoozeUntil });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "reminder not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/agent/approvals", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listApprovalsPage({
      page: q.page,
      pageSize: q.pageSize,
      status: req.query.status ? String(req.query.status) : undefined,
      consumed: req.query.consumed ? String(req.query.consumed) : undefined,
      search: q.search,
      sortBy: q.sortBy,
      order: q.order,
    });
    res.json(ok(page));
  });

  app.post("/api/agent/approvals/:id/approve", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: true,
      actor: identity.actor,
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "approval not found"));
      return;
    }
    res.json(ok(row));
  });

  app.post("/api/agent/approvals/:id/reject", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const row = await resolveApproval({
      approvalId: req.params.id,
      approved: false,
      actor: identity.actor,
      reason: req.body?.reason ? String(req.body.reason) : "rejected",
    });
    if (!row) {
      res.status(404).json(err("NOT_FOUND", "approval not found"));
      return;
    }
    res.json(ok(row));
  });

  app.get("/api/agent/notifications", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const q = parseListQuery(req);
    const page = await listNotificationsPage({
      userId: identity.userId,
      page: q.page,
      pageSize: q.pageSize,
      unreadOnly: req.query.unreadOnly === "true",
    });
    res.json(ok(page));
  });

  app.post("/api/agent/push/subscribe", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const endpoint = String(req.body?.endpoint ?? "");
    const p256dh = String(req.body?.p256dh ?? "");
    const auth = String(req.body?.auth ?? "");
    if (!endpoint || !p256dh || !auth) {
      res.status(400).json(err("VALIDATION_ERROR", "endpoint, p256dh, auth required"));
      return;
    }
    await upsertPushSubscription({ userId: identity.userId, endpoint, p256dh, auth });
    res.status(201).json(ok({ saved: true }));
  });

  app.delete("/api/agent/push/subscribe", async (req, res) => {
    const identity = requireInternal(req, res);
    if (!identity) return;
    const endpoint = String(req.body?.endpoint ?? "");
    if (!endpoint) {
      res.status(400).json(err("VALIDATION_ERROR", "endpoint required"));
      return;
    }
    await deletePushSubscription(identity.userId, endpoint);
    res.json(ok({ deleted: true }));
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ValidationError) {
      res.status(400).json(err("VALIDATION_ERROR", error.message));
      return;
    }
    void emitLog({
      traceId: newTraceId("api_error"),
      component: "api.errors",
      severity: "error",
      message: "unhandled api error",
      data: { error: String(error) },
    });
    res.status(500).json(err("INTERNAL_ERROR", "internal server error"));
  });

  return app;
}

async function main() {
  const app = await createApp();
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

if (process.env.NODE_ENV !== "test") {
  main().catch((error) => {
    console.error("fatal", error);
    process.exit(1);
  });
}
