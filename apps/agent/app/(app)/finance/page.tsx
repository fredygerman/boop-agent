import { ProposalCard } from "@/components/proposal-card";
import { callInternal } from "@/lib/api";
import { requireSession } from "@/lib/session";
import type { ActionProposalDTO, EngagementDTO, FinanceSummaryDTO, TransactionDTO } from "@boop/types";

const moneyFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function money(currency: string, amount: string | number) {
  return `${currency} ${moneyFormat.format(Number(amount ?? 0))}`;
}

export default async function FinancePage() {
  const session = await requireSession();
  const actor = session.user.email ?? "agent-user";
  const [summary, transactions, proposals, engagements] = await Promise.all([
    callInternal<FinanceSummaryDTO>("/api/agent/finance/summary", session.user.id, actor)
      .catch(() => ({ overdueCount: 0, dueSoonCount: 0, expectedAmount: "0", expectedCurrency: "USD", pendingApprovalsCount: 0 })),
    callInternal<{ data: TransactionDTO[] }>("/api/agent/transactions?limit=12&pageSize=12", session.user.id, actor)
      .then((x) => x.data)
      .catch(() => []),
    callInternal<{ data: ActionProposalDTO[] }>("/api/agent/proposals?category=finance&status=pending&page=1&pageSize=8", session.user.id, actor)
      .then((x) => x.data)
      .catch(() => []),
    callInternal<{ data: EngagementDTO[] }>("/api/agent/engagements/recent?limit=6", session.user.id, actor)
      .then((x) => x.data)
      .catch(() => []),
  ]);

  const stats = [
    { label: "Overdue", value: String(summary.overdueCount) },
    { label: "Due soon", value: String(summary.dueSoonCount) },
    { label: "Expected", value: money(summary.expectedCurrency, summary.expectedAmount) },
    { label: "Pending approval", value: String(summary.pendingApprovalsCount) },
  ];

  return (
    <div className="grid gap-4">
      <section className="panel p-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs uppercase tracking-[0.16em] text-accent/70">Finance</p>
          <h2 className="text-xl font-semibold">Quick money view</h2>
          <p className="text-sm text-ink/60">Sensitive finance cards live here instead of the main chat.</p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <article key={stat.label} className="rounded-2xl border border-[#ded4c6] bg-white/75 p-3">
              <p className="text-xs uppercase tracking-wide text-ink/50">{stat.label}</p>
              <p className="mt-2 text-2xl font-semibold text-ink">{stat.value}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel p-4">
        <h3 className="text-lg font-semibold">Pending finance proposals</h3>
        <p className="mb-3 text-sm text-ink/70">Review cards before records are created or changed.</p>
        <div className="space-y-3">
          {proposals.length ? proposals.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} />
          )) : (
            <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-4 text-sm text-ink/60">No pending finance proposals.</p>
          )}
        </div>
      </section>

      <section className="panel p-4">
        <h3 className="text-lg font-semibold">Active engagements</h3>
        <p className="mb-3 text-sm text-ink/70">Side-business ledgers for resale jobs, errands, commissions, and informal money flows.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {engagements.length ? engagements.map((engagement) => (
            <article key={engagement.id} className="rounded-2xl border border-[#d8cfc2] bg-white/75 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{engagement.title}</p>
                  <p className="mt-1 text-xs capitalize text-ink/55">{engagement.type.replaceAll("_", " ")} · {engagement.status}</p>
                </div>
                <span className="rounded-full bg-[#eee6da] px-2 py-1 text-xs font-semibold text-accent">{engagement.currency}</span>
              </div>
              {engagement.description ? <p className="mt-2 line-clamp-2 text-sm text-ink/65">{engagement.description}</p> : null}
            </article>
          )) : (
            <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-4 text-sm text-ink/60 sm:col-span-2">No engagements yet. Use chat to draft one, then approve it here.</p>
          )}
        </div>
      </section>

      <section className="panel p-4">
        <h3 className="text-lg font-semibold">Recent transactions</h3>
        <p className="mb-3 text-sm text-ink/70">Clearer transaction rows with type, status, source, and note.</p>
        <div className="space-y-2">
          {transactions.length ? transactions.map((tx) => (
            <article key={tx.id} className="rounded-2xl border border-[#d8cfc2] bg-white/75 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-semibold capitalize text-ink">{tx.type.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-xs text-ink/60">{new Date(tx.occurredAt).toLocaleString()} · {tx.source} · {tx.status}</p>
                  <p className="mt-2 text-sm text-ink/75">{tx.description ?? tx.counterparty ?? tx.category ?? "No description yet"}</p>
                </div>
                <p className="text-lg font-semibold text-ink">{money(tx.currency, tx.amount)}</p>
              </div>
            </article>
          )) : (
            <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-4 text-sm text-ink/60">No transactions recorded yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
