"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { DataTable, type TableMeta } from "../components/data-table/data-table";
import { TableFilters } from "../components/data-table/table-filters";
import { fetchApi } from "../lib/api";
import type { FinanceSearchParams } from "../lib/search-params/finance";

type Transaction = {
  id: string;
  type: "income" | "expense" | "client_payment";
  amount: string;
  currency: string;
  category?: string | null;
  counterparty?: string | null;
  description?: string | null;
  paymentMethod?: string | null;
  occurredAt: string;
};

type CategoryTotal = { category: string; total: string; count: number };

type FinancePagePayload = {
  currency: string;
  todayTotal: string;
  weekTotal: string;
  todayByCategory: CategoryTotal[];
  recentTransactions: Transaction[];
  dailyNote: string;
  noteDate: string;
  categoryOptions: string[];
  paymentMethodOptions: string[];
  meta: TableMeta;
};

function money(currency: string, value: string | number) {
  const amount = typeof value === "number" ? value : Number(value || 0);
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function FinancePage({ initialData, initialFilters }: { initialData: FinancePagePayload; initialFilters: FinanceSearchParams }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dailyNote, setDailyNote] = useState(initialData.dailyNote ?? "");
  const [noteSaving, setNoteSaving] = useState(false);
  const [query, setQuery] = useQueryStates({
    page: parseAsInteger.withDefault(initialFilters.page),
    pageSize: parseAsInteger.withDefault(initialFilters.pageSize),
    search: parseAsString.withDefault(initialFilters.search),
    range: parseAsString.withDefault(initialFilters.range),
    date: parseAsString.withDefault(initialFilters.date),
    from: parseAsString.withDefault(initialFilters.from),
    to: parseAsString.withDefault(initialFilters.to),
    category: parseAsString.withDefault(initialFilters.category),
    paymentMethod: parseAsString.withDefault(initialFilters.paymentMethod),
    sortBy: parseAsString.withDefault(initialFilters.sortBy),
    order: parseAsString.withDefault(initialFilters.order),
  }, { history: "push", shallow: false });

  const [form, setForm] = useState({
    amount: "",
    currency: initialData.currency || "TZS",
    category: "Food",
    counterparty: "",
    description: "",
    paymentMethod: "cash",
    occurredAt: new Date().toISOString().slice(0, 16),
  });

  const categoryMax = useMemo(() => {
    return Math.max(...initialData.todayByCategory.map((item) => Number(item.total)), 1);
  }, [initialData.todayByCategory]);

  const columns = useMemo<ColumnDef<Transaction>[]>(() => [
    {
      header: "Expense",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold">{row.original.counterparty || row.original.description || "Manual expense"}</p>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{row.original.description || row.original.paymentMethod || "Posted"}</p>
        </div>
      ),
    },
    { header: "Category", meta: { sortKey: "category" }, cell: ({ row }) => row.original.category || "Other" },
    { header: "Method", meta: { sortKey: "paymentMethod" }, cell: ({ row }) => row.original.paymentMethod || "other" },
    { header: "When", meta: { sortKey: "occurredAt" }, cell: ({ row }) => dateTime(row.original.occurredAt) },
    { header: "Amount", meta: { sortKey: "amount" }, cell: ({ row }) => <span className="font-semibold">{money(row.original.currency, row.original.amount)}</span> },
    {
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-2">
          <button
            type="button"
            className="px-2 py-1 border rounded text-xs"
            onClick={() => {
              setEditingId(row.original.id);
              setForm({
                amount: row.original.amount,
                currency: row.original.currency,
                category: row.original.category || "Other",
                counterparty: row.original.counterparty || "",
                description: row.original.description || "",
                paymentMethod: row.original.paymentMethod || "other",
                occurredAt: new Date(row.original.occurredAt).toISOString().slice(0, 16),
              });
            }}
          >
            Edit
          </button>
          <button
            type="button"
            className="px-2 py-1 border rounded text-xs"
            onClick={() => void removeExpense(row.original.id)}
          >
            Delete
          </button>
        </div>
      ),
    },
  ], []);

  async function submitExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an expense amount greater than 0.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        amount,
        currency: form.currency,
        category: form.category,
        counterparty: form.counterparty,
        description: form.description,
        paymentMethod: form.paymentMethod,
        occurredAt: new Date(form.occurredAt).toISOString(),
      };
      if (editingId) {
        await fetchApi(`/api/finance/transactions/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetchApi(`/api/finance/transactions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      setEditingId(null);
      setForm((current) => ({
        ...current,
        amount: "",
        counterparty: "",
        description: "",
        occurredAt: new Date().toISOString().slice(0, 16),
      }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense");
    } finally {
      setSaving(false);
    }
  }

  async function removeExpense(id: string) {
    setError(null);
    try {
      await fetchApi(`/api/finance/transactions/${id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete expense");
    }
  }

  async function saveDailyNote() {
    setNoteSaving(true);
    setError(null);
    try {
      await fetchApi(`/api/finance/daily-note`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteDate: initialData.noteDate, body: dailyNote }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setNoteSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="ops-panel overflow-hidden">
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Daily expenses</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Simple money capture, no business ledgers.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-soft)]">
              Finance is intentionally narrow: add personal expenses, review today and this week, and keep recent spend visible.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[1.25rem] border border-[var(--color-border)] bg-white/[0.04] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[var(--color-muted)]">Today</p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.06em]">{money(initialData.currency, initialData.todayTotal)}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[var(--color-border)] bg-white/[0.04] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[var(--color-muted)]">This week</p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.06em]">{money(initialData.currency, initialData.weekTotal)}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <section className="ops-panel">
          <h3 className="text-lg font-semibold tracking-[-0.03em]">{editingId ? "Edit expense" : "Add expense"}</h3>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Manual entries post directly to Postgres transactions.</p>
          <form className="mt-4 space-y-3" onSubmit={(event) => void submitExpense(event)}>
            <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                Amount
                <input className="px-3 py-2" inputMode="decimal" placeholder="4200" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} />
              </label>
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                Currency
                <input className="px-3 py-2 uppercase" maxLength={3} value={form.currency} onChange={(event) => setForm((current) => ({ ...current, currency: event.target.value.toUpperCase() }))} />
              </label>
            </div>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Category
              <select className="px-3 py-2" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
                {["Food", "Transport", "Home", "Bills", "Health", "Tools", "Other", ...initialData.categoryOptions].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Merchant or counterparty
              <input className="px-3 py-2" placeholder="Cafe, Uber, pharmacy" value={form.counterparty} onChange={(event) => setForm((current) => ({ ...current, counterparty: event.target.value }))} />
            </label>
            <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
              Note
              <textarea className="min-h-20 px-3 py-2" placeholder="Optional context" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                Payment method
                <select className="px-3 py-2" value={form.paymentMethod} onChange={(event) => setForm((current) => ({ ...current, paymentMethod: event.target.value }))}>
                  {["cash", "card", "mpesa", "other", ...initialData.paymentMethodOptions].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium text-[var(--color-soft)]">
                When
                <input className="px-3 py-2" type="datetime-local" value={form.occurredAt} onChange={(event) => setForm((current) => ({ ...current, occurredAt: event.target.value }))} />
              </label>
            </div>
            {error ? <p className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p> : null}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="control-button flex-1">{saving ? "Saving..." : editingId ? "Save changes" : "Add expense"}</button>
              {editingId ? <button type="button" className="control-button" onClick={() => setEditingId(null)}>Cancel</button> : null}
            </div>
          </form>

          <div className="mt-5 rounded-2xl border border-[var(--color-border)] bg-white/[0.03] p-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">Daily note ({initialData.noteDate})</h4>
              <button type="button" className="control-button" onClick={() => void saveDailyNote()} disabled={noteSaving}>{noteSaving ? "Saving" : "Save note"}</button>
            </div>
            <textarea
              className="mt-2 min-h-24 w-full px-3 py-2"
              value={dailyNote}
              onChange={(event) => setDailyNote(event.target.value)}
              placeholder="Context for today's spending"
            />
          </div>
        </section>

        <div className="space-y-5">
          <section className="ops-panel">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Today by category</p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">Where money went today</h3>
              </div>
              <span className="status-chip">{initialData.todayByCategory.length} categories</span>
            </div>
            <div className="mt-4 space-y-3">
              {initialData.todayByCategory.length ? initialData.todayByCategory.map((item) => (
                <div key={item.category} className="rounded-2xl border border-[var(--color-border)] bg-white/[0.035] p-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold">{item.category}</span>
                    <span className="text-[var(--color-soft)]">{money(initialData.currency, item.total)} · {item.count}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[var(--color-accent)]" style={{ width: `${Math.max(8, (Number(item.total) / categoryMax) * 100)}%` }} />
                  </div>
                </div>
              )) : (
                <div className="rounded-2xl border border-dashed border-[var(--color-border)] p-5 text-sm text-[var(--color-muted)]">No expenses posted today yet.</div>
              )}
            </div>
          </section>

          <section className="ops-panel">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Filtered transactions</p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">Expense list</h3>
              </div>
            </div>
            <TableFilters
              search={query.search}
              onSearchChange={(value) => void setQuery({ search: value, page: 1 })}
              selects={[
                {
                  key: "range",
                  label: "Range",
                  value: query.range,
                  onChange: (value) => void setQuery({ range: value, page: 1 }),
                  options: [
                    { label: "Today", value: "today" },
                    { label: "Yesterday", value: "yesterday" },
                    { label: "This Week", value: "week" },
                    { label: "Custom", value: "custom" },
                  ],
                },
                {
                  key: "category",
                  label: "Category",
                  value: query.category,
                  onChange: (value) => void setQuery({ category: value, page: 1 }),
                  options: [{ label: "All", value: "" }, ...initialData.categoryOptions.map((item) => ({ label: item, value: item }))],
                },
                {
                  key: "paymentMethod",
                  label: "Method",
                  value: query.paymentMethod,
                  onChange: (value) => void setQuery({ paymentMethod: value, page: 1 }),
                  options: [{ label: "All", value: "" }, ...initialData.paymentMethodOptions.map((item) => ({ label: item, value: item }))],
                },
              ]}
            />
            <div className="mb-3 grid gap-2 sm:grid-cols-3">
              <label className="text-xs">
                Date
                <input className="block w-full px-2 py-1" type="date" value={query.date} onChange={(event) => void setQuery({ date: event.target.value, range: "custom", page: 1 })} />
              </label>
              <label className="text-xs">
                From
                <input className="block w-full px-2 py-1" type="date" value={query.from} onChange={(event) => void setQuery({ from: event.target.value, range: "custom", page: 1 })} />
              </label>
              <label className="text-xs">
                To
                <input className="block w-full px-2 py-1" type="date" value={query.to} onChange={(event) => void setQuery({ to: event.target.value, range: "custom", page: 1 })} />
              </label>
            </div>
            <DataTable
              columns={columns}
              data={initialData.recentTransactions}
              meta={initialData.meta}
              sortBy={query.sortBy}
              order={(query.order as "asc" | "desc") || "desc"}
              onSortChange={(sortBy, order) => void setQuery({ sortBy, order, page: 1 })}
              onPageChange={(page) => void setQuery({ page })}
              onPageSizeChange={(pageSize) => void setQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
