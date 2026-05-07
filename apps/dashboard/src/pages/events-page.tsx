import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useOutletContext } from "react-router-dom";
import { DataTable, type TableMeta } from "../components/data-table/data-table.js";
import { TableFilters } from "../components/data-table/table-filters.js";
import { fetchApi } from "../lib/api.js";

type EventRow = { id: string; source: string; title: string; detail: string; at: string };
const emptyMeta: TableMeta = { page: 1, pageSize: 20, total: 0, totalPages: 1 };

export function EventsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [query, setQuery] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    pageSize: parseAsInteger.withDefault(20),
    sortBy: parseAsString.withDefault("at"),
    order: parseAsString.withDefault("desc"),
    search: parseAsString.withDefault(""),
    source: parseAsString.withDefault(""),
  });
  const [searchInput, setSearchInput] = useState(query.search);
  const [rows, setRows] = useState<EventRow[]>([]);
  const [meta, setMeta] = useState<TableMeta>(emptyMeta);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => setSearchInput(query.search), [query.search]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== query.search) void setQuery({ search: searchInput, page: 1 });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, query.search, setQuery]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("page", String(query.page));
        params.set("pageSize", String(query.pageSize));
        params.set("sortBy", query.sortBy);
        params.set("order", query.order);
        if (query.search) params.set("search", query.search);
        if (query.source) params.set("source", query.source);
        const payload = await fetchApi<{ data: EventRow[]; meta: TableMeta }>(`/api/events?${params.toString()}`);
        if (cancelled) return;
        setRows(payload.data ?? []);
        setMeta(payload.meta ?? emptyMeta);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load events");
        setRows([]);
        setMeta(emptyMeta);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [query.page, query.pageSize, query.sortBy, query.order, query.search, query.source]);

  const columns = useMemo<ColumnDef<EventRow>[]>(() => [
    { header: "When", meta: { sortKey: "at" }, cell: ({ row }) => new Date(row.original.at).toLocaleString() },
    { header: "Source", meta: { sortKey: "source" }, cell: ({ row }) => row.original.source },
    { header: "Title", cell: ({ row }) => row.original.title },
    { header: "Detail", cell: ({ row }) => <span className="line-clamp-2">{row.original.detail}</span> },
  ], []);

  return (
    <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
      <h2 className="font-medium mb-3">Events Timeline</h2>
      <TableFilters
        search={searchInput}
        onSearchChange={setSearchInput}
        selects={[
          {
            key: "source",
            label: "Source",
            value: query.source,
            onChange: (value) => void setQuery({ source: value, page: 1 }),
            options: [
              { label: "All", value: "" },
              { label: "Message", value: "message" },
              { label: "Agent Log", value: "agent_log" },
              { label: "Automation", value: "automation_run" },
              { label: "Invoice", value: "invoice" },
              { label: "Reminder", value: "reminder" },
              { label: "Approval", value: "approval" },
            ],
          },
        ]}
      />
      {error ? <div className="text-sm text-rose-500 mb-2">{error}</div> : null}
      {loading ? <div className="text-sm opacity-70 mb-2">Loading…</div> : null}
      <DataTable
        columns={columns}
        data={rows}
        meta={meta}
        sortBy={query.sortBy}
        order={(query.order as "asc" | "desc") || "desc"}
        onSortChange={(sortBy, order) => void setQuery({ sortBy, order, page: 1 })}
        onPageChange={(page) => void setQuery({ page })}
        onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
      />
    </section>
  );
}
