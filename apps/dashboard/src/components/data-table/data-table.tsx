"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";

export type TableMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export function DataTable<TData>({
  columns,
  data,
  meta,
  sortBy,
  order,
  onSortChange,
  onPageChange,
  onPageSizeChange,
  className,
}: {
  columns: ColumnDef<TData>[];
  data: TData[];
  meta: TableMeta;
  sortBy?: string;
  order?: "asc" | "desc";
  onSortChange?: (sortBy: string, order: "asc" | "desc") => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  className?: string;
}) {
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
  });

  return (
    <div className={className}>
      <div className="table-shell overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b">
                {headerGroup.headers.map((header) => {
                  const metaSortKey = (header.column.columnDef.meta as any)?.sortKey as string | undefined;
                  const isSorted = sortBy && metaSortKey === sortBy;
                  const arrow = isSorted ? (order === "asc" ? "↑" : "↓") : "";
                  return (
                    <th key={header.id} className="text-left px-3 py-2 font-medium whitespace-nowrap">
                      {header.isPlaceholder ? null : (
                        <div className="flex items-center gap-1">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {metaSortKey && onSortChange ? (
                            <button
                              className="text-xs border rounded px-1 py-0.5"
                              onClick={() => onSortChange(metaSortKey, isSorted && order === "asc" ? "desc" : "asc")}
                            >
                              Sort {arrow}
                            </button>
                          ) : null}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center opacity-70" colSpan={columns.length}>
                  No results.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2 align-top">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--color-muted)]">
        <div>
          Page {meta.page} / {meta.totalPages} · {meta.total} total
        </div>
        <div className="flex items-center gap-2">
          <select
            className="border rounded px-2 py-1 bg-transparent"
            value={String(meta.pageSize)}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {[10, 20, 50, 100].map((size) => (
              <option key={size} value={String(size)}>{size}/page</option>
            ))}
          </select>
          <button className="px-2 py-1 border rounded" onClick={() => onPageChange(Math.max(1, meta.page - 1))} disabled={meta.page <= 1}>Prev</button>
          <button className="px-2 py-1 border rounded" onClick={() => onPageChange(Math.min(meta.totalPages, meta.page + 1))} disabled={meta.page >= meta.totalPages}>Next</button>
        </div>
      </div>
    </div>
  );
}
