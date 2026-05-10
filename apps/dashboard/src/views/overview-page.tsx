"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchApi } from "../lib/api";

type Reminder = { id: string; title: string; detail?: string | null; status: string; dueAt: string; sourceType: string };
type Proposal = { id: string; title: string; summary: string; category: string; status: string; createdAt: string };
type EventItem = { id: string; source: string; title: string; detail: string; at: string };
type Finance = { currency: string; todayTotal: string; weekTotal: string };
type CommandCenter = {
  finance: Finance;
  reminders: Reminder[];
  pendingApprovals: Proposal[];
  recentActivity: EventItem[];
  connectedServices: Array<{ id: string; name: string; status: string }>;
};

const fallback: CommandCenter = {
  finance: { currency: "USD", todayTotal: "0", weekTotal: "0" },
  reminders: [],
  pendingApprovals: [],
  recentActivity: [],
  connectedServices: [],
};

function money(currency: string, value: string) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function OverviewPage() {
  const [summary, setSummary] = useState<CommandCenter>(fallback);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setError(null);
    try {
      setSummary(await fetchApi<CommandCenter>("/api/dashboard/command-center"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load command center");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, []);

  const cards = [
    { label: "Today's spending", value: money(summary.finance.currency, summary.finance.todayTotal), href: "/finance" },
    { label: "Week to date", value: money(summary.finance.currency, summary.finance.weekTotal), href: "/finance" },
    { label: "Pending decisions", value: String(summary.pendingApprovals.length), href: "/reminders" },
    { label: "Today's reminders", value: String(summary.reminders.length), href: "/reminders" },
  ];

  return (
    <div className="space-y-5">
      <section className="ops-panel overflow-hidden">
        <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
          <div>
            <p className="text-xs uppercase tracking-[0.26em] text-[var(--color-muted)]">Personal operations</p>
            <h2 className="mt-2 text-4xl font-semibold tracking-[-0.06em] md:text-5xl">One place for the system, not the conversation.</h2>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-[var(--color-soft)]">
              Chat stays simple. The dashboard is where reminders, approvals, expenses, automations, memory, and connections get reviewed and managed.
            </p>
            {error ? <p className="mt-4 rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p> : null}
          </div>
          <div className="rounded-[1.5rem] border border-[var(--color-border)] bg-white/[0.045] p-4">
            <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Live strip</p>
            <div className="mt-4 grid gap-2">
              <span className="status-chip w-fit">{loading ? "Syncing" : "Dashboard live"}</span>
              <p className="text-sm leading-6 text-[var(--color-soft)]">
                Express API and Postgres remain the source of truth. Chat-created confirmations still appear in the agent.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="ops-panel block transition hover:-translate-y-0.5 hover:border-[var(--color-border-strong)]">
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--color-muted)]">{card.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.06em]">{card.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <section className="ops-panel">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Today</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">Reminders</h3>
            </div>
            <Link href="/reminders" className="button-like">Manage</Link>
          </div>
          <div className="mt-4 space-y-2">
            {summary.reminders.length ? summary.reminders.map((item) => (
              <div key={item.id} className="rounded-2xl border border-[var(--color-border)] bg-white/[0.035] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{item.title}</p>
                  <span className="status-chip">{item.sourceType}</span>
                </div>
                <p className="mt-1 text-xs text-[var(--color-muted)]">{shortDate(item.dueAt)} · {item.status}</p>
                {item.detail ? <p className="mt-2 text-sm text-[var(--color-soft)]">{item.detail}</p> : null}
              </div>
            )) : <EmptyState text="No pending reminders in the queue." />}
          </div>
        </section>

        <section className="ops-panel">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Decision queue</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">Pending approvals</h3>
            </div>
            <Link href="/reminders" className="button-like">Review</Link>
          </div>
          <div className="mt-4 space-y-2">
            {summary.pendingApprovals.length ? summary.pendingApprovals.map((item) => (
              <div key={item.id} className="rounded-2xl border border-[var(--color-border)] bg-white/[0.035] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{item.title}</p>
                  <span className="status-chip">{item.category}</span>
                </div>
                <p className="mt-2 text-sm text-[var(--color-soft)]">{item.summary}</p>
              </div>
            )) : <EmptyState text="No approvals waiting on you." />}
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <section className="ops-panel">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Recent activity</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">System pulse</h3>
            </div>
            <Link href="/events" className="button-like">Events</Link>
          </div>
          <div className="mt-4 space-y-2">
            {summary.recentActivity.length ? summary.recentActivity.map((item) => (
              <div key={item.id} className="rounded-2xl border border-[var(--color-border)] bg-white/[0.035] p-3">
                <p className="text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">{item.source} · {shortDate(item.at)}</p>
                <p className="mt-1 font-semibold">{item.title}</p>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--color-soft)]">{item.detail}</p>
              </div>
            )) : <EmptyState text="No activity recorded yet." />}
          </div>
        </section>

        <section className="ops-panel">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Shortcuts</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.04em]">Module launchpad</h3>
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {[
              ["Daily expenses", "/finance"],
              ["Reminders", "/reminders"],
              ["Automations", "/automations"],
              ["Memory", "/memory"],
              ["Connections", "/connections"],
              ["Tasks", "/tasks"],
            ].map(([label, href]) => (
              <Link key={href} href={href} className="button-like justify-start">{label}</Link>
            ))}
          </div>
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--color-border)] p-4 text-sm text-[var(--color-muted)]">
            Connected services will graduate here as tool integrations become first-class modules. For now, use Connections for Composio and integration health.
          </div>
        </section>
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-[var(--color-border)] p-5 text-sm text-[var(--color-muted)]">{text}</div>;
}
