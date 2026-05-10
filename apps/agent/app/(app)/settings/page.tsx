import { DashboardHandoff } from "@/components/dashboard-handoff";

export default function SettingsPage() {
  return (
    <DashboardHandoff
      title="Settings now live in the dashboard."
      description="Runtime settings, integration controls, and module configuration are managed from the dashboard so the agent app can stay focused on chat."
      path="/settings"
    />
  );
}
