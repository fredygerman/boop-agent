"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../components/data-table/data-table";
import { TableFilters } from "../components/data-table/table-filters";
import { fetchApi } from "../lib/api";
import type { TrustedActionsSearchParams } from "../lib/search-params/trusted-actions";

type TrustedAction = {
  id: string;
  actionType: string;
  category?: string | null;
  resourceType?: string | null;
  scope: Record<string, unknown>;
  createdAt: string;
  lastUsedAt?: string | null;
};

function scopeChip(scope: Record<string, unknown>) {
  const domain = typeof scope.domain === "string" ? scope.domain : null;
  const service = typeof scope.service === "string" ? scope.service : null;
  const entityId = typeof scope.entityId === "string" ? scope.entityId : null;
  return { domain, service, entityId };
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function TrustedActionsPage({ initialData, initialFilters }: {
  initialData: { data: TrustedAction[]; meta: TableMeta };
  initialFilters: TrustedActionsSearchParams;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useQueryStates({
    trustedPage: parseAsInteger.withDefault(initialFilters.trustedPage),
    trustedPageSize: parseAsInteger.withDefault(initialFilters.trustedPageSize),
    trustedSearch: parseAsString.withDefault(initialFilters.trustedSearch),
    trustedActionType: parseAsString.withDefault(initialFilters.trustedActionType),
    trustedOrder: parseAsString.withDefault(initialFilters.trustedOrder),
  }, { history: "push", shallow: false });

  function renderActionLabel(actionType: string) {
    if (actionType === "home_assistant_service") return "Home Assistant action";
    return actionType.replaceAll("_", " ");
  }

  const columns = useMemo<ColumnDef<TrustedAction>[]>(() => [
    {
      header: "Action",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{renderActionLabel(row.original.actionType)}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.original.actionType}</p>
        </div>
      ),
    },
    { header: "Category", cell: ({ row }) => row.original.category || "-" },
    { header: "Resource", cell: ({ row }) => row.original.resourceType || "-" },
    {
      header: "Scope",
      cell: ({ row }) => {
        const chip = scopeChip(row.original.scope);
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap gap-1">
              {chip.domain ? <span className="rounded-full border bg-[#eef5ff] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#35588a]">{chip.domain}</span> : null}
              {chip.service ? <span className="rounded-full border bg-[#f0f8ef] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[#2f6a3f]">{chip.service}</span> : null}
              {chip.entityId ? <span className="rounded-full border bg-[#f8f0ea] px-2 py-0.5 text-[10px] text-[#7b5131]">{chip.entityId}</span> : null}
            </div>
            <code className="text-xs text-[var(--color-muted)]">{JSON.stringify(row.original.scope)}</code>
          </div>
        );
      },
    },
    { header: "Created", cell: ({ row }) => formatDateTime(row.original.createdAt) },
    { header: "Last used", cell: ({ row }) => formatDateTime(row.original.lastUsedAt) },
    {
      header: "",
      cell: ({ row }) => (
        <button type="button" className="px-2 py-1 border rounded text-xs" onClick={() => void revoke(row.original.id)}>Revoke</button>
      ),
    },
  ], []);

  async function revoke(id: string) {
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
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Trusted actions</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Manage no-confirmation rules</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-soft)]">
          These rules are created from chat confirmations when you choose “Always allow.” Revoke anytime.
        </p>
      </section>

      <section className="ops-panel">
        <TableFilters
          search={query.trustedSearch}
          onSearchChange={(value) => void setQuery({ trustedSearch: value, trustedPage: 1 })}
          selects={[
            {
              key: "trustedActionType",
              label: "Type",
              value: query.trustedActionType,
              options: [
                { label: "All", value: "" },
                { label: "Home Assistant", value: "home_assistant_service" },
              ],
              onChange: (value) => void setQuery({ trustedActionType: value, trustedPage: 1 }),
            },
          ]}
        />
        <DataTable
          columns={columns}
          data={initialData.data}
          meta={initialData.meta}
          onPageChange={(trustedPage) => void setQuery({ trustedPage })}
          onPageSizeChange={(trustedPageSize) => void setQuery({ trustedPageSize, trustedPage: 1 })}
        />
        {initialData.data.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-[var(--color-border)] bg-white/[0.02] p-3 text-xs text-[var(--color-muted)]">
            No trusted actions found for current filters. Approve an action with “Always allow” in chat to create one.
          </div>
        ) : null}
        {error ? <p className="text-xs text-red-500">{error}</p> : null}
      </section>
    </div>
  );
}
