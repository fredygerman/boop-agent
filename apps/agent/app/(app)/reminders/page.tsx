import { DashboardHandoff } from "@/components/dashboard-handoff";

export default function RemindersPage() {
  return (
    <DashboardHandoff
      title="Reminders now live in the dashboard."
      description="Use the dashboard for browsing and managing reminder queues. Chat can still create or discuss reminders, and confirmation cards stay here when approval is needed."
      path="/reminders"
    />
  );
}
