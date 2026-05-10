import { DashboardHandoff } from "@/components/dashboard-handoff";

export default function FinancePage() {
  return (
    <DashboardHandoff
      title="Daily expenses now live in the dashboard."
      description="Chat stays focused on conversation and confirmations. Expense entry, daily totals, weekly totals, category breakdowns, and recent transactions are managed from the dashboard."
      path="/finance"
    />
  );
}
