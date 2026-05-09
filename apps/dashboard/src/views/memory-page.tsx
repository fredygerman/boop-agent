"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useDashboardTheme } from "../components/dashboard-theme";
import { fetchApi } from "../lib/api";

const MemoryGraphView = dynamic(() => import("../components/MemoryGraphView"), {
  ssr: false,
  loading: () => <div className="opacity-70 text-sm">Loading memory graph...</div>,
});

export function MemoryPage() {
  const { isDark } = useDashboardTheme();
  const [memoryRows, setMemoryRows] = useState<any[]>([]);

  useEffect(() => {
    void fetchApi<{ data: any[] }>("/api/memory").then((rows) => setMemoryRows(Array.isArray(rows.data) ? rows.data : []));
  }, []);

  return (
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
  );
}
