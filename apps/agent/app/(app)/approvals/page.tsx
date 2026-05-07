import { requireSession } from "@/lib/session";
import { callInternal } from "@/lib/api";
import { ProposalCard } from "@/components/proposal-card";
import type { ActionProposalDTO } from "@boop/types";

type ApprovalRow = { id: string; actionType: string; resourceId: string; status: string; createdAt: string };

export default async function ApprovalsPage() {
  const session = await requireSession();
  const actor = session.user.email ?? "agent-user";
  const [proposals, page] = await Promise.all([
    callInternal<{ data: ActionProposalDTO[] }>("/api/agent/proposals?status=pending&page=1&pageSize=40&order=desc", session.user.id, actor),
    callInternal<{ data: ApprovalRow[] }>("/api/agent/approvals?page=1&pageSize=40&order=desc", session.user.id, actor),
  ]);
  return (
    <div className="grid gap-4">
      <section className="panel p-4">
        <h2 className="text-lg font-semibold">Action proposals</h2>
        <p className="mb-3 text-sm text-ink/70">Preview and resolve personal-agent actions before anything changes.</p>
        <div className="space-y-3">
          {proposals.data.length ? proposals.data.map((item) => (
            <ProposalCard key={item.id} proposal={item} />
          )) : (
            <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-3 text-sm text-ink/60">No pending proposals.</p>
          )}
        </div>
      </section>
      <section className="panel p-4">
        <h2 className="text-lg font-semibold">Finance approvals</h2>
        <p className="mb-3 text-sm text-ink/70">Existing approval workflow records stay visible here.</p>
        <div className="space-y-2">
          {page.data.map((item) => (
            <article key={item.id} className="rounded-xl border border-[#d8cfc2] bg-white/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{item.actionType}</p>
                <span className="rounded-full bg-[#e9e2d8] px-2 py-1 text-xs uppercase tracking-wide text-ink/70">{item.status}</span>
              </div>
              <p className="mt-1 text-xs text-ink/70">resource: {item.resourceId}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
