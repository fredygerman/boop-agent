"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSocket } from "../lib/useSocket";
import { useDashboardTheme } from "./dashboard-theme";

type NavItem = {
  label: string;
  href: string;
  description: string;
};

const navItems: NavItem[] = [
  { label: "Overview", href: "/", description: "Personal command center" },
  { label: "Daily expenses", href: "/finance", description: "Simple spending tracker" },
  { label: "Advanced finance", href: "/legacy-finance", description: "Legacy business finance access" },
  { label: "Reports", href: "/reports", description: "Aging and delivery" },
  { label: "Reminders", href: "/reminders", description: "Schedules and approvals" },
  { label: "Tasks", href: "/tasks", description: "Dashboard-owned work queue" },
  { label: "Trusted actions", href: "/trusted-actions", description: "No-confirmation rules" },
  { label: "Automations", href: "/automations", description: "Tasks and runs" },
  { label: "Home Assistant", href: "/home-assistant", description: "Connection, devices, scenes" },
  { label: "Events", href: "/events", description: "Runtime timeline" },
  { label: "Memory", href: "/memory", description: "Recall graph" },
  { label: "Connections", href: "/connections", description: "Tool integrations" },
  { label: "Settings", href: "/settings", description: "Runtime controls" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { connected } = useSocket();
  const { isDark, theme, toggleTheme } = useDashboardTheme();

  return (
    <div className="dashboard-root min-h-screen text-[var(--color-text)]">
      <div className="dashboard-orb dashboard-orb-a" />
      <div className="dashboard-orb dashboard-orb-b" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1600px] gap-5 px-4 py-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:px-6 lg:py-6">
        <aside className="ops-sidebar lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="brand-mark">B</div>
              <p className="mt-4 text-xs uppercase tracking-[0.28em] text-[var(--color-muted)]">Boop Ops</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em]">Runtime Control</h1>
            </div>
            <span className={connected ? "status-pill status-live" : "status-pill status-down"}>
              {connected ? "Live" : "Offline"}
            </span>
          </div>

          <nav className="mt-8 grid gap-2">
            {navItems.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link key={item.href} href={item.href} className={active ? "nav-card nav-card-active" : "nav-card"}>
                  <span className="nav-card-label">{item.label}</span>
                  <span className="nav-card-description">{item.description}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3 pt-6">
            <div className="ops-note">
              <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">Backend</p>
              <p className="mt-1 text-sm text-[var(--color-soft)]">Express API and Postgres remain the source of truth.</p>
            </div>
            <button type="button" onClick={toggleTheme} className="control-button w-full justify-between">
              <span>{isDark ? "Switch to light" : "Switch to dark"}</span>
              <span className="text-[var(--color-muted)]">{theme}</span>
            </button>
          </div>
        </aside>

        <main className="min-w-0 pb-10">
          <div className="ops-topbar">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-muted)]">Postgres-native operations</p>
              <h2 className="text-3xl font-semibold tracking-[-0.05em] md:text-4xl">Command center</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
              <span className="status-chip">API proxy: /api</span>
              <span className="status-chip">WS: direct</span>
            </div>
          </div>
          <div className="mt-5">{children}</div>
        </main>
      </div>
    </div>
  );
}
