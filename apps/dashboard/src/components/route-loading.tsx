export function RouteLoading({ label = "Loading dashboard view" }: { label?: string }) {
  return (
    <div className="panel p-6 text-sm text-[var(--color-soft)]">
      <div className="braille-grid mb-3" aria-hidden="true">
        <span className="bg-[var(--color-accent)]" />
        <span className="bg-[var(--color-accent-2)]" />
        <span className="bg-[var(--color-accent)]" />
        <span className="bg-[var(--color-accent-2)]" />
        <span className="bg-[var(--color-accent)]" />
        <span className="bg-[var(--color-accent-2)]" />
      </div>
      {label}...
    </div>
  );
}
