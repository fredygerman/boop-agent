import { useEffect, useMemo, useState } from "react";
import { useSocket } from "./lib/useSocket.js";
import MemoryGraphView from "./components/MemoryGraphView.js";
import { ConnectionsPanel } from "./components/ConnectionsPanel.js";

type Tab = "overview" | "automations" | "events" | "settings" | "memory" | "connections";

type Agent = {
  id: string;
  name: string;
  task: string;
  status: string;
  mcpServers: string[];
};

type Message = {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
};

type Automation = {
  id: string;
  name: string;
  task: string;
  schedule: string;
  timezone: string;
  enabled: boolean;
  integrations: string[];
  nextRunAt?: string | null;
  lastRunAt?: string | null;
};

export function App() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tab, setTab] = useState<Tab>("overview");
  const [summary, setSummary] = useState<{ latestMessages: Message[]; latestAgents: Agent[]; memoryCounts?: Record<string, number> } | null>(null);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ model: "", timezone: "", toggles: {} });
  const [memoryRows, setMemoryRows] = useState<any[]>([]);
  const [memoryGraph, setMemoryGraph] = useState<any>({ nodes: [], links: [] });
  const [newAuto, setNewAuto] = useState({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" });
  const { connected } = useSocket((evt) => {
    if (evt.event === "agent_spawned" || evt.event === "agent_done" || evt.event === "assistant_message") {
      void refreshOverview();
      if (tab === "events") void refreshEvents();
    }
  });

  useEffect(() => {
    const stored = (localStorage.getItem("boop-debug-theme") as "dark" | "light") || "dark";
    setTheme(stored);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.classList.toggle("light", theme === "light");
    localStorage.setItem("boop-debug-theme", theme);
  }, [theme]);

  useEffect(() => {
    void refreshOverview();
    void refreshAutomations();
    void refreshEvents();
    void refreshSettings();
    void refreshMemory();
    const t = setInterval(() => {
      void refreshOverview();
      if (tab === "automations") void refreshAutomations();
      if (tab === "events") void refreshEvents();
    }, 5000);
    return () => clearInterval(t);
  }, [tab]);

  async function refreshOverview() {
    const res = await fetch("/api/dashboard/summary");
    setSummary(await res.json());
  }

  async function refreshAutomations() {
    const [aRes, rRes] = await Promise.all([fetch("/api/automations"), fetch("/api/automations/runs")]);
    setAutomations(await aRes.json());
    setRuns(await rRes.json());
  }

  async function refreshEvents() {
    const res = await fetch("/api/events");
    setEvents(await res.json());
  }

  async function refreshSettings() {
    const res = await fetch("/api/settings");
    setSettings(await res.json());
  }

  async function refreshMemory() {
    const [rowsRes, graphRes] = await Promise.all([fetch("/api/memory"), fetch("/api/memory/graph")]);
    const rows = await rowsRes.json();
    setMemoryRows(Array.isArray(rows) ? rows : []);
    setMemoryGraph(await graphRes.json());
  }

  async function createAutomation() {
    await fetch("/api/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newAuto),
    });
    setNewAuto({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" });
    await refreshAutomations();
  }

  async function patchAutomation(id: string, patch: Record<string, unknown>) {
    await fetch(`/api/automations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await refreshAutomations();
  }

  async function removeAutomation(id: string) {
    await fetch(`/api/automations/${id}`, { method: "DELETE" });
    await refreshAutomations();
  }

  async function saveSettings() {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    await refreshSettings();
  }

  const isDark = theme === "dark";
  const tabs: Tab[] = ["overview", "automations", "events", "settings", "memory", "connections"];

  return (
    <div className={isDark ? "min-h-screen bg-slate-950 text-slate-100" : "min-h-screen bg-slate-50 text-slate-900"}>
      <header className={isDark ? "border-b border-slate-800 p-4 flex flex-wrap justify-between gap-3" : "border-b border-slate-200 p-4 flex flex-wrap justify-between gap-3"}>
        <div>
          <h1 className="text-lg font-semibold">Boop Ops</h1>
          <p className={isDark ? "text-xs text-slate-400" : "text-xs text-slate-500"}>Postgres Runtime Dashboard</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className={connected ? "text-emerald-400" : "text-rose-400"}>{connected ? "Live" : "Disconnected"}</span>
          <button onClick={() => setTheme(isDark ? "light" : "dark")} className="px-2 py-1 border rounded">
            {isDark ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      <nav className={isDark ? "border-b border-slate-800 p-2 flex flex-wrap gap-2" : "border-b border-slate-200 p-2 flex flex-wrap gap-2"}>
        {tabs.map((name) => (
          <button
            key={name}
            onClick={() => setTab(name)}
            className={`px-3 py-1 rounded border text-sm ${tab === name ? "border-sky-500 text-sky-500" : isDark ? "border-slate-700" : "border-slate-300"}`}
          >
            {name}
          </button>
        ))}
      </nav>

      <main className="p-4">
        {tab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
              <h2 className="font-medium mb-3">Recent Messages</h2>
              <div className="space-y-2 max-h-[420px] overflow-auto">
                {(summary?.latestMessages ?? []).map((m) => (
                  <div key={m.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>
                    <div className="text-xs opacity-70">{m.role} · {m.conversationId}</div>
                    <div>{m.content}</div>
                  </div>
                ))}
              </div>
            </section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
              <h2 className="font-medium mb-3">Agents</h2>
              <div className="space-y-2 max-h-[420px] overflow-auto">
                {(summary?.latestAgents ?? []).map((a) => (
                  <div key={a.id} className={isDark ? "text-sm border border-slate-700 rounded p-2" : "text-sm border border-slate-300 rounded p-2"}>
                    <div className="text-xs opacity-70">{a.status}</div>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs truncate">{a.task}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === "automations" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
              <h2 className="font-medium mb-2">Create Automation</h2>
              <div className="space-y-2">
                <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newAuto.name} onChange={(e) => setNewAuto((s) => ({ ...s, name: e.target.value }))} />
                <textarea className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Task" value={newAuto.task} onChange={(e) => setNewAuto((s) => ({ ...s, task: e.target.value }))} />
                <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Cron (m h dom mon dow)" value={newAuto.schedule} onChange={(e) => setNewAuto((s) => ({ ...s, schedule: e.target.value }))} />
                <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Timezone" value={newAuto.timezone} onChange={(e) => setNewAuto((s) => ({ ...s, timezone: e.target.value }))} />
                <button className="px-3 py-1 border rounded" onClick={createAutomation}>Create</button>
              </div>
            </section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
              <h2 className="font-medium mb-2">Automations</h2>
              <div className="space-y-2 max-h-[360px] overflow-auto">
                {automations.map((a) => (
                  <div key={a.id} className={isDark ? "border border-slate-700 rounded p-2 text-sm" : "border border-slate-300 rounded p-2 text-sm"}>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs opacity-80">{a.schedule} · {a.timezone}</div>
                    <div className="text-xs">{a.task}</div>
                    <div className="mt-2 flex gap-2">
                      <button className="px-2 py-1 border rounded text-xs" onClick={() => patchAutomation(a.id, { enabled: !a.enabled })}>{a.enabled ? "Disable" : "Enable"}</button>
                      <button className="px-2 py-1 border rounded text-xs" onClick={() => removeAutomation(a.id)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
              <h3 className="font-medium mt-4 mb-2">Recent Runs</h3>
              <div className="space-y-2 max-h-[220px] overflow-auto">
                {runs.slice(0, 20).map((r) => (
                  <div key={r.id} className={isDark ? "text-xs border-b border-slate-800 pb-2" : "text-xs border-b border-slate-200 pb-2"}>
                    {r.status} · {r.automationId} · {r.startedAt}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === "events" && (
          <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
            <h2 className="font-medium mb-3">Events Timeline</h2>
            <div className="space-y-2 max-h-[600px] overflow-auto">
              {events.map((e) => (
                <div key={e.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>
                  <div className="text-xs opacity-70">{e.source} · {e.at}</div>
                  <div className="font-medium">{e.title}</div>
                  <div>{e.detail}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "settings" && (
          <section className={isDark ? "border border-slate-800 rounded p-3 max-w-2xl" : "border border-slate-200 rounded p-3 max-w-2xl"}>
            <h2 className="font-medium mb-3">Settings</h2>
            <div className="space-y-2">
              <label className="text-sm block">
                Model
                <input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.model ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, model: e.target.value }))} />
              </label>
              <label className="text-sm block">
                Timezone
                <input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.timezone ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, timezone: e.target.value }))} />
              </label>
              <label className="text-sm flex items-center gap-2">
                <input type="checkbox" checked={settings.toggles?.automationsEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, automationsEnabled: e.target.checked } }))} />
                Automations enabled
              </label>
              <label className="text-sm flex items-center gap-2">
                <input type="checkbox" checked={settings.toggles?.memoryWriteEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, memoryWriteEnabled: e.target.checked } }))} />
                Memory writes enabled
              </label>
              <button className="px-3 py-1 border rounded" onClick={saveSettings}>Save Settings</button>
            </div>
          </section>
        )}

        {tab === "memory" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
              <h2 className="font-medium mb-3">Memory Records</h2>
              <div className="space-y-2 max-h-[520px] overflow-auto">
                {memoryRows.map((m) => (
                  <div key={m.id ?? m.memoryId} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>
                    <div className="text-xs opacity-70">{m.segment} / {m.tier}</div>
                    <div>{m.content}</div>
                  </div>
                ))}
              </div>
            </section>
            <section className={isDark ? "border border-slate-800 rounded p-3 h-[560px]" : "border border-slate-200 rounded p-3 h-[560px]"}>
              <h2 className="font-medium mb-3">Memory Graph</h2>
              <MemoryGraphView records={memoryRows} isDark={isDark} />
            </section>
          </div>
        )}

        {tab === "connections" && (
          <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
            <ConnectionsPanel isDark={isDark} />
          </section>
        )}
      </main>
    </div>
  );
}
