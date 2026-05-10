const dashboardBaseUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "http://localhost:5173";

type DashboardHandoffProps = {
  title: string;
  description: string;
  path: string;
};

export function DashboardHandoff({ title, description, path }: DashboardHandoffProps) {
  const href = new URL(path, dashboardBaseUrl).toString();
  return (
    <section className="panel p-5">
      <p className="text-xs uppercase tracking-[0.18em] text-accent/70">Moved to dashboard</p>
      <h2 className="mt-2 text-2xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/70">{description}</p>
      <a
        href={href}
        className="mt-5 inline-flex rounded-2xl bg-accent px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
      >
        Open in dashboard
      </a>
    </section>
  );
}
