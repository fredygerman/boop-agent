import { requireSession } from "@/lib/session";
import { callInternal } from "@/lib/api";
import { ReminderList } from "@/components/reminder-list";
import { ProposalCard } from "@/components/proposal-card";
import type { ActionProposalDTO } from "@boop/types";

type ReminderRow = { id: string; sourceType: string; title: string; detail?: string; status: string; dueAt: string };

export default async function TasksPage() {
  const session = await requireSession();
  const actor = session.user.email ?? "agent-user";
  const [reminders, proposals] = await Promise.all([
    callInternal<{ data: ReminderRow[]; meta: { total: number } }>("/api/agent/reminders?page=1&pageSize=12&order=asc", session.user.id, actor),
    callInternal<{ data: ActionProposalDTO[]; meta: { total: number } }>("/api/agent/proposals?status=pending&page=1&pageSize=8&order=desc", session.user.id, actor),
  ]);

  return (
    <div className="grid gap-4">
      <section className="grid gap-3 sm:grid-cols-2">
        <article className="panel p-4">
          <h3 className="text-sm uppercase tracking-[0.16em] text-accent/70">Reminder Queue</h3>
          <p className="mt-2 text-3xl font-semibold">{reminders.meta.total}</p>
        </article>
        <article className="panel p-4">
          <h3 className="text-sm uppercase tracking-[0.16em] text-accent/70">Pending Proposals</h3>
          <p className="mt-2 text-3xl font-semibold">{proposals.meta.total}</p>
        </article>
      </section>
      <section className="panel p-4">
        <h2 className="text-lg font-semibold">Next reminders</h2>
        <p className="mb-3 text-sm text-ink/70">The count above now expands into the actual queue.</p>
        <ReminderList initialItems={reminders.data} />
      </section>
      <section className="panel p-4">
        <h2 className="text-lg font-semibold">Pending proposal cards</h2>
        <p className="mb-3 text-sm text-ink/70">Actions that need review before they change anything.</p>
        <div className="space-y-3">
          {proposals.data.length ? proposals.data.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} />
          )) : (
            <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-4 text-sm text-ink/60">No pending proposals.</p>
          )}
        </div>
      </section>
    </div>
  );
}
