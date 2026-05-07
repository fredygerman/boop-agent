import { requireSession } from "@/lib/session";
import { callInternal } from "@/lib/api";
import { ReminderList } from "@/components/reminder-list";

type ReminderRow = { id: string; sourceType: string; title: string; detail?: string; status: string; dueAt: string };

export default async function RemindersPage() {
  const session = await requireSession();
  const page = await callInternal<{ data: ReminderRow[] }>("/api/agent/reminders?page=1&pageSize=40&order=desc", session.user.id, session.user.email ?? "agent-user");
  return (
    <section className="panel p-4">
      <h2 className="text-lg font-semibold">Reminders</h2>
      <p className="mb-3 text-sm text-ink/70">General + finance reminders in one feed.</p>
      <ReminderList initialItems={page.data} />
    </section>
  );
}
