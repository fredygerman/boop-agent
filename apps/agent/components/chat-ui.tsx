"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import clsx from "clsx";
import { Bell, CheckCircle2, CreditCard, ListChecks, Send, Server, Sparkles, Users, Wrench, XCircle } from "lucide-react";
import type { ActionProposalDTO, AgentCategory, AgentIntent, ConversationEventDTO, ConversationTimelineItemDTO, ToolEventDTO } from "@boop/types";
import { ProposalCard } from "./proposal-card";

type Category = {
  id: AgentCategory;
  label: string;
  icon: ComponentType<{ className?: string }>;
};

type IntentAction = {
  id: AgentIntent;
  label: string;
  prefill: string;
  detail: string;
};

function normalizeAssistantText(content: string): string {
  return content
    .replace(/\r\n/g, "\n")
    .replace(/\s+Sources:\s*/i, "\n\nSources:\n")
    .replace(/(https?:\/\/\S+)\s+(?=https?:\/\/)/g, "$1\n")
    .replace(/\s+(-\s+\*\*)/g, "\n$1")
    .replace(/\s+(\*\*[^*]{2,80}:\*\*)\s*/g, "\n\n$1\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={`${match.index}-strong`} className="font-semibold text-ink">{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <a
          key={`${match.index}-link`}
          href={token}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-accent underline decoration-accent/30 underline-offset-2"
        >
          {formatHost(token)}
        </a>,
      );
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function AssistantMessage({ content }: { content: string }) {
  const lines = normalizeAssistantText(content).split("\n");
  const elements: ReactNode[] = [];
  let bullets: string[] = [];
  let sources: string[] = [];
  let inSources = false;

  const flushBullets = () => {
    if (!bullets.length) return;
    elements.push(
      <ul key={`bullets-${elements.length}`} className="my-2 space-y-1.5">
        {bullets.map((bullet, index) => (
          <li key={`${bullet}-${index}`} className="flex gap-2 leading-relaxed">
            <span className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
            <span>{renderInline(bullet)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushBullets();
      continue;
    }

    if (/^sources:?$/i.test(line)) {
      flushBullets();
      inSources = true;
      continue;
    }

    if (inSources) {
      const found = line.match(/https?:\/\/\S+/g);
      if (found) sources.push(...found);
      continue;
    }

    if (line.startsWith("- ")) {
      bullets.push(line.slice(2).trim());
      continue;
    }

    flushBullets();
    const heading = line.match(/^\*\*([^*]+):\*\*$/);
    if (heading) {
      elements.push(
        <p key={`heading-${elements.length}`} className="mt-3 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-accent/80 first:mt-0">
          {heading[1]}
        </p>,
      );
    } else {
      elements.push(
        <p key={`paragraph-${elements.length}`} className="leading-relaxed">
          {renderInline(line)}
        </p>,
      );
    }
  }

  flushBullets();

  if (sources.length) {
    elements.push(
      <div key="sources" className="mt-3 rounded-xl border border-[#d8cfc2] bg-[#fbf8f1]/80 p-2">
        <p className="mb-1 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-ink/45">Sources</p>
        <div className="flex flex-wrap gap-1.5">
          {[...new Set(sources)].map((source) => (
            <a
              key={source}
              href={source}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-[#d8cfc2] bg-white/75 px-2 py-1 text-[11px] font-medium text-accent transition hover:border-accent/40"
            >
              {formatHost(source)}
            </a>
          ))}
        </div>
      </div>,
    );
  }

  return <div className="space-y-1.5">{elements}</div>;
}

function ToolEventLine({ event }: { event: ToolEventDTO }) {
  const actor = event.scope === "agent" ? event.agentName ?? "Worker" : "Agent";
  const account = event.accounts?.length ? ` · ${event.accounts.join(", ")}` : "";

  return (
    <div className="flex items-center gap-2 py-0.5 text-[11px] text-ink/45">
      <Wrench className="h-3 w-3 shrink-0 text-accent/55" />
      <span className="min-w-0 truncate">
        <span className="font-medium text-ink/55">{actor}</span>
        <span> used </span>
        <span className="font-medium text-ink/60">{event.label}</span>
        <span>{account}</span>
      </span>
    </div>
  );
}

function ToolEventGroup({
  events,
  open,
  onToggle,
}: {
  events: ToolEventDTO[];
  open: boolean;
  onToggle: () => void;
}) {
  if (events.length === 0) return null;

  return (
    <div className="max-w-[92%] py-1 md:max-w-[78%]">
      <button
        type="button"
        onClick={onToggle}
        className="mb-1 text-[11px] font-medium text-ink/40 transition hover:text-ink/60"
      >
        {open ? "Hide" : "Show"} tool calls · {events.length}
      </button>
      {open ? (
        <div className="space-y-0.5">
          {events.slice(-8).map((event) => (
            <ToolEventLine key={event.id} event={event} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ThinkingLine() {
  return (
    <div className="flex max-w-[92%] items-center gap-2 py-1 text-[12px] text-ink/45 md:max-w-[78%]">
      <span className="relative flex h-2.5 w-5 items-center">
        <span className="absolute left-0 h-1.5 w-1.5 animate-pulse rounded-full bg-accent/45" />
        <span className="absolute left-2 h-1.5 w-1.5 animate-pulse rounded-full bg-accent/45 [animation-delay:160ms]" />
        <span className="absolute left-4 h-1.5 w-1.5 animate-pulse rounded-full bg-accent/45 [animation-delay:320ms]" />
      </span>
      <span>Thinking through it</span>
    </div>
  );
}

function ReceiptLine({ event }: { event: ConversationEventDTO }) {
  const failed = event.type === "error" || event.payload.status === "failed";
  const summary = typeof event.payload.summary === "string"
    ? event.payload.summary
    : failed ? "Failed · Could not complete action" : "Approved · Action completed";

  return (
    <div className={clsx(
      "flex max-w-[92%] items-center gap-2 rounded-full px-3 py-1.5 text-xs md:max-w-[78%]",
      failed ? "bg-[#fff1df] text-[#805520]" : "bg-[#eaf1e5] text-[#365a34]",
    )}>
      {failed ? <XCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
      <span className="truncate">{summary}</span>
    </div>
  );
}

const categories: Category[] = [
  { id: "finance", label: "Finance", icon: CreditCard },
  { id: "clients", label: "Clients", icon: Users },
  { id: "tasks", label: "Tasks", icon: ListChecks },
  { id: "servers", label: "Servers", icon: Server },
  { id: "reminders", label: "Reminders", icon: Bell },
];

const actionsByCategory: Record<AgentCategory, IntentAction[]> = {
  finance: [
    { id: "create_engagement", label: "Create engagement", prefill: "Create engagement: title, currency, money received, expenses, cuts, payables", detail: "Track a side-business ledger" },
    { id: "add_income", label: "Add income", prefill: "Add income: ", detail: "Log money received" },
    { id: "add_expense", label: "Add expense", prefill: "Add expense: amount, category, vendor, date", detail: "Capture a cost" },
    { id: "record_client_payment", label: "Record client payment", prefill: "Record client payment: client, amount, invoice, payment method", detail: "Mark payment context" },
    { id: "check_overdue_invoices", label: "Check overdue invoices", prefill: "Check overdue invoices", detail: "Quick finance status" },
    { id: "schedule_payment_reminder", label: "Schedule payment reminder", prefill: "Schedule payment reminder for: client, invoice, due date", detail: "Prepare a reminder" },
    { id: "create_approval_request", label: "Create approval request", prefill: "Create approval request for: ", detail: "Ask before action" },
  ],
  clients: [
    { id: "add_client_note", label: "Add client note", prefill: "Add client note: client, note", detail: "Save context" },
    { id: "create_deal", label: "Create deal", prefill: "Create deal: client, amount, stage, next step", detail: "Capture opportunity" },
    { id: "follow_up_client", label: "Follow up", prefill: "Follow up with client: ", detail: "Prepare next touch" },
  ],
  tasks: [
    { id: "create_task", label: "Create task", prefill: "Create task: ", detail: "Add work quickly" },
    { id: "plan_day", label: "Plan my day", prefill: "Plan my day around: ", detail: "Prioritize now" },
  ],
  servers: [
    { id: "check_server_health", label: "Check server health", prefill: "Check server health for: ", detail: "Inspect status" },
    { id: "investigate_error", label: "Investigate error", prefill: "Investigate error: server, service, symptom", detail: "Start diagnosis" },
  ],
  reminders: [
    { id: "create_reminder", label: "Create reminder", prefill: "Remind me to: ", detail: "Personal reminder" },
  ],
  approvals: [
    { id: "review_approvals", label: "Review approvals", prefill: "Review pending approvals", detail: "Decision queue" },
    { id: "create_approval_request", label: "Create approval", prefill: "Create approval request for: ", detail: "Draft gate" },
  ],
};

export function ChatUI({
  initialConversationId,
  initialTimeline,
}: {
  initialConversationId: string;
  initialTimeline: ConversationTimelineItemDTO[];
}) {
  const [timeline, setTimeline] = useState(initialTimeline);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<AgentCategory | null>(null);
  const [selectedIntent, setSelectedIntent] = useState<AgentIntent | null>(null);
  const [openToolGroups, setOpenToolGroups] = useState<Record<string, boolean>>({});
  const [pendingToolsOpen, setPendingToolsOpen] = useState(true);
  const [pendingToolEvents, setPendingToolEvents] = useState<ToolEventDTO[]>([]);
  const [visibleGroupCount, setVisibleGroupCount] = useState(40);
  const pendingToolEventsRef = useRef<ToolEventDTO[]>([]);
  const wsQueueRef = useRef<ToolEventDTO[]>([]);
  const wsFlushTimerRef = useRef<number | null>(null);

  const activeActions = useMemo(
    () => (selectedCategory ? actionsByCategory[selectedCategory] : []),
    [selectedCategory],
  );

  function appendToolEvents(events: ToolEventDTO[]) {
    if (events.length === 0) return;
    setPendingToolsOpen(true);
    setPendingToolEvents((prev) => {
      const seen = new Set(prev.map((event) => event.id));
      const next = [...prev];
      for (const event of events) {
        if (!seen.has(event.id)) {
          seen.add(event.id);
          next.push(event);
        }
      }
      const trimmed = next.slice(-30);
      pendingToolEventsRef.current = trimmed;
      return trimmed;
    });
  }

  function flushQueuedToolEvents() {
    if (wsFlushTimerRef.current !== null) {
      window.clearTimeout(wsFlushTimerRef.current);
      wsFlushTimerRef.current = null;
    }
    if (wsQueueRef.current.length === 0) return;
    const batch = wsQueueRef.current;
    wsQueueRef.current = [];
    appendToolEvents(batch);
  }

  function queueToolEvents(events: ToolEventDTO[]) {
    if (events.length === 0) return;
    wsQueueRef.current.push(...events);
    if (wsFlushTimerRef.current !== null) return;
    wsFlushTimerRef.current = window.setTimeout(() => {
      flushQueuedToolEvents();
    }, 120);
  }

  function resetPendingToolEvents() {
    pendingToolEventsRef.current = [];
    setPendingToolEvents([]);
  }

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_API_WS_URL ?? "ws://localhost:3456/ws";
    let socket: WebSocket | null = null;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      return;
    }

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { event?: string; data?: ToolEventDTO };
        if (payload.event !== "tool_event" || !payload.data) return;
        if (payload.data.conversationId && payload.data.conversationId !== initialConversationId) return;
        queueToolEvents([payload.data]);
      } catch {
        // Tool visibility should never interrupt chat.
      }
    };

    return () => {
      if (wsFlushTimerRef.current !== null) {
        window.clearTimeout(wsFlushTimerRef.current);
        wsFlushTimerRef.current = null;
      }
      wsQueueRef.current = [];
      socket?.close();
    };
  }, [initialConversationId]);

  function chooseIntent(action: IntentAction) {
    setSelectedIntent(action.id);
    setInput(action.prefill);
  }

  async function send() {
    if (!input.trim() || busy) return;
    const content = input.trim();
    const category = selectedCategory;
    const intent = selectedIntent;
    setInput("");
    setSelectedCategory(null);
    setSelectedIntent(null);
    setOpenToolGroups({});
    setPendingToolsOpen(true);
    setVisibleGroupCount(40);
    resetPendingToolEvents();
    setBusy(true);
    const localTurnId = `local_turn_${Date.now()}`;
    const localMessageId = `local_${Date.now()}`;
    const sentAt = new Date().toISOString();
    setTimeline((prev) => [
      ...prev,
      {
        id: `message:${localMessageId}`,
        type: "message",
        turnId: localTurnId,
        at: sentAt,
        message: {
          id: localMessageId,
          conversationId: initialConversationId,
          role: "user",
          content,
          createdAt: sentAt,
        },
      },
    ]);

    let payload: any = null;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conversationId: initialConversationId,
          content,
          category: category ?? undefined,
          intent: intent ?? undefined,
          source: intent ? "quick_action" : "chat",
        }),
      });
      payload = await res.json();
    } catch {
      payload = null;
    }

    const assistantId = `assistant_${Date.now()}`;
    const responseToolEvents = payload?.ok ? payload.data.toolEvents ?? [] : [];
    const seenToolIds = new Set<string>();
    const finalToolEvents = [...pendingToolEventsRef.current, ...responseToolEvents].filter((event) => {
      if (seenToolIds.has(event.id)) return false;
      seenToolIds.add(event.id);
      return true;
    });
    const finalAt = new Date().toISOString();
    const serverTurnId = payload?.ok ? payload.data.turnId ?? finalToolEvents[0]?.turnId ?? localTurnId : localTurnId;
    const finalItems: ConversationTimelineItemDTO[] = [
      ...finalToolEvents.map((event) => ({
        id: `event:${event.id}`,
        type: "tool_event" as const,
        turnId: event.turnId ?? serverTurnId,
        at: event.createdAt,
        event,
      })),
      ...(payload?.ok ? (payload.data.proposals ?? []).map((proposal: ActionProposalDTO) => ({
        id: `proposal:${proposal.id}`,
        type: "proposal" as const,
        turnId: serverTurnId,
        at: proposal.createdAt,
        proposal,
      })) : []),
      {
        id: `message:${assistantId}`,
        type: "message" as const,
        turnId: serverTurnId,
        at: finalAt,
        message: {
          id: assistantId,
          conversationId: initialConversationId,
          role: "assistant",
          content: payload?.ok ? payload.data.reply ?? "No response" : "I could not send that. Try again in a moment.",
          createdAt: finalAt,
        },
      },
    ];
    setTimeline((prev) => [
      ...prev.map((item) => (
        item.id === `message:${localMessageId}` ? { ...item, turnId: serverTurnId } : item
      )),
      ...finalItems,
    ]);
    resetPendingToolEvents();
    setPendingToolsOpen(false);
    setBusy(false);
  }

  function updateProposal(messageId: string, proposal: ActionProposalDTO) {
    setTimeline((prev) => prev.map((item) => (
      item.id === messageId && item.type === "proposal" ? { ...item, proposal } : item
    )));
  }

  const groupedTimeline = useMemo(() => {
    const groups: Array<{ id: string; items: ConversationTimelineItemDTO[] }> = [];
    const byTurn = new Map<string, { id: string; items: ConversationTimelineItemDTO[] }>();
    for (const item of timeline) {
      const key = item.turnId ?? item.id;
      let group = byTurn.get(key);
      if (!group) {
        group = { id: key, items: [] };
        byTurn.set(key, group);
        groups.push(group);
      }
      group.items.push(item);
    }
    return groups;
  }, [timeline]);
  const visibleGroups = useMemo(() => {
    if (groupedTimeline.length <= visibleGroupCount) return groupedTimeline;
    return groupedTimeline.slice(-visibleGroupCount);
  }, [groupedTimeline, visibleGroupCount]);

  return (
    <div
      className={clsx(
        "grid h-[calc(100vh-1.5rem)] min-h-[38rem] gap-3 md:h-[calc(100vh-2.5rem)]",
        selectedCategory ? "lg:grid-cols-[minmax(0,1fr)_19rem]" : "lg:grid-cols-1",
      )}
    >
      <section className="flex min-h-0 flex-col gap-3 rounded-[1.5rem] border border-[#d8cfc2] bg-[#f8f5ef]/90 p-3 shadow-calm backdrop-blur">
        <div className="rounded-[1.35rem] border border-[#ddd3c5] bg-[#fbf8f1]/85 px-4 py-3">
          <p className="text-xs uppercase tracking-[0.16em] text-accent/70">Chat</p>
          <h2 className="mt-1 text-xl font-semibold">Ask, capture, decide later.</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink/60">
            Keep the main thread light. Finance details and sensitive proposal queues live on their own pages.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((category) => {
            const Icon = category.icon;
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(active ? null : category.id)}
                className={clsx(
                  "flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition",
                  active
                    ? "border-[#74644f] bg-[#74644f] text-white"
                    : "border-[#ddd3c5] bg-white/75 text-ink hover:border-[#b8aa96]",
                )}
              >
                <Icon className="h-4 w-4" />
                {category.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-auto pb-2 pr-1">
          {timeline.length === 0 ? (
            <div className="flex h-full min-h-[14rem] items-center justify-center text-center">
              <div>
                <Sparkles className="mx-auto h-7 w-7 text-accent" />
                <p className="mt-3 text-sm text-ink/65">Choose a mode or start typing.</p>
              </div>
            </div>
          ) : null}
          {groupedTimeline.length > visibleGroups.length ? (
            <div className="sticky top-0 z-10 flex justify-center pb-1">
              <button
                type="button"
                onClick={() => setVisibleGroupCount((value) => value + 40)}
                className="rounded-full border border-[#d8cfc2] bg-white/80 px-3 py-1 text-xs text-ink/65"
              >
                Load older messages
              </button>
            </div>
          ) : null}
          {visibleGroups.map((group) => {
            const toolEvents = group.items
              .filter((item): item is Extract<ConversationTimelineItemDTO, { type: "tool_event" }> => item.type === "tool_event")
              .map((item) => item.event);
            return (
              <div key={group.id} className="space-y-2">
                {group.items.map((item) => {
                  if (item.type === "tool_event") return null;
                  if (item.type === "proposal") {
                    return (
                      <ProposalCard
                        key={item.id}
                        proposal={item.proposal}
                        onResolved={(next) => updateProposal(item.id, next)}
                      />
                    );
                  }
                  if (item.type === "receipt" || item.type === "error") {
                    return <ReceiptLine key={item.id} event={item.event} />;
                  }
                  if (item.type === "status") {
                    const label = typeof item.event.payload.summary === "string" ? item.event.payload.summary : "Working";
                    return <div key={item.id} className="text-xs text-ink/45">{label}</div>;
                  }
                  const message = item.message;
                  return (
                    <div key={item.id} className={message.role === "user" ? "text-right" : "text-left"}>
	                      {message.role === "assistant" && toolEvents.length ? (
                        <ToolEventGroup
                          events={toolEvents}
                          open={Boolean(openToolGroups[group.id])}
                          onToggle={() => setOpenToolGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
                        />
                      ) : null}
                      <div
                        className={message.role === "user"
                          ? "ml-auto inline-block max-w-[85%] whitespace-pre-wrap rounded-2xl bg-accent px-3 py-2 text-sm leading-relaxed text-white"
                          : "inline-block max-w-[92%] rounded-[1.25rem] border border-[#ded4c7] bg-[#f1eadf] px-3.5 py-3 text-sm text-ink shadow-[0_12px_32px_rgba(70,57,42,0.08)] md:max-w-[78%]"}
                      >
                        {message.role === "assistant" ? <AssistantMessage content={message.content} /> : message.content}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          {busy ? (
            <>
              <ToolEventGroup
                events={pendingToolEvents}
                open={pendingToolsOpen}
                onToggle={() => setPendingToolsOpen((value) => !value)}
              />
              <ThinkingLine />
            </>
          ) : null}
        </div>

        <div className="shrink-0 rounded-[1.25rem] border border-[#d8cfc2] bg-white/90 p-2">
          {selectedIntent ? (
            <div className="mb-2 flex items-center justify-between px-1 text-xs text-ink/60">
              <span>{selectedCategory} / {selectedIntent.replaceAll("_", " ")}</span>
              <button type="button" onClick={() => setSelectedIntent(null)} className="font-medium text-accent">
                Clear
              </button>
            </div>
          ) : null}
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={busy ? "You can keep typing while I work" : "Ask your agent anything"}
              className="h-11 min-w-0 flex-1 rounded-2xl border border-transparent bg-transparent px-2 text-sm outline-none focus:border-[#d8cfc2]"
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy || !input.trim()}
              aria-label="Send message"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-white disabled:opacity-50"
            >
              {busy ? (
                <span className="h-4 w-4 animate-pulse rounded-full border border-white/50" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </section>

      <aside
        className={clsx(
          "rounded-[1.5rem] border border-[#d8cfc2] bg-[#fbf8f1]/95 p-3 shadow-calm transition lg:static",
          selectedCategory ? "fixed inset-x-3 bottom-3 z-20 max-h-[70vh] overflow-auto lg:inset-auto lg:block lg:max-h-none" : "hidden",
        )}
      >
        {selectedCategory ? (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">{categories.find((item) => item.id === selectedCategory)?.label} actions</p>
              <button type="button" onClick={() => setSelectedCategory(null)} className="text-xs font-medium text-accent lg:hidden">
                Close
              </button>
            </div>
            <div className="grid gap-2">
              {activeActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => chooseIntent(action)}
                  className="rounded-2xl border border-[#e1d7c9] bg-white/80 px-3 py-2 text-left transition hover:border-[#b7a894] hover:bg-white"
                >
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    <CreditCard className="h-4 w-4 text-accent" />
                    {action.label}
                  </span>
                  <span className="mt-1 block text-xs text-ink/55">{action.detail}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="hidden h-full min-h-[18rem] items-center justify-center text-center text-sm text-ink/55 lg:flex">
            Pick a category to load quick actions.
          </div>
        )}
      </aside>
    </div>
  );
}
