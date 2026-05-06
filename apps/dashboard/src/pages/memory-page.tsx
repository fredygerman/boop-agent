import { Suspense, lazy, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

const MemoryGraphView = lazy(() => import("../components/MemoryGraphView.js"));

export function MemoryPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [memoryRows, setMemoryRows] = useState<any[]>([]);

  useEffect(() => {
    void fetch("/api/memory").then((r) => r.json()).then((rows) => setMemoryRows(Array.isArray(rows) ? rows : []));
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
        <Suspense fallback={<div className="opacity-70 text-sm">Loading memory graph…</div>}>
          <MemoryGraphView records={memoryRows} isDark={isDark} />
        </Suspense>
      </section>
    </div>
  );
}
