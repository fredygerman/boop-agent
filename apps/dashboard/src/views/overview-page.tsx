"use client";

import { useEffect, useState } from "react";
import { useDashboardTheme } from "../components/dashboard-theme";
import { fetchApi } from "../lib/api";

type Agent = { id: string; name: string; task: string; status: string };
type Message = { id: string; conversationId: string; role: string; content: string };

export function OverviewPage() {
  const { isDark } = useDashboardTheme();
  const [summary, setSummary] = useState<{ latestMessages: Message[]; latestAgents: Agent[] } | null>(null);

  async function refresh() {
    setSummary(await fetchApi<{ latestMessages: Message[]; latestAgents: Agent[] }>("/api/dashboard/summary"));
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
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
  );
}
