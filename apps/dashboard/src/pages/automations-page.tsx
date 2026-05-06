import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

type Automation = { id: string; name: string; task: string; schedule: string; timezone: string; enabled: boolean };

export function AutomationsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [newAuto, setNewAuto] = useState({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" });

  async function refresh() {
    const res = await fetch("/api/page/automations");
    const payload = await res.json();
    const data = payload.data ?? payload;
    setAutomations(data.automations ?? []);
    setRuns(data.runs ?? []);
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h2 className="font-medium mb-2">Create Automation</h2>
        <div className="space-y-2">
          <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newAuto.name} onChange={(e) => setNewAuto((s) => ({ ...s, name: e.target.value }))} />
          <textarea className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Task" value={newAuto.task} onChange={(e) => setNewAuto((s) => ({ ...s, task: e.target.value }))} />
          <input className="w-full border rounded px-2 py-1 bg-transparent" value={newAuto.schedule} onChange={(e) => setNewAuto((s) => ({ ...s, schedule: e.target.value }))} />
          <input className="w-full border rounded px-2 py-1 bg-transparent" value={newAuto.timezone} onChange={(e) => setNewAuto((s) => ({ ...s, timezone: e.target.value }))} />
          <button className="px-3 py-1 border rounded" onClick={async () => { await fetch("/api/automations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newAuto) }); setNewAuto({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" }); await refresh(); }}>Create</button>
        </div>
      </section>
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h2 className="font-medium mb-2">Automations</h2>
        <div className="space-y-2 max-h-[360px] overflow-auto">{automations.map((a) => <div key={a.id} className={isDark ? "border border-slate-700 rounded p-2 text-sm" : "border border-slate-300 rounded p-2 text-sm"}><div className="font-medium">{a.name}</div><div className="text-xs opacity-80">{a.schedule} · {a.timezone}</div><div className="text-xs">{a.task}</div><div className="mt-2 flex gap-2"><button className="px-2 py-1 border rounded text-xs" onClick={async () => { await fetch(`/api/automations/${a.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !a.enabled }) }); await refresh(); }}>{a.enabled ? "Disable" : "Enable"}</button><button className="px-2 py-1 border rounded text-xs" onClick={async () => { await fetch(`/api/automations/${a.id}`, { method: "DELETE" }); await refresh(); }}>Delete</button></div></div>)}</div>
        <h3 className="font-medium mt-4 mb-2">Recent Runs</h3>
        <div className="space-y-2 max-h-[220px] overflow-auto">{runs.slice(0, 20).map((r) => <div key={r.id} className={isDark ? "text-xs border-b border-slate-800 pb-2" : "text-xs border-b border-slate-200 pb-2"}>{r.status} · {r.automationId} · {r.startedAt}</div>)}</div>
      </section>
    </div>
  );
}
