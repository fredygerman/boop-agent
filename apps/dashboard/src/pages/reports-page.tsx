import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { FinanceReportsPanel } from "../components/dashboard/finance-reports-panel.js";

type Invoice = { id: string; number: string; status: string; amountDue: string; currency: string; dueDate: string };

export function ReportsPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    void fetch("/api/invoices").then((r) => r.json()).then((rows) => setInvoices(rows ?? []));
  }, []);

  return <FinanceReportsPanel isDark={isDark} invoices={invoices} />;
}
