import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

type Client = { id: string; name: string; email?: string; phone?: string; status: string };
type Deal = { id: string; clientId: string; title: string; stage: string; amount: string; currency: string };
type Invoice = { id: string; number: string; status: string; amountDue: string; currency: string; dueDate: string };

export function FinancePage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [newClient, setNewClient] = useState({ name: "", email: "", phone: "" });
  const [newDeal, setNewDeal] = useState({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" });
  const [newInvoice, setNewInvoice] = useState({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) });

  async function refresh() {
    const res = await fetch("/api/page/finance");
    const payload = await res.json();
    const data = payload.data ?? payload;
    setClients(data.clients ?? []);
    setDeals(data.deals ?? []);
    setInvoices(data.invoices ?? []);
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <h3 className="font-medium mb-2">New Client</h3>
          <div className="space-y-2">
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newClient.name} onChange={(e) => setNewClient((s) => ({ ...s, name: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Email" value={newClient.email} onChange={(e) => setNewClient((s) => ({ ...s, email: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Phone" value={newClient.phone} onChange={(e) => setNewClient((s) => ({ ...s, phone: e.target.value }))} />
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetch("/api/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newClient) }); setNewClient({ name: "", email: "", phone: "" }); await refresh(); }}>Create</button>
          </div>
        </section>

        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <h3 className="font-medium mb-2">New Deal</h3>
          <div className="space-y-2">
            <select className="w-full border rounded px-2 py-1 bg-transparent" value={newDeal.clientId} onChange={(e) => setNewDeal((s) => ({ ...s, clientId: e.target.value }))}><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Title" value={newDeal.title} onChange={(e) => setNewDeal((s) => ({ ...s, title: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newDeal.amount} onChange={(e) => setNewDeal((s) => ({ ...s, amount: e.target.value }))} />
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetch("/api/deals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newDeal, amount: Number(newDeal.amount) }) }); setNewDeal({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" }); await refresh(); }}>Create</button>
          </div>
        </section>

        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <h3 className="font-medium mb-2">New Invoice</h3>
          <div className="space-y-2">
            <select className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.clientId} onChange={(e) => setNewInvoice((s) => ({ ...s, clientId: e.target.value }))}><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.dealId} onChange={(e) => setNewInvoice((s) => ({ ...s, dealId: e.target.value }))}><option value="">(Optional) Deal</option>{deals.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select>
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Invoice #" value={newInvoice.number} onChange={(e) => setNewInvoice((s) => ({ ...s, number: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newInvoice.amountDue} onChange={(e) => setNewInvoice((s) => ({ ...s, amountDue: e.target.value }))} />
            <input type="datetime-local" className="w-full border rounded px-2 py-1 bg-transparent" value={newInvoice.dueDate} onChange={(e) => setNewInvoice((s) => ({ ...s, dueDate: e.target.value }))} />
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetch("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newInvoice, amountDue: Number(newInvoice.amountDue), dueDate: new Date(newInvoice.dueDate).toISOString() }) }); setNewInvoice({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) }); await refresh(); }}>Create</button>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Clients</h3><div className="space-y-2 max-h-[260px] overflow-auto">{clients.map((c) => <div key={c.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>{c.name}<div className="text-xs opacity-70">{c.status} · {c.email || c.phone || "-"}</div></div>)}</div></section>
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Deals</h3><div className="space-y-2 max-h-[260px] overflow-auto">{deals.map((d) => <div key={d.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}>{d.title}<div className="text-xs opacity-70">{d.stage} · {d.currency} {d.amount}</div></div>)}</div></section>
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}><h3 className="font-medium mb-2">Invoices</h3><div className="space-y-2 max-h-[260px] overflow-auto">{invoices.map((i) => <div key={i.id} className={isDark ? "text-sm border-b border-slate-800 pb-2" : "text-sm border-b border-slate-200 pb-2"}><div>{i.number} · {i.currency} {i.amountDue}</div><div className="text-xs opacity-70">{i.status} · due {new Date(i.dueDate).toLocaleString()}</div></div>)}</div></section>
      </div>
    </div>
  );
}
