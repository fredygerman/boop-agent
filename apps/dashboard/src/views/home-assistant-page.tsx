import Link from "next/link";

export function HomeAssistantPage() {
  return (
    <div className="space-y-5">
      <section className="ops-panel">
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Home Assistant</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Home control will be a dashboard module.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-soft)]">
          This keeps the chat calm while still giving the agent a future place to expose rooms, devices, scenes, and confirmations in a structured way.
        </p>
      </section>
      <section className="ops-panel">
        <h3 className="text-xl font-semibold tracking-[-0.04em]">Planned shape</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {["Connection status", "Rooms and devices", "Scene approvals"].map((label) => (
            <div key={label} className="rounded-2xl border border-[var(--color-border)] bg-white/[0.035] p-4 text-sm text-[var(--color-soft)]">
              <p className="font-semibold text-[var(--color-text)]">{label}</p>
              <p className="mt-2">Dashboard-first, with chat only asking for confirmation when an action is risky.</p>
            </div>
          ))}
        </div>
        <Link href="/connections" className="button-like mt-4">Open connections</Link>
      </section>
    </div>
  );
}
