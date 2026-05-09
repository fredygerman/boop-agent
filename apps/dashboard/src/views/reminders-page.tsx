"use client";

import { useDashboardTheme } from "../components/dashboard-theme";
import { RemindersApprovalsPanel } from "../components/dashboard/reminders-approvals-panel";

export function RemindersPage() {
  const { isDark } = useDashboardTheme();
  return <RemindersApprovalsPanel isDark={isDark} />;
}
