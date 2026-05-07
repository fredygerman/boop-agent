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
  });
  const [clientSearch, setClientSearch] = useState(query.clientsSearch);
  const [dealSearch, setDealSearch] = useState(query.dealsSearch);
  const [invoiceSearch, setInvoiceSearch] = useState(query.invoicesSearch);
  const [clients, setClients] = useState<Client[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clientsMeta, setClientsMeta] = useState<TableMeta>(emptyMeta);
  const [dealsMeta, setDealsMeta] = useState<TableMeta>(emptyMeta);
  const [invoicesMeta, setInvoicesMeta] = useState<TableMeta>(emptyMeta);
  const [newClient, setNewClient] = useState({ name: "", email: "", phone: "" });
  const [newDeal, setNewDeal] = useState({ clientId: "", title: "", stage: "lead", amount: "0", currency: "USD" });
  const [newInvoice, setNewInvoice] = useState({ clientId: "", dealId: "", number: "", amountDue: "0", currency: "USD", dueDate: new Date().toISOString().slice(0, 16) });

  useEffect(() => setClientSearch(query.clientsSearch), [query.clientsSearch]);
  useEffect(() => setDealSearch(query.dealsSearch), [query.dealsSearch]);
  useEffect(() => setInvoiceSearch(query.invoicesSearch), [query.invoicesSearch]);
  useEffect(() => { const t = setTimeout(() => { if (clientSearch !== query.clientsSearch) void setQuery({ clientsSearch: clientSearch, clientsPage: 1 }); }, 350); return () => clearTimeout(t); }, [clientSearch, query.clientsSearch, setQuery]);
  useEffect(() => { const t = setTimeout(() => { if (dealSearch !== query.dealsSearch) void setQuery({ dealsSearch: dealSearch, dealsPage: 1 }); }, 350); return () => clearTimeout(t); }, [dealSearch, query.dealsSearch, setQuery]);
  useEffect(() => { const t = setTimeout(() => { if (invoiceSearch !== query.invoicesSearch) void setQuery({ invoicesSearch: invoiceSearch, invoicesPage: 1 }); }, 350); return () => clearTimeout(t); }, [invoiceSearch, query.invoicesSearch, setQuery]);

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
    });
    if (query.clientsSearch) params.set("clientsSearch", query.clientsSearch);
    if (query.clientsStatus) params.set("clientsStatus", query.clientsStatus);
    if (query.dealsSearch) params.set("dealsSearch", query.dealsSearch);
    if (query.dealsStage) params.set("dealsStage", query.dealsStage);
    if (query.invoicesSearch) params.set("invoicesSearch", query.invoicesSearch);
    if (query.invoicesStatus) params.set("invoicesStatus", query.invoicesStatus);
    const data = await fetchApi<{ clients: { data: Client[]; meta: TableMeta }; deals: { data: Deal[]; meta: TableMeta }; invoices: { data: Invoice[]; meta: TableMeta } }>(`/api/page/finance?${params.toString()}`);
    setClients(data.clients.data ?? []);
    setDeals(data.deals.data ?? []);
    setInvoices(data.invoices.data ?? []);
    setClientsMeta(data.clients.meta ?? emptyMeta);
    setDealsMeta(data.deals.meta ?? emptyMeta);
    setInvoicesMeta(data.invoices.meta ?? emptyMeta);
  }

  useEffect(() => { void refresh(); }, [
    query.clientsPage, query.clientsPageSize, query.clientsSortBy, query.clientsOrder, query.clientsSearch, query.clientsStatus,
    query.dealsPage, query.dealsPageSize, query.dealsSortBy, query.dealsOrder, query.dealsSearch, query.dealsStage,
    query.invoicesPage, query.invoicesPageSize, query.invoicesSortBy, query.invoicesOrder, query.invoicesSearch, query.invoicesStatus,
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
