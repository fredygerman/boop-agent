import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../data-table/data-table.js";
import { TableFilters } from "../data-table/table-filters.js";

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
    },
    { history: "push" },
  );

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [remMeta, setRemMeta] = useState<TableMeta>(emptyMeta);
  const [appMeta, setAppMeta] = useState<TableMeta>(emptyMeta);

  async function load() {
    const params = new URLSearchParams();
    params.set("page", String(query.page));
    params.set("pageSize", String(query.pageSize));
    if (query.status) params.set("status", query.status);
    if (query.approvalStatus) params.set("approvalStatus", query.approvalStatus);
    if (query.consumed) params.set("consumed", query.consumed);
    if (query.search) params.set("search", query.search);
    const res = await fetch(`/api/payments/reminders?${params.toString()}`);
    const payload = await res.json();
    setReminders(payload.reminders?.data ?? []);
    setApprovals(payload.approvals?.data ?? []);
    setRemMeta(payload.reminders?.meta ?? emptyMeta);
    setAppMeta(payload.approvals?.meta ?? emptyMeta);
  }

  useEffect(() => {
    void load();
  }, [query.page, query.pageSize, query.status, query.approvalStatus, query.consumed, query.search]);

  async function resolveApproval(id: string, approved: boolean) {
    await fetch(`/api/approvals/${id}/${approved ? "approve" : "reject"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: "dashboard-user" }),
    });
    await load();
  }

  const reminderColumns = useMemo<ColumnDef<Reminder>[]>(() => [
    { header: "Status", cell: ({ row }) => row.original.status },
    { header: "Type", cell: ({ row }) => row.original.reminderType },
    { header: "Invoice", cell: ({ row }) => row.original.invoiceId },
    { header: "Channel", cell: ({ row }) => row.original.channel },
    {
      header: "Delivery",
      cell: ({ row }) => row.original.providerStatus || row.original.lastError || "pending",
    },
    { header: "Created", cell: ({ row }) => new Date(row.original.createdAt).toLocaleString() },
  ], []);

  const approvalColumns = useMemo<ColumnDef<Approval>[]>(() => [
    { header: "Action", cell: ({ row }) => row.original.actionType },
    { header: "Resource", cell: ({ row }) => row.original.resourceId },
    { header: "Status", cell: ({ row }) => row.original.status },
    { header: "Approved By", cell: ({ row }) => row.original.approvedBy || "-" },
    {
      header: "Consumed",
      cell: ({ row }) =>
        row.original.consumedAt
          ? `Yes (${row.original.consumedBy || "worker"})`
          : "No",
    },
    {
      header: "Actions",
      cell: ({ row }) =>
        row.original.status === "pending" ? (
          <div className="flex gap-1">
            <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, true)}>Approve</button>
            <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, false)}>Reject</button>
          </div>
        ) : (
          <span className="text-xs opacity-70">Resolved</span>
        ),
    },
  ], []);

  return (
    <div className="grid grid-cols-1 gap-4">
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Reminders</h3>
        <TableFilters
          search={query.search}
          onSearchChange={(value) => void setQuery({ search: value, page: 1 })}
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
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Approvals</h3>
        <TableFilters
          search={query.search}
          onSearchChange={(value) => void setQuery({ search: value, page: 1 })}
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
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>
    </div>
  );
}
