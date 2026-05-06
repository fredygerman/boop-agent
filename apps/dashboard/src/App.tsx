import { useEffect, useState } from "react";
import { useSocket } from "./lib/useSocket.js";
import MemoryGraphView from "./components/MemoryGraphView.js";
import { ConnectionsPanel } from "./components/ConnectionsPanel.js";

type Tab =
  | "overview"
  | "automations"
  | "events"
  | "settings"
  | "memory"
  | "finance"
  | "reminders"
  | "connections";

type Agent = { id: string; name: string; task: string; status: string; mcpServers: string[] };
type Message = { id: string; conversationId: string; role: string; content: string; createdAt: string };
type Automation = { id: string; name: string; task: string; schedule: string; timezone: string; enabled: boolean; integrations: string[] };

type Client = { id: string; name: string; email?: string; phone?: string; status: string; notes?: string };
type Deal = { id: string; clientId: string; title: string; stage: string; owner?: string; amount: string; currency: string; notes?: string };
type Invoice = { id: string; clientId: string; dealId?: string; number: string; amountDue: string; currency: string; dueDate: string; status: string; notes?: string };

export function App() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tab, setTab] = useState<Tab>("overview");
  const [summary, setSummary] = useState<{ latestMessages: Message[]; latestAgents: Agent[]; memoryCounts?: Record<string, number> } | null>(null);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({ model: "", timezone: "", toggles: {} });
  const [memoryRows, setMemoryRows] = useState<any[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reminderBundle, setReminderBundle] = useState<{ reminders: any[]; approvals: any[] }>({ reminders: [], approvals: [] });

  const [newAuto, setNewAuto] = useState({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" });
  const [newClient, setNewClient] = useState({ name: "", email: "", phone: "" });
  const [newDeal, setNewDeal] = useState({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" });
  const [newInvoice, setNewInvoice] = useState({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) });
  const [scheduleForm, setScheduleForm] = useState({ invoiceId: "", cadence: "0 9 * * *", timezone: "UTC", requireApproval: true });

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
    void refreshFinance();
    void refreshReminders();
    const t = setInterval(() => {
      void refreshOverview();
      if (tab === "automations") void refreshAutomations();
      if (tab === "events") void refreshEvents();
      if (tab === "reminders") void refreshReminders();
    }, 5000);
    return () => clearInterval(t);
  }, [tab]);

  async function refreshOverview() { const res = await fetch("/api/dashboard/summary"); setSummary(await res.json()); }
  async function refreshAutomations() { const [aRes, rRes] = await Promise.all([fetch("/api/automations"), fetch("/api/automations/runs")]); setAutomations(await aRes.json()); setRuns(await rRes.json()); }
  async function refreshEvents() { const res = await fetch("/api/events"); setEvents(await res.json()); }
  async function refreshSettings() { const res = await fetch("/api/settings"); setSettings(await res.json()); }
  async function refreshMemory() { const rowsRes = await fetch("/api/memory"); const rows = await rowsRes.json(); setMemoryRows(Array.isArray(rows) ? rows : []); }
  async function refreshFinance() {
    const [cRes, dRes, iRes] = await Promise.all([fetch("/api/clients"), fetch("/api/deals"), fetch("/api/invoices")]);
    setClients(await cRes.json()); setDeals(await dRes.json()); setInvoices(await iRes.json());
  }
  async function refreshReminders() {
    const res = await fetch("/api/payments/reminders");
    setReminderBundle(await res.json());
  }

  async function createAutomation() { await fetch("/api/automations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newAuto) }); setNewAuto({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" }); await refreshAutomations(); }
  async function patchAutomation(id: string, patch: Record<string, unknown>) { await fetch(`/api/automations/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }); await refreshAutomations(); }
  async function removeAutomation(id: string) { await fetch(`/api/automations/${id}`, { method: "DELETE" }); await refreshAutomations(); }
  async function saveSettings() { await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) }); await refreshSettings(); }

  async function createClient() {
    await fetch("/api/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newClient) });
    setNewClient({ name: "", email: "", phone: "" });
    await refreshFinance();
  }
  async function createDeal() {
    await fetch("/api/deals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newDeal, amount: Number(newDeal.amount) }) });
    setNewDeal({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" });
    await refreshFinance();
  }
  async function createInvoice() {
    await fetch("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newInvoice, amountDue: Number(newInvoice.amountDue), dueDate: new Date(newInvoice.dueDate).toISOString() }) });
    setNewInvoice({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) });
    await refreshFinance();
  }
  async function scheduleReminder() {
    if (!scheduleForm.invoiceId) return;
    await fetch(`/api/invoices/${scheduleForm.invoiceId}/schedule-reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadence: scheduleForm.cadence, timezone: scheduleForm.timezone, requireApproval: scheduleForm.requireApproval }),
    });
    await refreshReminders();
  }
  async function updateInvoiceStatus(id: string, status: string) {
    await fetch(`/api/invoices/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    await refreshFinance();
  }
  async function resolveApproval(id: string, approved: boolean) {
    await fetch(`/api/approvals/${id}/${approved ? "approve" : "reject"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ actor: "dashboard-user" }) });
    await refreshReminders();
  }

  const isDark = theme === "dark";
  const tabs: Tab[] = ["overview", "finance", "reminders", "automations", "events", "settings", "memory", "connections"];

  return (
    <div className={isDark ? "min-h-screen bg-slate-950 text-slate-100" : "min-h-screen bg-slate-50 text-slate-900"}>
      <header className={isDark ? "border-b border-slate-800 p-4 flex flex-wrap justify-between gap-3" : "border-b border-slate-200 p-4 flex flex-wrap justify-between gap-3"}>
        <div><h1 className="text-lg font-semibold">Boop Ops</h1><p className={isDark ? "text-xs text-slate-400" : "text-xs text-slate-500"}>Postgres Runtime Dashboard</p></div>
        <div className="flex items-center gap-3 text-xs"><span className={connected ? "text-emerald-400" : "text-rose-400"}>{connected ? "Live" : "Disconnected"}</span><button onClick={() => setTheme(isDark ? "light" : "dark")} className="px-2 py-1 border rounded">{isDark ? "Light" : "Dark"}</button></div>
      </header>

      <nav className={isDark ? "border-b border-slate-800 p-2 flex flex-wrap gap-2" : "border-b border-slate-200 p-2 flex flex-wrap gap-2"}>
        {tabs.map((name) => <button key={name} onClick={() => setTab(name)} className={`px-3 py-1 rounded border text-sm ${tab === name ? "border-sky-500 text-sky-500" : isDark ? "border-slate-700" : "border-slate-300"}`}>{name}</button>)}
      </nav>

      <main className="p-4">
        {tab === "overview" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4"><section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-3">Recent Messages</h2><div className="space-y-2 max-h-[420px] overflow-auto">{(summary?.latestMessages ?? []).map((m) => <div key={m.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div className="text-xs opacity-70">{m.role} · {m.conversationId}</div><div>{m.content}</div></div>)}</div></section><section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-3">Agents</h2><div className="space-y-2 max-h-[420px] overflow-auto">{(summary?.latestAgents ?? []).map((a) => <div key={a.id} className={isDark ? "text-sm border border-slate-700 rounded p-2" : "text-sm border border-slate-300 rounded p-2"}><div className="text-xs opacity-70">{a.status}</div><div className="font-medium">{a.name}</div><div className="text-xs truncate">{a.task}</div></div>)}</div></section></div>}

        {tab === "finance" && <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">New Client</h3><div className="space-y-2"><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newClient.name} onChange={(e) => setNewClient((s) => ({ ...s, name: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Email" value={newClient.email} onChange={(e) => setNewClient((s) => ({ ...s, email: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Phone" value={newClient.phone} onChange={(e) => setNewClient((s) => ({ ...s, phone: e.target.value }))} /><button className="px-3 py-1 border rounded" onClick={createClient}>Create</button></div></section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">New Deal</h3><div className="space-y-2"><select className="w-full border rounded px-2 py-1 bg-transparent" value={newDeal.clientId} onChange={(e) => setNewDeal((s) => ({ ...s, clientId: e.target.value }))}><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Title" value={newDeal.title} onChange={(e) => setNewDeal((s) => ({ ...s, title: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newDeal.amount} onChange={(e) => setNewDeal((s) => ({ ...s, amount: e.target.value }))} /><button className="px-3 py-1 border rounded" onClick={createDeal}>Create</button></div></section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">New Invoice</h3><div className="space-y-2"><select className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.clientId} onChange={(e) => setNewInvoice((s) => ({ ...s, clientId: e.target.value }))}><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><select className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.dealId} onChange={(e) => setNewInvoice((s) => ({ ...s, dealId: e.target.value }))}><option value="">(Optional) Deal</option>{deals.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Invoice #" value={newInvoice.number} onChange={(e) => setNewInvoice((s) => ({ ...s, number: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newInvoice.amountDue} onChange={(e) => setNewInvoice((s) => ({ ...s, amountDue: e.target.value }))} /><input type="datetime-local" className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.dueDate} onChange={(e) => setNewInvoice((s) => ({ ...s, dueDate: e.target.value }))} /><button className="px-3 py-1 border rounded" onClick={createInvoice}>Create</button></div></section>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Clients</h3><div className="space-y-2 max-h-[240px] overflow-auto">{clients.map((c) => <div key={c.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>{c.name} <span className="text-xs opacity-70">{c.status}</span><div className="text-xs opacity-70">{c.email || c.phone || "-"}</div></div>)}</div></section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Deals</h3><div className="space-y-2 max-h-[240px] overflow-auto">{deals.map((d) => <div key={d.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>{d.title}<div className="text-xs opacity-70">{d.stage} · {d.currency} {d.amount}</div></div>)}</div></section>
            <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Invoices</h3><div className="space-y-2 max-h-[240px] overflow-auto">{invoices.map((i) => <div key={i.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div>{i.number} · {i.currency} {i.amountDue}</div><div className="text-xs opacity-70">{i.status} · due {new Date(i.dueDate).toLocaleString()}</div><div className="mt-1 flex gap-1"><button className="px-2 py-0.5 border rounded text-xs" onClick={() => updateInvoiceStatus(i.id, "issued")}>Issue</button><button className="px-2 py-0.5 border rounded text-xs" onClick={() => updateInvoiceStatus(i.id, "paid")}>Mark Paid</button><button className="px-2 py-0.5 border rounded text-xs" onClick={() => updateInvoiceStatus(i.id, "cancelled")}>Cancel</button></div></div>)}</div></section>
          </div>
        </div>}

        {tab === "reminders" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Schedule Reminder</h3><div className="space-y-2"><select className="w-full border rounded px-2 py-1 bg-transparent" value={scheduleForm.invoiceId} onChange={(e) => setScheduleForm((s) => ({ ...s, invoiceId: e.target.value }))}><option value="">Select Invoice</option>{invoices.map((i) => <option key={i.id} value={i.id}>{i.number} ({i.status})</option>)}</select><input className="w-full border rounded px-2 py-1 bg-transparent" value={scheduleForm.cadence} onChange={(e) => setScheduleForm((s) => ({ ...s, cadence: e.target.value }))} /><label className="text-sm flex items-center gap-2"><input type="checkbox" checked={scheduleForm.requireApproval} onChange={(e) => setScheduleForm((s) => ({ ...s, requireApproval: e.target.checked }))} /> Require Approval</label><button className="px-3 py-1 border rounded" onClick={scheduleReminder}>Create Schedule</button></div><h3 className="font-medium mt-4 mb-2">Reminders</h3><div className="space-y-2 max-h-[300px] overflow-auto">{(reminderBundle.reminders ?? []).map((r) => <div key={r.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>{r.status} · {r.reminderType}<div className="text-xs opacity-70">{r.providerStatus || r.lastError || "pending"}</div></div>)}</div></section>
          <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Approvals</h3><div className="space-y-2 max-h-[520px] overflow-auto">{(reminderBundle.approvals ?? []).map((a) => <div key={a.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div>{a.actionType}</div><div className="text-xs opacity-70">{a.status} · {a.resourceId}</div>{a.status === "pending" && <div className="mt-1 flex gap-2"><button className="px-2 py-0.5 border rounded text-xs" onClick={() => resolveApproval(a.id, true)}>Approve</button><button className="px-2 py-0.5 border rounded text-xs" onClick={() => resolveApproval(a.id, false)}>Reject</button></div>}</div>)}</div></section>
        </div>}

        {tab === "automations" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4"><section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-2">Create Automation</h2><div className="space-y-2"><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newAuto.name} onChange={(e) => setNewAuto((s) => ({ ...s, name: e.target.value }))} /><textarea className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Task" value={newAuto.task} onChange={(e) => setNewAuto((s) => ({ ...s, task: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Cron (m h dom mon dow)" value={newAuto.schedule} onChange={(e) => setNewAuto((s) => ({ ...s, schedule: e.target.value }))} /><input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Timezone" value={newAuto.timezone} onChange={(e) => setNewAuto((s) => ({ ...s, timezone: e.target.value }))} /><button className="px-3 py-1 border rounded" onClick={createAutomation}>Create</button></div></section><section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-2">Automations</h2><div className="space-y-2 max-h-[360px] overflow-auto">{automations.map((a) => <div key={a.id} className={isDark ? "border border-slate-700 rounded p-2 text-sm" : "border border-slate-300 rounded p-2 text-sm"}><div className="font-medium">{a.name}</div><div className="text-xs opacity-80">{a.schedule} · {a.timezone}</div><div className="text-xs">{a.task}</div><div className="mt-2 flex gap-2"><button className="px-2 py-1 border rounded text-xs" onClick={() => patchAutomation(a.id, { enabled: !a.enabled })}>{a.enabled ? "Disable" : "Enable"}</button><button className="px-2 py-1 border rounded text-xs" onClick={() => removeAutomation(a.id)}>Delete</button></div></div>)}</div><h3 className="font-medium mt-4 mb-2">Recent Runs</h3><div className="space-y-2 max-h-[220px] overflow-auto">{runs.slice(0, 20).map((r) => <div key={r.id} className={isDark ? "text-xs border-b border-slate-800 pb-2" : "text-xs border-b border-slate-200 pb-2"}>{r.status} · {r.automationId} · {r.startedAt}</div>)}</div></section></div>}

        {tab === "events" && <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-3">Events Timeline</h2><div className="space-y-2 max-h-[600px] overflow-auto">{events.map((e) => <div key={e.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div className="text-xs opacity-70">{e.source} · {e.at}</div><div className="font-medium">{e.title}</div><div>{e.detail}</div></div>)}</div></section>}

        {tab === "settings" && <section className={isDark ? "border border-slate-800 rounded p-3 max-w-2xl" : "border border-slate-200 rounded p-3 max-w-2xl"}><h2 className="font-medium mb-3">Settings</h2><div className="space-y-2"><label className="text-sm block">Model<input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.model ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, model: e.target.value }))} /></label><label className="text-sm block">Timezone<input className="w-full border rounded px-2 py-1 bg-transparent" value={settings.timezone ?? ""} onChange={(e) => setSettings((s: any) => ({ ...s, timezone: e.target.value }))} /></label><label className="text-sm flex items-center gap-2"><input type="checkbox" checked={settings.toggles?.automationsEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, automationsEnabled: e.target.checked } }))} />Automations enabled</label><label className="text-sm flex items-center gap-2"><input type="checkbox" checked={settings.toggles?.memoryWriteEnabled !== false} onChange={(e) => setSettings((s: any) => ({ ...s, toggles: { ...s.toggles, memoryWriteEnabled: e.target.checked } }))} />Memory writes enabled</label><button className="px-3 py-1 border rounded" onClick={saveSettings}>Save Settings</button></div></section>}

        {tab === "memory" && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4"><section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h2 className="font-medium mb-3">Memory Records</h2><div className="space-y-2 max-h-[520px] overflow-auto">{memoryRows.map((m) => <div key={m.id ?? m.memoryId} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div className="text-xs opacity-70">{m.segment} / {m.tier}</div><div>{m.content}</div></div>)}</div></section><section className={isDark ? "border border-slate-800 rounded p-3 h-[560px]" : "border border-slate-200 rounded p-3 h-[560px]"}><h2 className="font-medium mb-3">Memory Graph</h2><MemoryGraphView records={memoryRows} isDark={isDark} /></section></div>}

        {tab === "connections" && <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><ConnectionsPanel isDark={isDark} /></section>}
      </main>
    </div>
  );
}
