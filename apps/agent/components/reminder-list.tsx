"use client";

import { useState } from "react";
import { CalendarClock, Check, Clock3, X } from "lucide-react";

type ReminderRow = {
  id: string;
  sourceType: string;
  title: string;
  detail?: string | null;
  status: string;
  dueAt: string;
};

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export function ReminderList({ initialItems }: { initialItems: ReminderRow[] }) {
  const [items, setItems] = useState(initialItems);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function updateLocal(id: string, action: "complete" | "snooze" | "cancel") {
    setBusyId(id);
    const init = action === "complete"
      ? { method: "POST" }
      : action === "snooze"
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ snoozedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }),
          }
        : {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, status: "cancelled" }),
          };
    const url = action === "complete"
      ? `/api/reminders/${id}/complete`
      : action === "snooze"
        ? `/api/reminders/${id}/snooze`
        : "/api/reminders";
    const res = await fetch(url, init);
    const payload = await res.json().catch(() => null);
    if (payload?.ok) {
      setItems((prev) => prev.map((item) => item.id === id ? { ...item, status: payload.data.status ?? item.status } : item));
    }
    setBusyId(null);
  }

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-[#d8cfc2] bg-white/70 p-4 text-sm text-ink/60">
        Nothing in this queue right now.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const general = item.sourceType === "general";
        const resolved = ["done", "cancelled", "sent"].includes(item.status);
        return (
          <article key={item.id} className="rounded-2xl border border-[#d8cfc2] bg-white/75 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-ink/60">
                  <CalendarClock className="h-3.5 w-3.5" />
                  {new Date(item.dueAt).toLocaleString()} · {item.sourceType}
                </p>
                {item.detail ? <p className="mt-2 text-sm text-ink/75">{item.detail}</p> : null}
              </div>
              <span className="w-fit rounded-full bg-[#e9e2d8] px-2 py-1 text-xs uppercase tracking-wide text-ink/70">
                {statusLabel(item.status)}
              </span>
            </div>
            {general && !resolved ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void updateLocal(item.id, "complete")}
                  disabled={busyId === item.id}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-xs font-medium text-white disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => void updateLocal(item.id, "snooze")}
                  disabled={busyId === item.id}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d8cfc2] bg-white px-3 text-xs font-medium text-ink disabled:opacity-50"
                >
                  <Clock3 className="h-3.5 w-3.5" />
                  Snooze 1d
                </button>
                <button
                  type="button"
                  onClick={() => void updateLocal(item.id, "cancel")}
                  disabled={busyId === item.id}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e0c9bd] bg-[#fff7f3] px-3 text-xs font-medium text-[#7d4a37] disabled:opacity-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
