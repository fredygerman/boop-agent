import { useEffect, useMemo, useState } from "react";
import { useSocket } from "./lib/useSocket.js";

type Agent = {
  id: string;
  name: string;
  task: string;
  status: string;
  createdAt: string;
  completedAt?: string | null;
  mcpServers: string[];
  inputTokens: number;
  outputTokens: number;
  costUsd: string;
};

type Message = {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  createdAt: string;
};

export function App() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [summary, setSummary] = useState<{ latestMessages: Message[]; latestAgents: Agent[] } | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [logs, setLogs] = useState<Array<{ id: string; logType: string; content: string; createdAt: string }>>([]);
  const { connected } = useSocket((evt) => {
    if (evt.event === "agent_spawned" || evt.event === "agent_done" || evt.event === "assistant_message") {
      void refresh();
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
    void refresh();
    const t = setInterval(() => void refresh(), 4000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!selectedAgentId) return;
    void fetch(`/api/agents/${selectedAgentId}/logs`)
      .then((r) => r.json())
      .then((data) => setLogs(data ?? []))
      .catch(() => setLogs([]));
  }, [selectedAgentId]);

  async function refresh() {
    const [sumRes, agentsRes] = await Promise.all([
      fetch("/api/dashboard/summary"),
      fetch("/api/agents"),
    ]);
    const sum = await sumRes.json();
    const agentRows = await agentsRes.json();
    setSummary(sum);
    setAgents(agentRows ?? []);
    if (!selectedAgentId && agentRows?.length) setSelectedAgentId(agentRows[0].id);
  }

  const selected = useMemo(() => agents.find((a) => a.id === selectedAgentId) ?? null, [agents, selectedAgentId]);
  const isDark = theme === "dark";

  return (
    <div className={isDark ? "min-h-screen bg-slate-950 text-slate-100" : "min-h-screen bg-slate-50 text-slate-900"}>
      <header className={isDark ? "border-b border-slate-800 p-4 flex justify-between" : "border-b border-slate-200 p-4 flex justify-between"}>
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

      <main className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4">
        <section className={isDark ? "border border-slate-800 rounded p-3 md:col-span-2" : "border border-slate-200 rounded p-3 md:col-span-2"}>
          <h2 className="font-medium mb-3">Recent Messages</h2>
          <div className="space-y-2 max-h-[320px] overflow-auto">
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
          <div className="space-y-2 max-h-[320px] overflow-auto">
            {agents.map((a) => (
              <button
                key={a.id}
                onClick={() => setSelectedAgentId(a.id)}
                className={`w-full text-left p-2 border rounded ${selectedAgentId === a.id ? "border-sky-500" : isDark ? "border-slate-700" : "border-slate-300"}`}
              >
                <div className="text-xs opacity-70">{a.status}</div>
                <div className="text-sm font-medium">{a.name}</div>
                <div className="text-xs truncate">{a.task}</div>
              </button>
            ))}
          </div>
        </section>

        <section className={isDark ? "border border-slate-800 rounded p-3 md:col-span-3" : "border border-slate-200 rounded p-3 md:col-span-3"}>
          <h2 className="font-medium mb-3">Agent Logs {selected ? `· ${selected.id}` : ""}</h2>
          <div className="space-y-2 max-h-[320px] overflow-auto">
            {logs.map((log) => (
              <div key={log.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>
                <div className="text-xs opacity-70">{log.logType}</div>
                <pre className="whitespace-pre-wrap">{log.content}</pre>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
