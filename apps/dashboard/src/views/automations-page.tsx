"use client";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useDashboardTheme } from "../components/dashboard-theme";
import { DataTable, type TableMeta } from "../components/data-table/data-table";
import { TableFilters } from "../components/data-table/table-filters";
import { fetchApi } from "../lib/api";

type Automation = { id: string; name: string; task: string; schedule: string; timezone: string; enabled: boolean; nextRunAt?: string | null };
type AutomationRun = { id: string; automationId: string; status: string; startedAt: string; completedAt?: string | null };
const emptyMeta: TableMeta = { page: 1, pageSize: 20, total: 0, totalPages: 1 };

export function AutomationsPage() {
  const { isDark } = useDashboardTheme();
  const [query, setQuery] = useQueryStates({
    automationsPage: parseAsInteger.withDefault(1),
    automationsPageSize: parseAsInteger.withDefault(20),
    automationsSortBy: parseAsString.withDefault("createdAt"),
    automationsOrder: parseAsString.withDefault("desc"),
    automationsSearch: parseAsString.withDefault(""),
    automationsEnabled: parseAsString.withDefault(""),
    runsPage: parseAsInteger.withDefault(1),
    runsPageSize: parseAsInteger.withDefault(20),
    runsSortBy: parseAsString.withDefault("startedAt"),
    runsOrder: parseAsString.withDefault("desc"),
    runsSearch: parseAsString.withDefault(""),
    runsStatus: parseAsString.withDefault(""),
  });
  const [autoSearchInput, setAutoSearchInput] = useState(query.automationsSearch);
  const [runSearchInput, setRunSearchInput] = useState(query.runsSearch);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [autoMeta, setAutoMeta] = useState<TableMeta>(emptyMeta);
  const [runMeta, setRunMeta] = useState<TableMeta>(emptyMeta);
  const [newAuto, setNewAuto] = useState({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" });

  useEffect(() => setAutoSearchInput(query.automationsSearch), [query.automationsSearch]);
  useEffect(() => setRunSearchInput(query.runsSearch), [query.runsSearch]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (autoSearchInput !== query.automationsSearch) void setQuery({ automationsSearch: autoSearchInput, automationsPage: 1 });
    }, 350);
    return () => clearTimeout(t);
  }, [autoSearchInput, query.automationsSearch, setQuery]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (runSearchInput !== query.runsSearch) void setQuery({ runsSearch: runSearchInput, runsPage: 1 });
    }, 350);
    return () => clearTimeout(t);
  }, [runSearchInput, query.runsSearch, setQuery]);

  async function load() {
    const params = new URLSearchParams({
      automationsPage: String(query.automationsPage),
      automationsPageSize: String(query.automationsPageSize),
      automationsSortBy: query.automationsSortBy,
      automationsOrder: query.automationsOrder,
      runsPage: String(query.runsPage),
      runsPageSize: String(query.runsPageSize),
      runsSortBy: query.runsSortBy,
      runsOrder: query.runsOrder,
    });
    if (query.automationsSearch) params.set("automationsSearch", query.automationsSearch);
    if (query.automationsEnabled) params.set("automationsEnabled", query.automationsEnabled);
    if (query.runsSearch) params.set("runsSearch", query.runsSearch);
    if (query.runsStatus) params.set("runsStatus", query.runsStatus);
    const data = await fetchApi<{ automations: { data: Automation[]; meta: TableMeta }; runs: { data: AutomationRun[]; meta: TableMeta } }>(`/api/page/automations?${params.toString()}`);
    setAutomations(data.automations.data ?? []);
    setRuns(data.runs.data ?? []);
    setAutoMeta(data.automations.meta ?? emptyMeta);
    setRunMeta(data.runs.meta ?? emptyMeta);
  }

  useEffect(() => { void load(); }, [
    query.automationsPage, query.automationsPageSize, query.automationsSortBy, query.automationsOrder, query.automationsSearch, query.automationsEnabled,
    query.runsPage, query.runsPageSize, query.runsSortBy, query.runsOrder, query.runsSearch, query.runsStatus,
  ]);

  const automationColumns = useMemo<ColumnDef<Automation>[]>(() => [
    { header: "Name", meta: { sortKey: "name" }, cell: ({ row }) => row.original.name },
    { header: "Schedule", cell: ({ row }) => `${row.original.schedule} (${row.original.timezone})` },
    { header: "Task", cell: ({ row }) => <span className="line-clamp-2">{row.original.task}</span> },
    { header: "Enabled", meta: { sortKey: "enabled" }, cell: ({ row }) => (row.original.enabled ? "Yes" : "No") },
    { header: "Next Run", meta: { sortKey: "nextRunAt" }, cell: ({ row }) => row.original.nextRunAt ? new Date(row.original.nextRunAt).toLocaleString() : "-" },
    {
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-1">
          <button className="px-2 py-0.5 border rounded text-xs" onClick={async () => { await fetchApi(`/api/automations/${row.original.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !row.original.enabled }) }); await load(); }}>
            {row.original.enabled ? "Disable" : "Enable"}
          </button>
          <button className="px-2 py-0.5 border rounded text-xs" onClick={async () => { await fetchApi(`/api/automations/${row.original.id}`, { method: "DELETE" }); await load(); }}>
            Delete
          </button>
        </div>
      ),
    },
  ], []);

  const runColumns = useMemo<ColumnDef<AutomationRun>[]>(() => [
    { header: "Status", meta: { sortKey: "status" }, cell: ({ row }) => row.original.status },
    { header: "Automation", meta: { sortKey: "automationId" }, cell: ({ row }) => row.original.automationId },
    { header: "Started", meta: { sortKey: "startedAt" }, cell: ({ row }) => new Date(row.original.startedAt).toLocaleString() },
    { header: "Completed", meta: { sortKey: "completedAt" }, cell: ({ row }) => row.original.completedAt ? new Date(row.original.completedAt).toLocaleString() : "-" },
  ], []);

  return (
    <div className="grid grid-cols-1 gap-4">
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h2 className="font-medium mb-2">Create Automation</h2>
        <div className="space-y-2 max-w-2xl">
          <input className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Name" value={newAuto.name} onChange={(e) => setNewAuto((s) => ({ ...s, name: e.target.value }))} />
          <textarea className="w-full border rounded px-2 py-1 bg-transparent" placeholder="Task" value={newAuto.task} onChange={(e) => setNewAuto((s) => ({ ...s, task: e.target.value }))} />
          <div className="grid grid-cols-2 gap-2">
            <input className="w-full border rounded px-2 py-1 bg-transparent" value={newAuto.schedule} onChange={(e) => setNewAuto((s) => ({ ...s, schedule: e.target.value }))} />
            <input className="w-full border rounded px-2 py-1 bg-transparent" value={newAuto.timezone} onChange={(e) => setNewAuto((s) => ({ ...s, timezone: e.target.value }))} />
          </div>
          <button className="px-3 py-1 border rounded" onClick={async () => { await fetchApi("/api/automations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newAuto) }); setNewAuto({ name: "", task: "", schedule: "0 9 * * *", timezone: "UTC" }); await load(); }}>Create</button>
        </div>
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Automations</h3>
        <TableFilters
          search={autoSearchInput}
          onSearchChange={setAutoSearchInput}
          selects={[{
            key: "automationsEnabled",
            label: "Enabled",
            value: query.automationsEnabled,
            onChange: (value) => void setQuery({ automationsEnabled: value, automationsPage: 1 }),
            options: [{ label: "All", value: "" }, { label: "Enabled", value: "true" }, { label: "Disabled", value: "false" }],
          }]}
        />
        <DataTable
          columns={automationColumns}
          data={automations}
          meta={autoMeta}
          sortBy={query.automationsSortBy}
          order={(query.automationsOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ automationsSortBy: sortBy, automationsOrder: order, automationsPage: 1 })}
          onPageChange={(page) => void setQuery({ automationsPage: page })}
          onPageSizeChange={(pageSize) => void setQuery({ automationsPageSize: pageSize, automationsPage: 1 })}
        />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Recent Runs</h3>
        <TableFilters
          search={runSearchInput}
          onSearchChange={setRunSearchInput}
          selects={[{
            key: "runsStatus",
            label: "Status",
            value: query.runsStatus,
            onChange: (value) => void setQuery({ runsStatus: value, runsPage: 1 }),
            options: [{ label: "All", value: "" }, { label: "Running", value: "running" }, { label: "Completed", value: "completed" }, { label: "Failed", value: "failed" }],
          }]}
        />
        <DataTable
          columns={runColumns}
          data={runs}
          meta={runMeta}
          sortBy={query.runsSortBy}
          order={(query.runsOrder as "asc" | "desc") || "desc"}
          onSortChange={(sortBy, order) => void setQuery({ runsSortBy: sortBy, runsOrder: order, runsPage: 1 })}
          onPageChange={(page) => void setQuery({ runsPage: page })}
          onPageSizeChange={(pageSize) => void setQuery({ runsPageSize: pageSize, runsPage: 1 })}
        />
      </section>
    </div>
  );
}
