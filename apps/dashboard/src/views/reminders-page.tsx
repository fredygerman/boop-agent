import { RemindersApprovalsPanel } from "../components/dashboard/reminders-approvals-panel";
import type { RemindersSearchParams } from "../lib/search-params/reminders";

type TableMeta = { page: number; pageSize: number; total: number; totalPages: number };

type Reminder = {
  id: string;
  status: string;
  reminderType: string;
  channel: string;
  invoiceId: string;
  providerStatus: string | null;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
};

type Approval = {
  id: string;
  actionType: string;
  resourceId: string;
  status: string;
  approvedBy: string | null;
  consumedAt: string | null;
  consumedBy: string | null;
  createdAt: string;
};

type InvoiceLite = { id: string; number: string; status: string };

export type RemindersPayload = {
  invoices: InvoiceLite[];
  reminders: { data: Reminder[]; meta: TableMeta };
  approvals: { data: Approval[]; meta: TableMeta };
};

export function RemindersPage({ initialData, initialFilters }: { initialData: RemindersPayload; initialFilters: RemindersSearchParams }) {
  return <RemindersApprovalsPanel initialData={initialData} initialFilters={initialFilters} />;
}
