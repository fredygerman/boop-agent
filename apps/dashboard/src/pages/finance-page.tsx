import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useOutletContext } from "react-router-dom";
import { DataTable, type TableMeta } from "../components/data-table/data-table.js";
import { TableFilters } from "../components/data-table/table-filters.js";
import { fetchApi } from "../lib/api.js";

type Client = { id: string; name: string; email?: string; phone?: string; status: string };
type Deal = { id: string; clientId: string; title: string; stage: string; amount: string; currency: string };
type Invoice = { id: string; number: string; status: string; amountDue: string; currency: string; dueDate: string };
type Engagement = { id: string; title: string; type: string; status: string; currency: string; description?: string; updatedAt: string };
type EngagementDetail = {
  engagement: Engagement;
  participants: Array<{ id: string; name: string; role: string }>;
  ledger: Array<{ id: string; entryType: string; label: string; amount: string; currency: string; occurredAt: string }>;
  summary: { grossIncome: string; expenses: string; userProfit: string; payables: string; remainingBalance: string; currency: string };
  audit: Array<{ id: string; action: string; actor: string; createdAt: string }>;
};
const emptyMeta: TableMeta = { page: 1, pageSize: 20, total: 0, totalPages: 1 };

export function FinancePage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [query, setQuery] = useQueryStates({
    clientsPage: parseAsInteger.withDefault(1),
    clientsPageSize: parseAsInteger.withDefault(20),
    clientsSortBy: parseAsString.withDefault("createdAt"),
    clientsOrder: parseAsString.withDefault("desc"),
    clientsSearch: parseAsString.withDefault(""),
    clientsStatus: parseAsString.withDefault(""),
    dealsPage: parseAsInteger.withDefault(1),
    dealsPageSize: parseAsInteger.withDefault(20),
    dealsSortBy: parseAsString.withDefault("updatedAt"),
    dealsOrder: parseAsString.withDefault("desc"),
    dealsSearch: parseAsString.withDefault(""),
    dealsStage: parseAsString.withDefault(""),
    invoicesPage: parseAsInteger.withDefault(1),
    invoicesPageSize: parseAsInteger.withDefault(20),
    invoicesSortBy: parseAsString.withDefault("dueDate"),
    invoicesOrder: parseAsString.withDefault("desc"),
    invoicesSearch: parseAsString.withDefault(""),
    invoicesStatus: parseAsString.withDefault(""),
    engagementsPage: parseAsInteger.withDefault(1),
    engagementsPageSize: parseAsInteger.withDefault(20),
    engagementsSortBy: parseAsString.withDefault("updatedAt"),
    engagementsOrder: parseAsString.withDefault("desc"),
    engagementsSearch: parseAsString.withDefault(""),
    engagementsStatus: parseAsString.withDefault(""),
  });
  const [clientSearch, setClientSearch] = useState(query.clientsSearch);
  const [dealSearch, setDealSearch] = useState(query.dealsSearch);
  const [invoiceSearch, setInvoiceSearch] = useState(query.invoicesSearch);
  const [engagementSearch, setEngagementSearch] = useState(query.engagementsSearch);
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [engagementDetail, setEngagementDetail] = useState<EngagementDetail | null>(null);
  const [clientsMeta, setClientsMeta] = useState<TableMeta>(emptyMeta);
  const [dealsMeta, setDealsMeta] = useState<TableMeta>(emptyMeta);
  const [invoicesMeta, setInvoicesMeta] = useState<TableMeta>(emptyMeta);
  const [engagementsMeta, setEngagementsMeta] = useState<TableMeta>(emptyMeta);
  const [newClient, setNewClient] = useState({ name: "", email: "", phone: "" });
  const [newDeal, setNewDeal] = useState({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" });
  const [newInvoice, setNewInvoice] = useState({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) });
  const [newEngagement, setNewEngagement] = useState({ title: "", type: "resale", currency: "", description: "" });
  const [newLedgerEntry, setNewLedgerEntry] = useState({ entryType: "income", label: "", amount: "", currency: "" });

  useEffect(() => setClientSearch(query.clientsSearch), [query.clientsSearch]);
  useEffect(() => setDealSearch(query.dealsSearch), [query.dealsSearch]);
  useEffect(() => setInvoiceSearch(query.invoicesSearch), [query.invoicesSearch]);
  useEffect(() => setEngagementSearch(query.engagementsSearch), [query.engagementsSearch]);
  useEffect(() => { const t = setTimeout(() => { if (clientSearch !== query.clientsSearch) void setQuery({ clientsSearch: clientSearch, clientsPage: 1 }); }, 350); return () => clearTimeout(t); }, [clientSearch, query.clientsSearch, setQuery]);
  useEffect(() => { const t = setTimeout(() => { if (dealSearch !== query.dealsSearch) void setQuery({ dealsSearch: dealSearch, dealsPage: 1 }); }, 350); return () => clearTimeout(t); }, [dealSearch, query.dealsSearch, setQuery]);
  useEffect(() => { const t = setTimeout(() => { if (invoiceSearch !== query.invoicesSearch) void setQuery({ invoicesSearch: invoiceSearch, invoicesPage: 1 }); }, 350); return () => clearTimeout(t); }, [invoiceSearch, query.invoicesSearch, setQuery]);
  useEffect(() => { const t = setTimeout(() => { if (engagementSearch !== query.engagementsSearch) void setQuery({ engagementsSearch: engagementSearch, engagementsPage: 1 }); }, 350); return () => clearTimeout(t); }, [engagementSearch, query.engagementsSearch, setQuery]);

  async function refresh() {
    const params = new URLSearchParams({
      clientsPage: String(query.clientsPage),
      clientsPageSize: String(query.clientsPageSize),
      clientsSortBy: query.clientsSortBy,
      clientsOrder: query.clientsOrder,
      dealsPage: String(query.dealsPage),
      dealsPageSize: String(query.dealsPageSize),
      dealsSortBy: query.dealsSortBy,
      dealsOrder: query.dealsOrder,
      invoicesPage: String(query.invoicesPage),
      invoicesPageSize: String(query.invoicesPageSize),
      invoicesSortBy: query.invoicesSortBy,
      invoicesOrder: query.invoicesOrder,
      engagementsPage: String(query.engagementsPage),
      engagementsPageSize: String(query.engagementsPageSize),
      engagementsSortBy: query.engagementsSortBy,
      engagementsOrder: query.engagementsOrder,
    });
    if (query.clientsSearch) params.set("clientsSearch", query.clientsSearch);
    if (query.clientsStatus) params.set("clientsStatus", query.clientsStatus);
    if (query.dealsSearch) params.set("dealsSearch", query.dealsSearch);
    if (query.dealsStage) params.set("dealsStage", query.dealsStage);
    if (query.invoicesSearch) params.set("invoicesSearch", query.invoicesSearch);
    if (query.invoicesStatus) params.set("invoicesStatus", query.invoicesStatus);
    if (query.engagementsSearch) params.set("engagementsSearch", query.engagementsSearch);
    if (query.engagementsStatus) params.set("engagementsStatus", query.engagementsStatus);
    const data = await fetchApi<{ clients: { data: Client[]; meta: TableMeta }; deals: { data: Deal[]; meta: TableMeta }; invoices: { data: Invoice[]; meta: TableMeta }; engagements: { data: Engagement[]; meta: TableMeta } }>(`/api/page/finance?${params.toString()}`);
    setClients(data.clients.data ?? []);
    setDeals(data.deals.data ?? []);
    setInvoices(data.invoices.data ?? []);
    setEngagements(data.engagements.data ?? []);
    setClientsMeta(data.clients.meta ?? emptyMeta);
    setDealsMeta(data.deals.meta ?? emptyMeta);
    setInvoicesMeta(data.invoices.meta ?? emptyMeta);
    setEngagementsMeta(data.engagements.meta ?? emptyMeta);
  }

  async function openEngagement(id: string) {
    const detail = await fetchApi<EngagementDetail>(`/api/engagements/${id}`);
    setEngagementDetail(detail);
    setNewLedgerEntry((entry) => ({ ...entry, currency: detail.engagement.currency }));
  }

  useEffect(() => { void refresh(); }, [
    query.clientsPage, query.clientsPageSize, query.clientsSortBy, query.clientsOrder, query.clientsSearch, query.clientsStatus,
    query.dealsPage, query.dealsPageSize, query.dealsSortBy, query.dealsOrder, query.dealsSearch, query.dealsStage,
    query.invoicesPage, query.invoicesPageSize, query.invoicesSortBy, query.invoicesOrder, query.invoicesSearch, query.invoicesStatus,
    query.engagementsPage, query.engagementsPageSize, query.engagementsSortBy, query.engagementsOrder, query.engagementsSearch, query.engagementsStatus,
  ]);

  const clientColumns = useMemo<ColumnDef<Client>[]>(() => [
    { header: "Name", meta: { sortKey: "name" }, cell: ({ row }) => row.original.name },
    { header: "Email", cell: ({ row }) => row.original.email || "-" },
    { header: "Phone", cell: ({ row }) => row.original.phone || "-" },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
  ], []);
  const dealColumns = useMemo<ColumnDef<Deal>[]>(() => [
    { header: "Title", meta: { sortKey: "title" }, cell: ({ row }) => row.original.title },
    { header: "Stage", meta: { sortKey: "stage" }, cell: ({ row }) => row.original.stage },
    { header: "Client", cell: ({ row }) => row.original.clientId },
    { header: "Amount", meta: { sortKey: "amount" }, cell: ({ row }) => `${row.original.currency} ${row.original.amount}` },
  ], []);
  const invoiceColumns = useMemo<ColumnDef<Invoice>[]>(() => [
    { header: "Number", meta: { sortKey: "number" }, cell: ({ row }) => row.original.number },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Amount", meta: { sortKey: "amountDue" }, cell: ({ row }) => `${row.original.currency} ${row.original.amountDue}` },
    { header: "Due Date", meta: { sortKey: "dueDate" }, cell: ({ row }) => new Date(row.original.dueDate).toLocaleString() },
  ], []);
  const engagementColumns = useMemo<ColumnDef<Engagement>[]>(() => [
    { header: "Title", meta: { sortKey: "title" }, cell: ({ row }) => row.original.title },
    { header: "Type", meta: { sortKey: "type" }, cell: ({ row }) => row.original.type },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Currency", cell: ({ row }) => row.original.currency },
    { header: "Updated", meta: { sortKey: "updatedAt" }, cell: ({ row }) => new Date(row.original.updatedAt).toLocaleString() },
    { header: "Actions", cell: ({ row }) => <button className="px-2 py-1 border rounded text-xs" onClick={() => void openEngagement(row.original.id)}>View</button> },
  ], []);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <h3 className="font-medium mb-2">New Client</h3>
          <div className="space-y-2">
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newClient.name} onChange={(e) => setNewClient((s) => ({ ...s, name: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Email" value={newClient.email} onChange={(e) => setNewClient((s) => ({ ...s, email: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Phone" value={newClient.phone} onChange={(e) => setNewClient((s) => ({ ...s, phone: e.target.value }))} />
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newClient) }); setNewClient({ name: "", email: "", phone: "" }); await refresh(); }}>Create</button>
          </div>
        </section>
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <h3 className="font-medium mb-2">New Deal</h3>
          <div className="space-y-2">
            <select className="w-full border rounded px-2 py-1 bg-transparent" value={newDeal.clientId} onChange={(e) => setNewDeal((s) => ({ ...s, clientId: e.target.value }))}><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Title" value={newDeal.title} onChange={(e) => setNewDeal((s) => ({ ...s, title: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newDeal.amount} onChange={(e) => setNewDeal((s) => ({ ...s, amount: e.target.value }))} />
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/deals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newDeal, amount: Number(newDeal.amount) }) }); setNewDeal({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" }); await refresh(); }}>Create</button>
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
            <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newInvoice, amountDue: Number(newInvoice.amountDue), dueDate: new Date(newInvoice.dueDate).toISOString() }) }); setNewInvoice({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) }); await refresh(); }}>Create</button>
          </div>
        </section>
      </div>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">New Engagement</h3>
        <p className="text-sm opacity-70 mb-3">Flexible ledger for resale jobs, side businesses, commissions, and informal payouts.</p>
        <div className="grid gap-2 md:grid-cols-4">
          <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Title" value={newEngagement.title} onChange={(e) => setNewEngagement((s) => ({ ...s, title: e.target.value }))} />
          <select className="w-full border rounded px-2 py-1 bg-transparent" value={newEngagement.type} onChange={(e) => setNewEngagement((s) => ({ ...s, type: e.target.value }))}>
            <option value="resale">Resale</option>
            <option value="commission">Commission</option>
            <option value="client_project">Client project</option>
            <option value="side_business">Side business</option>
            <option value="errand">Errand</option>
            <option value="other">Other</option>
          </select>
          <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Currency (required)" value={newEngagement.currency} onChange={(e) => setNewEngagement((s) => ({ ...s, currency: e.target.value.toUpperCase() }))} />
          <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/engagements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newEngagement) }); setNewEngagement({ title: "", type: "resale", currency: "", description: "" }); await refresh(); }}>Create</button>
        </div>
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Engagements</h3>
        <TableFilters search={engagementSearch} onSearchChange={setEngagementSearch} selects={[{ key: "engagementsStatus", label: "Status", value: query.engagementsStatus, onChange: (value) => void setQuery({ engagementsStatus: value, engagementsPage: 1 }), options: [{ label: "All", value: "" }, { label: "Active", value: "active" }, { label: "Settled", value: "settled" }, { label: "Archived", value: "archived" }] }]} />
        <DataTable columns={engagementColumns} data={engagements} meta={engagementsMeta} sortBy={query.engagementsSortBy} order={(query.engagementsOrder as "asc" | "desc") || "desc"} onSortChange={(sortBy, order) => void setQuery({ engagementsSortBy: sortBy, engagementsOrder: order, engagementsPage: 1 })} onPageChange={(page) => void setQuery({ engagementsPage: page })} onPageSizeChange={(pageSize) => void setQuery({ engagementsPageSize: pageSize, engagementsPage: 1 })} />
      </section>

      {engagementDetail ? (
        <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-medium">{engagementDetail.engagement.title}</h3>
              <p className="text-sm opacity-70 capitalize">{engagementDetail.engagement.type} · {engagementDetail.engagement.status} · {engagementDetail.engagement.currency}</p>
            </div>
            <button className="px-2 py-1 border rounded text-xs" onClick={() => setEngagementDetail(null)}>Close</button>
          </div>
          <div className="grid gap-2 md:grid-cols-5 mt-3">
            {[
              ["Gross", engagementDetail.summary.grossIncome],
              ["Expenses", engagementDetail.summary.expenses],
              ["Your profit", engagementDetail.summary.userProfit],
              ["Payables", engagementDetail.summary.payables],
              ["Balance", engagementDetail.summary.remainingBalance],
            ].map(([label, value]) => (
              <div key={label} className="rounded border p-2">
                <p className="text-xs uppercase opacity-60">{label}</p>
                <p className="font-semibold">{engagementDetail.summary.currency} {value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] mt-4">
            <div>
              <h4 className="font-medium mb-2">Ledger</h4>
              <div className="space-y-2">
                {engagementDetail.ledger.length ? engagementDetail.ledger.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-3 rounded border p-2 text-sm">
                    <div>
                      <p className="font-medium capitalize">{entry.entryType.replaceAll("_", " ")} · {entry.label}</p>
                      <p className="text-xs opacity-60">{new Date(entry.occurredAt).toLocaleString()}</p>
                    </div>
                    <p className="font-semibold">{entry.currency} {entry.amount}</p>
                  </div>
                )) : <p className="rounded border p-3 text-sm opacity-70">No ledger entries yet.</p>}
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <h4 className="font-medium mb-2">Add ledger entry</h4>
                <div className="space-y-2">
                  <select className="w-full border rounded px-2 py-1 bg-transparent" value={newLedgerEntry.entryType} onChange={(e) => setNewLedgerEntry((s) => ({ ...s, entryType: e.target.value }))}>
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                    <option value="user_cut">User cut</option>
                    <option value="payable">Payable</option>
                    <option value="payable_paid">Payable paid</option>
                    <option value="receivable">Receivable</option>
                    <option value="refund">Refund</option>
                    <option value="adjustment">Adjustment</option>
                  </select>
                  <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Label" value={newLedgerEntry.label} onChange={(e) => setNewLedgerEntry((s) => ({ ...s, label: e.target.value }))} />
                  <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Amount" value={newLedgerEntry.amount} onChange={(e) => setNewLedgerEntry((s) => ({ ...s, amount: e.target.value }))} />
                  <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Currency" value={newLedgerEntry.currency} onChange={(e) => setNewLedgerEntry((s) => ({ ...s, currency: e.target.value.toUpperCase() }))} />
                  <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi(`/api/engagements/${engagementDetail.engagement.id}/ledger`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...newLedgerEntry, amount: Number(newLedgerEntry.amount) }) }); setNewLedgerEntry({ entryType: "income", label: "", amount: "", currency: engagementDetail.engagement.currency }); await openEngagement(engagementDetail.engagement.id); await refresh(); }}>Add entry</button>
                </div>
              </div>
              <div>
                <h4 className="font-medium mb-2">Participants</h4>
                <div className="space-y-1 text-sm">
                  {engagementDetail.participants.length ? engagementDetail.participants.map((participant) => (
                    <p key={participant.id} className="rounded border px-2 py-1">{participant.name} · {participant.role}</p>
                  )) : <p className="opacity-70">No participants yet.</p>}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Clients</h3>
        <TableFilters search={clientSearch} onSearchChange={setClientSearch} selects={[{ key: "clientsStatus", label: "Status", value: query.clientsStatus, onChange: (value) => void setQuery({ clientsStatus: value, clientsPage: 1 }), options: [{ label: "All", value: "" }, { label: "Active", value: "active" }, { label: "Inactive", value: "inactive" }] }]} />
        <DataTable columns={clientColumns} data={clients} meta={clientsMeta} sortBy={query.clientsSortBy} order={(query.clientsOrder as "asc" | "desc") || "desc"} onSortChange={(sortBy, order) => void setQuery({ clientsSortBy: sortBy, clientsOrder: order, clientsPage: 1 })} onPageChange={(page) => void setQuery({ clientsPage: page })} onPageSizeChange={(pageSize) => void setQuery({ clientsPageSize: pageSize, clientsPage: 1 })} />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Deals</h3>
        <TableFilters search={dealSearch} onSearchChange={setDealSearch} selects={[{ key: "dealsStage", label: "Stage", value: query.dealsStage, onChange: (value) => void setQuery({ dealsStage: value, dealsPage: 1 }), options: [{ label: "All", value: "" }, { label: "Lead", value: "lead" }, { label: "Won", value: "won" }, { label: "Lost", value: "lost" }] }]} />
        <DataTable columns={dealColumns} data={deals} meta={dealsMeta} sortBy={query.dealsSortBy} order={(query.dealsOrder as "asc" | "desc") || "desc"} onSortChange={(sortBy, order) => void setQuery({ dealsSortBy: sortBy, dealsOrder: order, dealsPage: 1 })} onPageChange={(page) => void setQuery({ dealsPage: page })} onPageSizeChange={(pageSize) => void setQuery({ dealsPageSize: pageSize, dealsPage: 1 })} />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Invoices</h3>
        <TableFilters search={invoiceSearch} onSearchChange={setInvoiceSearch} selects={[{ key: "invoicesStatus", label: "Status", value: query.invoicesStatus, onChange: (value) => void setQuery({ invoicesStatus: value, invoicesPage: 1 }), options: [{ label: "All", value: "" }, { label: "Draft", value: "draft" }, { label: "Issued", value: "issued" }, { label: "Overdue", value: "overdue" }, { label: "Paid", value: "paid" }] }]} />
        <DataTable columns={invoiceColumns} data={invoices} meta={invoicesMeta} sortBy={query.invoicesSortBy} order={(query.invoicesOrder as "asc" | "desc") || "desc"} onSortChange={(sortBy, order) => void setQuery({ invoicesSortBy: sortBy, invoicesOrder: order, invoicesPage: 1 })} onPageChange={(page) => void setQuery({ invoicesPage: page })} onPageSizeChange={(pageSize) => void setQuery({ invoicesPageSize: pageSize, invoicesPage: 1 })} />
      </section>
    </div>
  );
}
