import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsString, useQueryStates } from "nuqs";
import { DataTable } from "../data-table/data-table.js";

type Invoice = {
  id: string;
  number: string;
  dueDate: string;
  status: string;
  amountDue: string;
  currency: string;
};

type FinanceReport = {
  overdueCount: number;
  dueSoonCount: number;
  reminderDeliveryRate: number;
  reminderSent: number;
  reminderFailed: number;
  aging: {
    current: number;
    days_1_30: number;
    days_31_60: number;
    days_61_90: number;
    days_90_plus: number;
  };
};

export function FinanceReportsPanel({ isDark, invoices }: { isDark: boolean; invoices: Invoice[] }) {
  const [query, setQuery] = useQueryStates(
    {
      agingAsOf: parseAsString.withDefault(""),
    },
    { history: "push" },
  );

  const [report, setReport] = useState<FinanceReport | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.agingAsOf) params.set("agingAsOf", query.agingAsOf);
    void fetch(`/api/reports/finance?${params.toString()}`)
      .then((res) => res.json())
      .then((payload) => setReport(payload.data ?? payload));
  }, [query.agingAsOf]);

  const columns = useMemo<ColumnDef<{ bucket: string; count: number }>[]>(() => [
    { header: "Aging Bucket", cell: ({ row }) => row.original.bucket },
    { header: "Count", cell: ({ row }) => row.original.count },
  ], []);

  const agingRows = report
    ? [
        { bucket: "Current", count: report.aging.current },
        { bucket: "1-30 days", count: report.aging.days_1_30 },
        { bucket: "31-60 days", count: report.aging.days_31_60 },
        { bucket: "61-90 days", count: report.aging.days_61_90 },
        { bucket: "90+ days", count: report.aging.days_90_plus },
      ]
    : [];

  const overdueInvoices = invoices.filter((invoice) => ["issued", "overdue"].includes(invoice.status) && new Date(invoice.dueDate).getTime() < Date.now());

  return (
    <div className="grid grid-cols-1 gap-4">
      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <label className="text-xs">
            Aging as of
            <input
              type="datetime-local"
              className="block border rounded px-2 py-1 bg-transparent"
              value={query.agingAsOf}
              onChange={(e) => void setQuery({ agingAsOf: e.target.value })}
            />
          </label>
          <button className="px-2 py-1 border rounded text-xs" onClick={() => void setQuery({ agingAsOf: "" })}>Reset</button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 text-sm">
          <div className="border rounded p-2"><div className="text-xs opacity-70">Overdue Invoices</div><div className="font-semibold">{report?.overdueCount ?? 0}</div></div>
          <div className="border rounded p-2"><div className="text-xs opacity-70">Due in 7 Days</div><div className="font-semibold">{report?.dueSoonCount ?? 0}</div></div>
          <div className="border rounded p-2"><div className="text-xs opacity-70">Reminder Sent</div><div className="font-semibold">{report?.reminderSent ?? 0}</div></div>
          <div className="border rounded p-2"><div className="text-xs opacity-70">Reminder Failed</div><div className="font-semibold">{report?.reminderFailed ?? 0}</div></div>
          <div className="border rounded p-2"><div className="text-xs opacity-70">Delivery Rate</div><div className="font-semibold">{(((report?.reminderDeliveryRate ?? 0) * 100).toFixed(1))}%</div></div>
        </div>
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Aging Buckets</h3>
        <DataTable
          columns={columns}
          data={agingRows}
          meta={{ page: 1, pageSize: agingRows.length || 1, total: agingRows.length, totalPages: 1 }}
          onPageChange={() => {}}
          onPageSizeChange={() => {}}
        />
      </section>

      <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
        <h3 className="font-medium mb-2">Overdue Invoice List</h3>
        <div className="space-y-2 max-h-[300px] overflow-auto text-sm">
          {overdueInvoices.length === 0 ? <div className="opacity-70">No overdue invoices.</div> : overdueInvoices.map((invoice) => (
            <div key={invoice.id} className={isDark ? "border-b border-slate-800 pb-2" : "border-b border-slate-200 pb-2"}>
              <div className="font-medium">{invoice.number} · {invoice.currency} {invoice.amountDue}</div>
              <div className="text-xs opacity-70">Due {new Date(invoice.dueDate).toLocaleString()} · {invoice.status}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
