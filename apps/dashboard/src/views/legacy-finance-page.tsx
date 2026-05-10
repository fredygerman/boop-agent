import Link from "next/link";

export function LegacyFinancePage() {
  return (
    <div className="space-y-5">
      <section className="ops-panel">
        <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Advanced</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Legacy business finance</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[var(--color-soft)]">
          Old business-finance surfaces remain available for continuity while the primary dashboard experience focuses on daily expenses.
        </p>
      </section>

      <section className="ops-panel">
        <h3 className="text-xl font-semibold tracking-[-0.04em]">Available legacy surfaces</h3>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/reports" className="button-like">Finance reports</Link>
          <a href="/api/page/finance" className="button-like">Raw finance page API</a>
          <a href="/api/reports/finance" className="button-like">Raw reports API</a>
        </div>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          Clients, deals, invoices, and engagement data stay in backend APIs for now; this page is the designated advanced access point.
        </p>
      </section>
    </div>
  );
}
