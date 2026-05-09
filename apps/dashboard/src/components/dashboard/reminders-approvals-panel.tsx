"use client";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../data-table/data-table";
import { TableFilters } from "../data-table/table-filters";
import { fetchApi } from "../../lib/api";

type Reminder = {
  id: string;
  status: string;
  reminderType: string;
  channel: string;
  invoiceId: string;
  providerStatus: string | null;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
};

type Approval = {
  id: string;
  actionType: string;
  resourceId: string;
  status: string;
  approvedBy: string | null;
  consumedAt: string | null;
  consumedBy: string | null;
  createdAt: string;
};

type InvoiceLite = { id: string; number: string; status: string };

const emptyMeta: TableMeta = { page: 1, pageSize: 20, total: 0, totalPages: 1 };

export function RemindersApprovalsPanel({ isDark }: { isDark: boolean }) {
  const [query, setQuery] = useQueryStates(
    {
      page: parseAsInteger.withDefault(1),
      pageSize: parseAsInteger.withDefault(20),
      status: parseAsString.withDefault(""),
      approvalStatus: parseAsString.withDefault(""),
      consumed: parseAsString.withDefault(""),
      search: parseAsString.withDefault(""),
      remindersSortBy: parseAsString.withDefault("createdAt"),
      remindersOrder: parseAsString.withDefault("desc"),
      approvalsSortBy: parseAsString.withDefault("createdAt"),
      approvalsOrder: parseAsString.withDefault("desc"),
    },
    { history: "push" },
  );

  const [searchInput, setSearchInput] = useState(query.search);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [invoices, setInvoices] = useState<InvoiceLite[]>([]);
  const [remMeta, setRemMeta] = useState<TableMeta>(emptyMeta);
  const [appMeta, setAppMeta] = useState<TableMeta>(emptyMeta);
  const [scheduleForm, setScheduleForm] = useState({ invoiceId: "", cadence: "0 9 * * *", timezone: "UTC", requireApproval: true });

  useEffect(() => {
    setSearchInput(query.search);
  }, [query.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== query.search) {
        void setQuery({ search: searchInput, page: 1 });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, query.search]);

  async function load() {
    const params = new URLSearchParams();
    params.set("page", String(query.page));
    params.set("pageSize", String(query.pageSize));
    if (query.status) params.set("status", query.status);
    if (query.approvalStatus) params.set("approvalStatus", query.approvalStatus);
    if (query.consumed) params.set("consumed", query.consumed);
    if (query.search) params.set("search", query.search);
    params.set("remindersSortBy", query.remindersSortBy);
    params.set("remindersOrder", query.remindersOrder);
    params.set("approvalsSortBy", query.approvalsSortBy);
    params.set("approvalsOrder", query.approvalsOrder);

    const body = await fetchApi<{ invoices: InvoiceLite[]; reminders: { data: Reminder[]; meta: TableMeta }; approvals: { data: Approval[]; meta: TableMeta } }>(`/api/page/reminders?${params.toString()}`);
    setInvoices(body.invoices ?? []);
    setReminders(body.reminders?.data ?? []);
    setApprovals(body.approvals?.data ?? []);
    setRemMeta(body.reminders?.meta ?? emptyMeta);
    setAppMeta(body.approvals?.meta ?? emptyMeta);
  }

  useEffect(() => {
    void load();
  }, [query.page, query.pageSize, query.status, query.approvalStatus, query.consumed, query.search, query.remindersSortBy, query.remindersOrder, query.approvalsSortBy, query.approvalsOrder]);

  async function resolveApproval(id: string, approved: boolean) {
    await fetchApi(`/api/approvals/${id}/${approved ? "approve" : "reject"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: "dashboard-user" }),
    });
    await load();
  }

  async function scheduleReminder() {
    if (!scheduleForm.invoiceId) return;
    await fetchApi(`/api/invoices/${scheduleForm.invoiceId}/schedule-reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadence: scheduleForm.cadence, timezone: scheduleForm.timezone, requireApproval: scheduleForm.requireApproval }),
    });
    await load();
  }

  const reminderColumns = useMemo<ColumnDef<Reminder>[]>(() => [
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Type", meta: { sortKey: "reminderType" }, cell: ({ row }) => row.original.reminderType },
    { header: "Invoice", meta: { sortKey: "invoiceId" }, cell: ({ row }) => row.original.invoiceId },
    { header: "Channel", meta: { sortKey: "channel" }, cell: ({ row }) => row.original.channel },
    {
      header: "Delivery",
      cell: ({ row }) => row.original.providerStatus || row.original.lastError || "pending",
    },
    { header: "Created", meta: { sortKey: "createdAt" }, cell: ({ row }) => new Date(row.original.createdAt).toLocaleString() },
  ], []);

  const approvalColumns = useMemo<ColumnDef<Approval>[]>(() => [
    { header: "Action", meta: { sortKey: "actionType" }, cell: ({ row }) => row.original.actionType },
    { header: "Resource", meta: { sortKey: "resourceId" }, cell: ({ row }) => row.original.resourceId },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Approved By", meta: { sortKey: "approvedBy" }, cell: ({ row }) => row.original.approvedBy || "-" },
    {
      header: "Consumed",
      meta: { sortKey: "consumedAt" },
      cell: ({ row }) => row.original.consumedAt ? `Yes (${row.original.consumedBy || "worker"})` : "No",
    },
    {
      header: "Actions",
      cell: ({ row }) =>
        row.original.status === "pending" ? (
          <div className="flex gap-1">
            <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, true)}>Approve</button>
            <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, false)}>Reject</button>
          </div>
        ) : <span className="text-xs opacity-70">Resolved</span>,
    },
  ], []);

  return (
    <div className="grid grid-cols-1 gap-4">
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Schedule Reminder</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-4">
          <select className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.invoiceId} onChange={(e) => setScheduleForm((s) => ({ ...s, invoiceId: e.target.value }))}>
            <option value="">Select Invoice</option>
            {invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.number} ({invoice.status})</option>)}
          </select>
          <input className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.cadence} onChange={(e) => setScheduleForm((s) => ({ ...s, cadence: e.target.value }))} />
          <input className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.timezone} onChange={(e) => setScheduleForm((s) => ({ ...s, timezone: e.target.value }))} />
          <button className="px-3 py-1 border rounded" onClick={() => void scheduleReminder()}>Create Schedule</button>
        </div>

        <h3 className="font-medium mb-2">Reminders</h3>
        <TableFilters
          search={searchInput}
          onSearchChange={setSearchInput}
          selects={[
            {
              key: "status",
              label: "Reminder Status",
              value: query.status,
              onChange: (value) => void setQuery({ status: value, page: 1 }),
              options: [
                { label: "All", value: "" },
                { label: "Queued", value: "queued" },
                { label: "Awaiting Approval", value: "awaiting_approval" },
                { label: "Sent", value: "sent" },
                { label: "Failed", value: "failed" },
                { label: "Cancelled", value: "cancelled" },
              ],
            },
          ]}
        />
        <DataTable
          columns={reminderColumns}
          data={reminders}
          meta={remMeta}
          sortBy={query.remindersSortBy}
          order={(query.remindersOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ remindersSortBy: sortBy, remindersOrder: order, page: 1 })}
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Approvals</h3>
        <TableFilters
          search={searchInput}
          onSearchChange={setSearchInput}
          selects={[
            {
              key: "approvalStatus",
              label: "Approval Status",
              value: query.approvalStatus,
              onChange: (value) => void setQuery({ approvalStatus: value, page: 1 }),
              options: [
                { label: "All", value: "" },
                { label: "Pending", value: "pending" },
                { label: "Approved", value: "approved" },
                { label: "Rejected", value: "rejected" },
              ],
            },
            {
              key: "consumed",
              label: "Consumed",
              value: query.consumed,
              onChange: (value) => void setQuery({ consumed: value, page: 1 }),
              options: [
                { label: "All", value: "" },
                { label: "Consumed", value: "yes" },
                { label: "Not Consumed", value: "no" },
              ],
            },
          ]}
        />
        <DataTable
          columns={approvalColumns}
          data={approvals}
          meta={appMeta}
          sortBy={query.approvalsSortBy}
          order={(query.approvalsOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ approvalsSortBy: sortBy, approvalsOrder: order, page: 1 })}
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>
    </div>
  );
}
