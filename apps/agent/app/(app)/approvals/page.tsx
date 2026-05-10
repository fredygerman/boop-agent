import { DashboardHandoff } from "@/components/dashboard-handoff";

export default function ApprovalsPage() {
  return (
    <DashboardHandoff
      title="Approval queues now live in the dashboard."
      description="The dashboard owns structured review queues. Chat-created confirmation cards still appear in conversation when a risky or meaningful action needs your approval."
      path="/reminders"
    />
  );
}
