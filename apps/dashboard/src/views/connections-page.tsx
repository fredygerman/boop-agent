"use client";

import { useDashboardTheme } from "../components/dashboard-theme";
import { ConnectionsPanel } from "../components/ConnectionsPanel";

export function ConnectionsPage() {
  const { isDark } = useDashboardTheme();
  return (
    <section className={isDark ? "border border-slate-800 rounded p-3" : "border border-slate-200 rounded p-3"}>
      <ConnectionsPanel isDark={isDark} />
    </section>
  );
}
