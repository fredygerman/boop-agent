"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../components/data-table/data-table";
import { TableFilters } from "../components/data-table/table-filters";
import { fetchApi } from "../lib/api";
import type { TasksSearchParams } from "../lib/search-params/tasks";
import type { TrustedActionsSearchParams } from "../lib/search-params/trusted-actions";

type Task = {
  id: string;
  title: string;
  notes?: string | null;
  status: "open" | "done" | "archived";
  priority: "low" | "medium" | "high";
  dueDate?: string | null;
  createdAt: string;
  updatedAt: string;
};

type TrustedAction = {
  id: string;
  actionType: string;
  category?: string | null;
  resourceType?: string | null;
  scope: Record<string, unknown>;
  createdAt: string;
  lastUsedAt?: string | null;
};

type PagePayload = {
  tasks: { data: Task[]; meta: TableMeta };
  trustedActions: { data: TrustedAction[]; meta: TableMeta };
};

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function TasksPage({
  initialData,
  initialFilters,
  initialTrustedFilters,
}: {
  initialData: PagePayload;
  initialFilters: TasksSearchParams;
  initialTrustedFilters: TrustedActionsSearchParams;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useQueryStates({
    page: parseAsInteger.withDefault(initialFilters.page),
    pageSize: parseAsInteger.withDefault(initialFilters.pageSize),
    search: parseAsString.withDefault(initialFilters.search),
    status: parseAsString.withDefault(initialFilters.status),
    priority: parseAsString.withDefault(initialFilters.priority),
    dueBucket: parseAsString.withDefault(initialFilters.dueBucket),
    sortBy: parseAsString.withDefault(initialFilters.sortBy),
    order: parseAsString.withDefault(initialFilters.order),
    trustedPage: parseAsInteger.withDefault(initialTrustedFilters.trustedPage),
    trustedPageSize: parseAsInteger.withDefault(initialTrustedFilters.trustedPageSize),
    trustedSearch: parseAsString.withDefault(initialTrustedFilters.trustedSearch),
    trustedOrder: parseAsString.withDefault(initialTrustedFilters.trustedOrder),
  }, { history: "push", shallow: false });

  const [form, setForm] = useState({
    title: "",
    notes: "",
    priority: "medium",
    dueDate: "",
  });

  const taskColumns = useMemo<ColumnDef<Task>[]>(() => [
    {
      header: "Task",
      meta: { sortKey: "title" },
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{row.original.title}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{row.original.notes || "No notes"}</p>
        </div>
      ),
    },
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Priority", meta: { sortKey: "priority" }, cell: ({ row }) => row.original.priority },
    { header: "Due", meta: { sortKey: "dueDate" }, cell: ({ row }) => formatDateTime(row.original.dueDate) },
    {
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-2">
          {row.original.status !== "done" ? (
            <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void updateTask(row.original.id, { status: "done" })}>Done</button>
          ) : (
            <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void updateTask(row.original.id, { status: "open" })}>Reopen</button>
          )}
          <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void archiveTask(row.original.id)}>Archive</button>
        </div>
      ),
    },
  ], []);

  const trustedColumns = useMemo<ColumnDef<TrustedAction>[]>(() => [
    {
      header: "Action",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{row.original.actionType}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{row.original.category || "uncategorized"} · {row.original.resourceType || "resource-agnostic"}</p>
        </div>
      ),
    },
    {
      header: "Scope",
      cell: ({ row }) => <code className="text-xs">{JSON.stringify(row.original.scope)}</code>,
    },
    { header: "Created", cell: ({ row }) => formatDateTime(row.original.createdAt) },
    { header: "Last used", cell: ({ row }) => formatDateTime(row.original.lastUsedAt) },
    {
      header: "",
      cell: ({ row }) => (
        <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void revokeTrusted(row.original.id)}>Revoke</button>
      ),
    },
  ], []);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.title.trim()) {
      setError("Task title is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await fetchApi("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          notes: form.notes,
          priority: form.priority,
          dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
        }),
      });
      setForm({ title: "", notes: "", priority: "medium", dueDate: "" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create task");
    } finally {
      setSaving(false);
    }
  }

  async function updateTask(id: string, patch: Record<string, unknown>) {
    setError(null);
    try {
      await fetchApi(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update task");
    }
  }

  async function archiveTask(id: string) {
    setError(null);
    try {
      await fetchApi(`/api/tasks/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive task");
    }
  }

  async function revokeTrusted(id: string) {
    setError(null);
    try {
      await fetchApi(`/api/trusted-actions/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke trusted rule");
    }
  }

  return (
    <div className="space-y-5">
      <section className="ops-panel">
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Tasks</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Work queue + trust controls, all in dashboard.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-soft)]">
          Chat stays focused on conversation and confirmation cards. Task management and trusted rules live here.
        </p>
      </section>

      <div className="grid gap-5 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <section className="ops-panel">
          <h3 className="text-lg font-semibold tracking-[-0.03em]">Create task</h3>
          <form className="mt-4 space-y-3" onSubmit={(event) => void createTask(event)}>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Title
              <input className="px-3 py-2" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Notes
              <textarea className="px-3 py-2 min-h-20" value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                Priority
                <select className="px-3 py-2" value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                Due date
                <input type="datetime-local" className="px-3 py-2" value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} />
              </label>
            </div>
            <button type="submit" disabled={saving} className="button-like">{saving ? "Saving" : "Create task"}</button>
            {error ? <p className="text-xs text-red-500">{error}</p> : null}
          </form>
        </section>

        <section className="ops-panel">
          <h3 className="text-lg font-semibold tracking-[-0.03em]">Tasks table</h3>
          <TableFilters
            search={query.search}
            onSearchChange={(value) => void setQuery({ search: value, page: 1 })}
            selects={[
              {
                key: "status",
                label: "Status",
                value: query.status,
                options: [{ label: "All", value: "" }, { label: "Open", value: "open" }, { label: "Done", value: "done" }, { label: "Archived", value: "archived" }],
                onChange: (value) => void setQuery({ status: value, page: 1 }),
              },
              {
                key: "priority",
                label: "Priority",
                value: query.priority,
                options: [{ label: "All", value: "" }, { label: "Low", value: "low" }, { label: "Medium", value: "medium" }, { label: "High", value: "high" }],
                onChange: (value) => void setQuery({ priority: value, page: 1 }),
              },
              {
                key: "dueBucket",
                label: "Due",
                value: query.dueBucket,
                options: [{ label: "All", value: "" }, { label: "Today", value: "today" }, { label: "Overdue", value: "overdue" }, { label: "Upcoming", value: "upcoming" }, { label: "No due", value: "none" }],
                onChange: (value) => void setQuery({ dueBucket: value, page: 1 }),
              },
            ]}
          />
          <DataTable
            columns={taskColumns}
            data={initialData.tasks.data}
            meta={initialData.tasks.meta}
            sortBy={query.sortBy}
            order={(query.order as "asc" | "desc") ?? "desc"}
            onSortChange={(sortBy, order) => void setQuery({ sortBy, order, page: 1 })}
            onPageChange={(page) => void setQuery({ page })}
            onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
          />
        </section>
      </div>

      <section className="ops-panel">
        <h3 className="text-lg font-semibold tracking-[-0.03em]">Trusted actions</h3>
        <p className="mt-1 text-sm text-[var(--color-muted)]">Rules created from chat confirmation cards with “Always allow.”</p>
        <TableFilters
          search={query.trustedSearch}
          onSearchChange={(value) => void setQuery({ trustedSearch: value, trustedPage: 1 })}
          selects={[]}
        />
        <DataTable
          columns={trustedColumns}
          data={initialData.trustedActions.data}
          meta={initialData.trustedActions.meta}
          sortBy={undefined}
          order={undefined}
          onPageChange={(trustedPage) => void setQuery({ trustedPage })}
          onPageSizeChange={(trustedPageSize) => void setQuery({ trustedPageSize, trustedPage: 1 })}
        />
      </section>
    </div>
  );
}
