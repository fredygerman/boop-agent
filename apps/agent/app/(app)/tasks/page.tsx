import { DashboardHandoff } from "@/components/dashboard-handoff";

export default function TasksPage() {
  return (
    <DashboardHandoff
      title="Tasks now live in the dashboard."
      description="Task browsing, filtering, and module-level management belong in the dashboard. Chat remains a simple assistant surface for conversation and decisions."
      path="/tasks"
    />
  );
}
