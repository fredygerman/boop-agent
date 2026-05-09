import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#080b12] px-6 text-[#f5f7fb]">
      <section className="panel max-w-lg p-8 text-center">
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em]">Dashboard route not found</h1>
        <p className="mt-3 text-sm text-[var(--color-soft)]">This control surface does not exist yet.</p>
        <Link className="control-button mt-6 inline-flex" href="/">Return to overview</Link>
      </section>
    </main>
  );
}
