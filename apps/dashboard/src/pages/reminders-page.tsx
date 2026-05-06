import { useOutletContext } from "react-router-dom";
import { RemindersApprovalsPanel } from "../components/dashboard/reminders-approvals-panel.js";

export function RemindersPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  return <RemindersApprovalsPanel isDark={isDark} />;
}
