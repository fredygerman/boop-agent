"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, CalendarDays, Check, ChevronDown, Code2, X } from "lucide-react";
import type { ActionProposalDTO } from "@boop/types";

type PreviewField = { label: string; value: unknown };

function titleize(value: string): string {
  return value
    .replace(/^googlecalendar_/i, "google calendar ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function maskSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(maskSensitive);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, raw]) => {
    const lower = key.toLowerCase();
    if (/(token|secret|password|authorization|api[_-]?key|auth|credential)/.test(lower)) return [key, "••••••"];
    if (typeof raw === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return [key, raw.replace(/^(.).+(@.+)$/, "$1•••$2")];
    if (typeof raw === "string" && /\+?\d[\d\s().-]{7,}/.test(raw)) return [key, raw.replace(/\d(?=\d{3})/g, "•")];
    return [key, maskSensitive(raw)];
  }));
}

function displayValue(value: unknown, expanded = false): string {
  if (value == null || value === "") return "Empty";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (expanded || text.length <= 110) return text;
  return `${text.slice(0, 110)}...`;
}

function extractDraftPayload(proposal: ActionProposalDTO): Record<string, unknown> {
  const payload = parseMaybeJson(proposal.payload.payload) ?? proposal.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    return payload as Record<string, unknown>;
  }
  return proposal.payload;
}

function previewForProposal(proposal: ActionProposalDTO): { icon: "calendar" | "default"; fields: PreviewField[]; actionLabel: string } {
  const draft = proposal.actionType === "execute_draft" ? extractDraftPayload(proposal) : null;
  const args = draft && typeof draft.arguments === "object" && draft.arguments
    ? draft.arguments as Record<string, unknown>
    : {};
  const tool = typeof draft?.tool === "string" ? draft.tool : "";
  const isCalendar = proposal.category === "calendar" || /calendar/i.test(tool) || /calendar/i.test(proposal.title);

  if (isCalendar) {
    const reminders = args.reminders && typeof args.reminders === "object"
      ? args.reminders as { overrides?: Array<{ method?: string; minutes?: number }> }
      : null;
    const reminder = reminders?.overrides?.[0];
    return {
      icon: "calendar",
      actionLabel: "Create calendar event",
      fields: [
        { label: "Title", value: args.summary ?? proposal.title },
        { label: "Starts", value: args.start_datetime ?? args.start ?? args.date },
        { label: "Timezone", value: args.timezone },
        { label: "Calendar", value: args.calendar_id ?? "primary" },
        { label: "Duration", value: args.event_duration_minutes ? `${args.event_duration_minutes} min` : undefined },
        { label: "Reminder", value: reminder ? `${reminder.method ?? "notification"} · ${reminder.minutes ?? 0} min before` : undefined },
        { label: "Description", value: args.description },
      ].filter((field) => field.value !== undefined),
    };
  }

  if (proposal.actionType.includes("engagement")) {
    const source = proposal.after ?? proposal.payload;
    const entries = Array.isArray(source.entries) ? source.entries as Array<Record<string, unknown>> : [];
    const participants = Array.isArray(source.participants) ? source.participants as Array<Record<string, unknown>> : [];
    return {
      icon: "default",
      actionLabel: proposal.actionType === "create_engagement_with_ledger" ? "Create engagement ledger" : titleize(proposal.actionType),
      fields: [
        { label: "Engagement", value: source.title ?? proposal.title },
        { label: "Currency", value: source.currency },
        { label: "Expected balance", value: source.expectedBalance },
        { label: "Participants", value: participants.map((p) => `${p.name ?? "Unknown"}${p.role ? ` (${p.role})` : ""}`).join(", ") },
        { label: "Ledger lines", value: entries.map((entry) => `${titleize(String(entry.entryType ?? "entry"))}: ${entry.label ?? "Line"} · ${entry.amount}`).join("\n") },
      ].filter((field) => field.value !== undefined && field.value !== ""),
    };
  }

  const source = proposal.before ? proposal.after : proposal.after ?? proposal.payload;
  return {
    icon: "default",
    actionLabel: titleize(proposal.actionType),
    fields: Object.entries(source ?? {})
      .filter(([, value]) => value !== undefined)
      .slice(0, 6)
      .map(([key, value]) => ({ label: titleize(key), value })),
  };
}

function FieldPreview({ fields }: { fields: PreviewField[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  if (fields.length === 0) return null;
  return (
    <dl className="mt-3 grid gap-2 rounded-[1rem] border border-[#e2d8ca] bg-white/65 p-3 text-sm">
      {fields.map((field) => {
        const key = field.label;
        const full = displayValue(field.value, true);
        const isLong = full.length > 110;
        return (
          <div key={field.label} className="grid gap-1 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3">
            <dt className="text-xs font-medium uppercase tracking-wide text-ink/45">{field.label}</dt>
            <dd className="min-w-0 break-words font-medium text-ink/85">
              {displayValue(field.value, expanded[key])}
              {isLong ? (
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }))}
                  className="ml-2 text-xs font-semibold text-accent"
                >
                  {expanded[key] ? "Show less" : "Show more"}
                </button>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function ProposalCard({ proposal, onResolved }: { proposal: ActionProposalDTO; onResolved?: (proposal: ActionProposalDTO) => void }) {
  const [busy, setBusy] = useState<"approve" | "always" | "decline" | null>(null);
  const [retryBusy, setRetryBusy] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(proposal);
  const [confirmationText, setConfirmationText] = useState("");
  const [showPayload, setShowPayload] = useState(false);
  const [draftTitle, setDraftTitle] = useState(proposal.title);
  const [draftSummary, setDraftSummary] = useState(proposal.summary);
  const [draftPayloadText, setDraftPayloadText] = useState(JSON.stringify(proposal.payload, null, 2));
  const highRisk = local.riskLevel === "high" || local.riskLevel === "critical";
  const pending = local.status === "pending";
  const preview = useMemo(() => previewForProposal(local), [local]);
  const technicalPayload = useMemo(() => JSON.stringify(maskSensitive(local.payload), null, 2), [local.payload]);

  async function decide(decision: "approve" | "always" | "decline") {
    if (!pending || busy) return;
    setBusy(decision);
    const res = await fetch(`/api/proposals/${local.id}/${decision === "decline" ? "decline" : "approve"}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(decision === "decline" ? {} : { confirmationText, alwaysAllow: decision === "always" }),
    });
    const payload = await res.json();
    if (payload?.ok) {
      setLocal(payload.data);
      onResolved?.(payload.data);
    }
    setBusy(null);
  }

  async function retryProposal() {
    if (retryBusy) return;
    setRetryBusy(true);
    const res = await fetch(`/api/proposals/${local.id}/retry`, { method: "POST" });
    const payload = await res.json().catch(() => null);
    if (payload?.ok) {
      setLocal(payload.data);
      setDraftTitle(payload.data.title);
      setDraftSummary(payload.data.summary);
      setDraftPayloadText(JSON.stringify(payload.data.payload, null, 2));
      setEditing(false);
      onResolved?.(payload.data);
    }
    setRetryBusy(false);
  }

  async function saveDraftEdit() {
    if (editBusy) return;
    let parsedPayload: Record<string, unknown> | undefined;
    try {
      parsedPayload = draftPayloadText.trim() ? JSON.parse(draftPayloadText) : undefined;
    } catch {
      return;
    }
    setEditBusy(true);
    const res = await fetch(`/api/proposals/${local.id}/edit`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: draftTitle,
        summary: draftSummary,
        payload: parsedPayload,
      }),
    });
    const payload = await res.json().catch(() => null);
    if (payload?.ok) {
      setLocal(payload.data);
      setDraftTitle(payload.data.title);
      setDraftSummary(payload.data.summary);
      setDraftPayloadText(JSON.stringify(payload.data.payload, null, 2));
      setEditing(false);
      onResolved?.(payload.data);
    }
    setEditBusy(false);
  }

  return (
    <article className="mt-2 max-w-[95%] rounded-[1.35rem] border border-[#d5cbbb] bg-[#fbf8f1] p-3 text-left shadow-[0_18px_42px_rgba(38,32,24,0.08)] md:max-w-[82%]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-[#eee6da] text-accent">
            {preview.icon === "calendar" ? <CalendarDays className="h-4 w-4" /> : <Code2 className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-accent/75">{preview.actionLabel}</p>
            <h3 className="mt-1 text-sm font-semibold leading-snug text-ink">{local.title}</h3>
          </div>
        </div>
        <span
          className={clsx(
            "shrink-0 rounded-full px-2 py-1 text-[0.63rem] font-semibold uppercase tracking-wide",
            local.status === "executed" ? "bg-[#dbe8d8] text-[#365a34]" :
              local.status === "declined" ? "bg-[#eadbd6] text-[#7b4438]" :
                local.status === "failed" || local.status === "stale" ? "bg-[#f1ddc4] text-[#805520]" :
                  "bg-[#e9e2d8] text-ink/70",
          )}
        >
          {local.status}
        </span>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-ink/65">{local.summary}</p>
      <FieldPreview fields={preview.fields} />

      {highRisk ? (
        <div className="mt-3 flex gap-2 rounded-2xl border border-[#e4c18d] bg-[#fff4df] p-2 text-xs text-[#725119]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          High-risk action. Type APPROVE before confirming.
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setShowPayload((value) => !value)}
        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ink/45 transition hover:text-ink/65"
      >
        <ChevronDown className={clsx("h-3.5 w-3.5 transition", showPayload && "rotate-180")} />
        {showPayload ? "Hide advanced details" : "Advanced details"}
      </button>
      {showPayload ? (
        <pre className="mt-2 max-h-48 overflow-auto rounded-2xl border border-[#ded4c7] bg-[#eee6da]/70 p-3 text-[11px] leading-relaxed text-ink/60">
          {technicalPayload}
        </pre>
      ) : null}

      {highRisk && pending ? (
        <input
          value={confirmationText}
          onChange={(event) => setConfirmationText(event.target.value)}
          placeholder="Type APPROVE"
          className="mt-3 h-10 w-full rounded-2xl border border-[#d8cfc2] bg-white px-3 text-sm outline-none focus:border-accent"
        />
      ) : null}

      {pending ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void decide("approve")}
            disabled={Boolean(busy) || (highRisk && confirmationText !== "APPROVE")}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-3 text-sm font-medium text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {busy === "approve" ? "Approving" : "Approve once"}
          </button>
          <button
            type="button"
            onClick={() => void decide("always")}
            disabled={Boolean(busy) || (highRisk && confirmationText !== "APPROVE")}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#d8cfc2] bg-white px-3 text-sm font-medium text-ink disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {busy === "always" ? "Saving rule" : "Always allow"}
          </button>
          <button
            type="button"
            onClick={() => void decide("decline")}
            disabled={Boolean(busy)}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#d8cfc2] bg-white/80 px-3 text-sm font-medium text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            {busy === "decline" ? "Declining" : "Decline"}
          </button>
        </div>
      ) : null}
      {!pending && ["failed", "stale", "declined", "expired", "approved"].includes(local.status) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void retryProposal()}
            disabled={retryBusy}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {retryBusy ? "Retrying" : "Retry"}
          </button>
          {local.actionType === "execute_draft" ? (
            <button
              type="button"
              onClick={() => setEditing((value) => !value)}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-[#d8cfc2] bg-white/80 px-3 text-sm font-medium text-ink"
            >
              {editing ? "Cancel edit" : "Edit draft"}
            </button>
          ) : null}
        </div>
      ) : null}

      {editing && local.actionType === "execute_draft" ? (
        <div className="mt-3 space-y-2 rounded-2xl border border-[#e2d8ca] bg-white/70 p-3">
          <input
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            className="h-9 w-full rounded-xl border border-[#d8cfc2] bg-white px-3 text-sm"
            placeholder="Draft title"
          />
          <textarea
            value={draftSummary}
            onChange={(event) => setDraftSummary(event.target.value)}
            className="min-h-20 w-full rounded-xl border border-[#d8cfc2] bg-white px-3 py-2 text-sm"
            placeholder="Draft summary"
          />
          <textarea
            value={draftPayloadText}
            onChange={(event) => setDraftPayloadText(event.target.value)}
            className="min-h-28 w-full rounded-xl border border-[#d8cfc2] bg-white px-3 py-2 font-mono text-xs"
            placeholder="Draft payload JSON"
          />
          <button
            type="button"
            onClick={() => void saveDraftEdit()}
            disabled={editBusy}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-accent px-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {editBusy ? "Saving" : "Save draft"}
          </button>
        </div>
      ) : null}
    </article>
  );
}
