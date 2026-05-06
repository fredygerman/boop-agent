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
  countMemoriesByTier,
  createAutomation,
  deleteAutomation,
  getMemoryGraph,
  getSettings,
  hybridRecallMemories,
  listAgentLogs,
  listAgents,
  listAutomationRuns,
  listAutomations,
  listEvents,
  listMemories,
  recentMessages,
  setSetting,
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
