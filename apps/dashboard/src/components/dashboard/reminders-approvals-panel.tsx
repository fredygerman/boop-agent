"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../data-table/data-table";
import { TableFilters } from "../data-table/table-filters";
import { fetchApi } from "../../lib/api";
import type { RemindersSearchParams } from "../../lib/search-params/reminders";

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

type RemindersPayload = {
  invoices: InvoiceLite[];
  reminders: { data: Reminder[]; meta: TableMeta };
  approvals: { data: Approval[]; meta: TableMeta };
};

export function RemindersApprovalsPanel({
  initialData,
  initialFilters,
}: {
  initialData: RemindersPayload;
  initialFilters: RemindersSearchParams;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [scheduleForm, setScheduleForm] = useState({ invoiceId: "", cadence: "0 9 * * *", timezone: "UTC", requireApproval: true });
  const [query, setQuery] = useQueryStates(
    {
      page: parseAsInteger.withDefault(initialFilters.page),
      pageSize: parseAsInteger.withDefault(initialFilters.pageSize),
      status: parseAsString.withDefault(initialFilters.status),
      approvalStatus: parseAsString.withDefault(initialFilters.approvalStatus),
      consumed: parseAsString.withDefault(initialFilters.consumed),
      search: parseAsString.withDefault(initialFilters.search),
      remindersSortBy: parseAsString.withDefault(initialFilters.remindersSortBy),
      remindersOrder: parseAsString.withDefault(initialFilters.remindersOrder),
      approvalsSortBy: parseAsString.withDefault(initialFilters.approvalsSortBy),
      approvalsOrder: parseAsString.withDefault(initialFilters.approvalsOrder),
    },
    { history: "push", shallow: false },
  );

  const reminderColumns = useMemo<ColumnDef<Reminder>[]>(() => [
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Type", meta: { sortKey: "reminderType" }, cell: ({ row }) => row.original.reminderType },
    { header: "Legacy Invoice", meta: { sortKey: "invoiceId" }, cell: ({ row }) => row.original.invoiceId },
    { header: "Channel", meta: { sortKey: "channel" }, cell: ({ row }) => row.original.channel },
    { header: "Delivery", cell: ({ row }) => row.original.providerStatus || row.original.lastError || "pending" },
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
      cell: ({ row }) => row.original.status === "pending" ? (
        <div className="flex gap-1">
          <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, true)}>Approve</button>
          <button className="px-2 py-0.5 border rounded text-xs" onClick={() => void resolveApproval(row.original.id, false)}>Reject</button>
        </div>
      ) : <span className="text-xs opacity-70">Resolved</span>,
    },
  ], []);

  async function resolveApproval(id: string, approved: boolean) {
    setError(null);
    try {
      await fetchApi(`/api/approvals/${id}/${approved ? "approve" : "reject"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: "dashboard-user" }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve approval");
    }
  }

  async function scheduleReminder() {
    if (!scheduleForm.invoiceId) return;
    setError(null);
    try {
      await fetchApi(`/api/invoices/${scheduleForm.invoiceId}/schedule-reminders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cadence: scheduleForm.cadence, timezone: scheduleForm.timezone, requireApproval: scheduleForm.requireApproval }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create schedule");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {error ? <p className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p> : null}

      <section className="ops-panel">
        <h3 className="font-medium mb-2">Scheduled automations</h3>
        <p className="mb-3 text-sm text-[var(--color-muted)]">Create or tune invoice-linked legacy schedules while the dashboard transitions to general reminder workflows.</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <select className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.invoiceId} onChange={(e) => setScheduleForm((s) => ({ ...s, invoiceId: e.target.value }))}>
            <option value="">Select Legacy Invoice</option>
            {initialData.invoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.number} ({invoice.status})</option>)}
          </select>
          <input className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.cadence} onChange={(e) => setScheduleForm((s) => ({ ...s, cadence: e.target.value }))} />
          <input className="border rounded px-2 py-1 bg-transparent" value={scheduleForm.timezone} onChange={(e) => setScheduleForm((s) => ({ ...s, timezone: e.target.value }))} />
          <button className="px-3 py-1 border rounded" onClick={() => void scheduleReminder()}>Create Schedule</button>
        </div>
      </section>

      <section className="ops-panel">
        <h3 className="font-medium mb-2">General reminders</h3>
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
          data={initialData.reminders.data}
          meta={initialData.reminders.meta}
          sortBy={query.remindersSortBy}
          order={(query.remindersOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ remindersSortBy: sortBy, remindersOrder: order, page: 1 })}
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>

      <section className="ops-panel">
        <h3 className="font-medium mb-2">Proposal approvals</h3>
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
          data={initialData.approvals.data}
          meta={initialData.approvals.meta}
          sortBy={query.approvalsSortBy}
          order={(query.approvalsOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ approvalsSortBy: sortBy, approvalsOrder: order, page: 1 })}
          onPageChange={(page) => void setQuery({ page })}
          onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
        />
      </section>

      <section className="ops-panel">
        <details>
          <summary className="cursor-pointer text-sm font-medium">Legacy payment reminders</summary>
          <p className="mt-2 text-sm text-[var(--color-muted)]">This section stays available while we phase out invoice-first reminder workflows.</p>
          <div className="mt-2 text-xs text-[var(--color-muted)]">Legacy invoice references are visible in the reminders table above under "Legacy Invoice".</div>
        </details>
      </section>
    </div>
  );
}
