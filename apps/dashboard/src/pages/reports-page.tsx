import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { FinanceReportsPanel } from "../components/dashboard/finance-reports-panel.js";

type Invoice = { id: string; number: string; status: string; amountDue: string; currency: string; dueDate: string };
type FinanceReport = {
  overdueCount: number;
  dueSoonCount: number;
  reminderDeliveryRate: number;
  reminderSent: number;
  reminderFailed: number;
  aging: { current: number; days_1_30: number; days_31_60: number; days_61_90: number; days_90_plus: number };
};

export function ReportsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [overdueInvoices, setOverdueInvoices] = useState<Invoice[]>([]);

  async function load(agingAsOf = "") {
    const params = new URLSearchParams();
    if (agingAsOf) params.set("agingAsOf", agingAsOf);
    const res = await fetch(`/api/page/reports?${params.toString()}`);
    const payload = await res.json();
    const data = payload.data ?? payload;
    setReport(data.report ?? null);
    setOverdueInvoices(data.overdueInvoices ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  return <FinanceReportsPanel isDark={isDark} report={report} overdueInvoices={overdueInvoices} onAgingAsOfChange={(v) => void load(v)} />;
}
