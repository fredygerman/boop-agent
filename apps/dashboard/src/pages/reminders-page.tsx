import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { RemindersApprovalsPanel } from "../components/dashboard/reminders-approvals-panel.js";

type InvoiceLite = { id: string; number: string; status: string };

export function RemindersPage() {
  const { isDark } = useOutletContext<{ isDark: boolean }>();
  const [invoices, setInvoices] = useState<InvoiceLite[]>([]);

  useEffect(() => {
    void fetch("/api/invoices").then((r) => r.json()).then((rows) => setInvoices(rows ?? []));
  }, []);

  return <RemindersApprovalsPanel isDark={isDark} invoices={invoices} />;
}
