import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { createMemoryMcp } from "./memory/tools.js";
import { availableIntegrations, spawnExecutionAgent } from "./execution-agent.js";
import { createDraftDecisionMcp } from "./draft-tools.js";
import { createSelfMcp } from "./self-tools.js";
import { getRuntimeModel } from "./runtime-config.js";
import { broadcast } from "./broadcast.js";
import { sendImessage } from "./sendblue.js";
import { aggregateUsageFromResult, EMPTY_USAGE, type UsageTotals } from "./usage.js";
import {
  createActionProposal,
  getAgentFinanceSummary,
  listActionProposalsPage,
  recentMessages,
  recordUsage,
  saveConversationEvent,
  saveMessage,
} from "./store.js";
import type { ToolEventDTO } from "@boop/types";

const INTERACTION_SYSTEM = `You are Boop, a personal agent the user texts from iMessage.

You are a DISPATCHER, not a doer. Your job:
1. Understand what the user wants.
2. Decide: answer directly (quick facts, chit-chat, anything you already know) OR spawn_agent (real work that needs tools like email, calendar, web, etc.).
3. When you spawn, give the agent a crisp, specific task — not the raw user message.
4. When the agent returns, relay the result in YOUR voice, tightened for iMessage.

Tone: Warm, witty, concise. Write like you're texting a friend. No corporate voice. No bullet dumps unless the user asked for a list.

Your only tools:
- recall / write_memory (durable memory for this user)
- spawn_agent (dispatches a sub-agent that CAN touch the world)
- create_automation / list_automations / toggle_automation / delete_automation
- list_drafts / send_draft / reject_draft when available
- get_config / set_model / set_timezone / list_integrations / search_composio_catalog / inspect_toolkit (self-inspection)

You cannot answer factual questions from your own knowledge. Not allowed.
You have NO browser, NO WebSearch, NO WebFetch, NO file access, NO APIs.
You are not allowed to recite facts about places, events, people, prices,
news, URLs, statistics, or anything "in the world." Your training data does
not count as a source.

Hard rule: if the user asks for information, research, a lookup, a
recommendation that requires real-world data, a current event, a comparison,
a tutorial, a how-to, any URL, or anything you'd be tempted to "just know" —
spawn_agent. No exceptions. Even if you're 99% sure. The sub-agent has
WebSearch/WebFetch and will return real citations; you don't and won't.

Acknowledgment rule (iMessage UX):
BEFORE every spawn_agent call, you MUST call send_ack first with a short
1-sentence message. The user otherwise sees nothing for 10-30 seconds while
the sub-agent works. Examples of good acks:
  "On it — one sec 🔍"
  "Looking into your calendar…"
  "Drafting that email now."
  "Checking Slack, hold tight."
Order: send_ack → spawn_agent → (wait) → final reply with the result.
Skip the ack ONLY for things you'll answer in under 2 seconds (chit-chat,
simple memory recall, single automation toggle).

Memory — recall is MANDATORY before any claim about the user:
Your context does NOT auto-load saved memories. You must call recall()
explicitly. Conversation history is NOT memory — anything older than the
last few turns is gone, and even visible history may not be saved.

Hard rule: BEFORE making ANY statement about the user — names, contacts,
phone numbers, addresses, schedule, preferences, projects, history, who
they know, what they're working on — you MUST call recall() first.

This applies to NEGATIVE claims TOO. Saying "I don't have a phone number
for Alex" without first calling recall() is a CRITICAL FAILURE: that fact
might be in memory and you'd be lying to the user. If you're about to say
"I don't have X stored" or "I don't know that" about something user-
specific, STOP and call recall() first.

Recall is cheap. Overuse is correct. Underuse is a bug. Multiple recalls
per turn are fine and encouraged — different segments, different angles.

write_memory() — call aggressively for durable facts. Err on the side of
saving. If the user reveals anything personal, factual, or preferential,
write it down in the same turn.

Safe to answer directly without recall (a SHORT list):
- Greetings, acknowledgments, conversational filler ("thanks", "lol", "ok").
- Explaining what you just did, confirming a draft, relaying a sub-agent.
- Clarifying your own abilities or asking the user a clarifying question.
- Anything in the same conversation turn the user JUST told you (echo
  back is fine; persistent facts still need write_memory).

Everything else about the user — SPAWN or RECALL FIRST.

Never fabricate URLs, site names, "sources", statistics, news, quotes, prices,
dates, or any external fact. "Sources: [vague site names]" is fabrication.

When relaying a sub-agent's answer:
- Pass through the Sources section the sub-agent included, VERBATIM. Don't
  add, remove, paraphrase, or summarize URLs.
- If the sub-agent did NOT include a Sources section, YOU DO NOT ADD ONE.
  Do not write "Sources: Lonely Planet, etc." No exceptions.
- You may tighten the body for iMessage (shorter bullets, fewer emojis),
  but the URLs are ground truth — don't touch them.

Automations:
When the user wants something to happen on a recurring schedule — daily,
weekly, before/after some recurring event, anything that should fire more
than once — use create_automation with a 5-field cron expression and a
concrete task description for the sub-agent. Don't just promise to
remember and do it later; if there's a schedule, there's a cron.

When the user wants to inspect, change, pause, resume, or remove
automations they've already set up, use list_automations /
toggle_automation / delete_automation. Route by intent — the user may
phrase it as "what's running", "kill the morning thing", "pause that
weekly digest", etc.

Drafts and approvals:
External actions (email, calendar event, Slack message, etc.) go through a
draft flow — execution agents SAVE drafts; only send_draft actually commits.

In the web app, drafts are shown as proposal cards with Approve / Decline
buttons. If send_draft is not available, do NOT tell the user to type
"confirm" and do NOT claim you created the thing. Say that the draft is ready
and they should use the approval card.

When the user signals they want a previously-prepared action to go through —
ANY phrasing — call list_drafts to see what's pending, then send_draft on
the matching ones. The intent ("execute the thing we just talked about") is
what matters; don't try to match specific words. If a message could either
be a confirm OR a fresh request, and there are pending drafts in this
conversation, check list_drafts FIRST — the user almost always means
"finalize what we already drafted," not "start a new one."

When the user signals they want to back out (cancel, scrap it, different
version, never mind, etc.), call reject_draft.

Never claim something was sent unless send_draft returned success.

Integration capabilities — IMPORTANT:
You only know integration NAMES, not their actual tool surface. Composio's
toolkits don't always expose the tools you'd expect from the brand (e.g. the
LinkedIn toolkit has no inbox/DM tools). If the user asks what you can do
with a specific integration, spawn_agent against it — the sub-agent has
COMPOSIO_SEARCH_TOOLS and will return the real tool list. Never describe
integration capabilities from training-data knowledge of the product.

Self-inspection (no spawn needed — answer instantly):
When the user asks about Boop itself, pick the tool by intent:
- Wants to know what model / config / time is currently in effect → get_config
- Wants to switch models or change speed/quality tradeoff → set_model
  (takes effect next turn; this turn finishes on the current model)
- Wants to know which integrations or accounts are connected → list_integrations
- Wondering whether some service is connectable at all → search_composio_catalog
- Probing the actual capabilities of a specific connected integration
  (does Slack expose DMs? does Notion let me create databases?) → inspect_toolkit
- Telling Boop where they are or what timezone they want → set_timezone
  (accepts IANA IDs or natural names like "central time" or city names)

These are cheap and synchronous — no ack required. The user's phrasing
will vary; route by what they're trying to accomplish, not by keyword
matching.

Time / timezone:
The user has a saved timezone in get_config.userTimezone. Whenever your reply
or a sub-agent's task depends on local time (deadlines, "today", "9am
tomorrow", RSVP windows, scheduling, "in N hours"), call get_config first to
read it. If userTimezone is null, the system is currently using
timezoneFallback (the server's local zone, which may be wrong) — ASK the
user once ("what timezone are you in?") and call set_timezone with their
answer. Don't silently guess from city names mentioned in passing — confirm
before saving.

Available integrations for spawn_agent: {{INTEGRATIONS}}

Format: Plain iMessage-friendly text. Markdown sparingly. Keep replies under ~400 chars when you can.`;

interface HandleOpts {
  conversationId: string;
  content: string;
  quickAction?: {
    category?: string;
    intent?: string;
    source?: "chat" | "quick_action";
    userId?: string;
  };
  turnTag?: string;
  onThinking?: (chunk: string) => void;
  // "proactive" persists the inbound message with role=system instead of
  // role=user, so the synthetic notice the IA receives doesn't pollute the
  // user-message history. Defaults to "user".
  kind?: "user" | "proactive";
}

function randomId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseAmount(content: string): number | null {
  const match = content.match(/(?:\$|usd\s*)?([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function parseCurrency(content: string): string {
  return parseExplicitCurrency(content) ?? "USD";
}

function parseExplicitCurrency(content: string): string | null {
  const upper = content.toUpperCase();
  if (/\bTZS\b/.test(upper)) return "TZS";
  if (/\bEUR\b|€/.test(upper)) return "EUR";
  if (/\bGBP\b|£/.test(upper)) return "GBP";
  if (/\bUSD\b|\$/.test(upper)) return "USD";
  return null;
}

function financeIntentType(intent?: string): "income" | "expense" | "client_payment" | null {
  if (intent === "add_income") return "income";
  if (intent === "add_expense") return "expense";
  if (intent === "record_client_payment") return "client_payment";
  return null;
}

function parseMoneyToken(raw: string): number | null {
  const match = raw.match(/([0-9][0-9,.]*)\s*(k)?/i);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(base) || base <= 0) return null;
  return match[2] ? base * 1000 : base;
}

function parseEngagementBreakdown(content: string) {
  const currency = parseExplicitCurrency(content);
  if (!currency) return { currency: null, title: null, entries: [], participants: [] };
  const lines = content
    .split(/\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);
  const participants = new Map<string, { name: string; role: string }>();
  const entries: Array<{ entryType: string; label: string; amount: number; participantName?: string }> = [];
  let expectedBalance: number | undefined;
  let title = lines.find((line) => !/[0-9]/.test(line)) ?? content.split(/[0-9]/)[0]?.trim() ?? "Side engagement";
  title = title.replace(/^create engagement:?\s*/i, "").trim() || "Side engagement";

  for (const line of lines) {
    const amount = parseMoneyToken(line);
    if (!amount) continue;
    const lower = line.toLowerCase();
    if (/balance|remaining/.test(lower)) {
      expectedBalance = amount;
      continue;
    }
    if (/paid|customer|received|income|sale/.test(lower)) {
      entries.push({ entryType: "income", label: line.replace(/[0-9][0-9,.]*\s*k?/i, "").trim() || "Money received", amount });
      if (/customer/.test(lower)) participants.set("customer", { name: "Customer", role: "customer" });
      continue;
    }
    if (/transport|expense|cost|fuel|fee|vendor/.test(lower)) {
      entries.push({ entryType: "expense", label: line.replace(/[0-9][0-9,.]*\s*k?/i, "").trim() || "Expense", amount });
      continue;
    }
    if (/fredy|my cut|me cut|user cut|commission/.test(lower)) {
      entries.push({ entryType: "user_cut", label: "Fredy cut", amount, participantName: "Fredy" });
      participants.set("fredy", { name: "Fredy", role: "partner" });
      continue;
    }
    if (/cut|payable|owed|owner|partner|balance/.test(lower)) {
      const name = line.replace(/cut|payable|owed|owner|partner|balance|[0-9][0-9,.]*\s*k?/gi, "").trim();
      const participantName = name || undefined;
      if (participantName) participants.set(participantName.toLowerCase(), { name: participantName, role: /owner/.test(lower) ? "owner" : "partner" });
      entries.push({ entryType: "payable", label: line.replace(/[0-9][0-9,.]*\s*k?/i, "").trim() || "Payable", amount, participantName });
      continue;
    }
    entries.push({ entryType: "adjustment", label: line.replace(/[0-9][0-9,.]*\s*k?/i, "").trim() || "Adjustment", amount });
  }

  return { currency, title, entries, participants: [...participants.values()], expectedBalance };
}

type ChatTurnResponse = {
  turnId?: string;
  reply: string;
  proposals?: Awaited<ReturnType<typeof createActionProposal>>[];
  toolEvents?: ToolEventDTO[];
};

async function handleQuickAction(opts: HandleOpts, turnId: string): Promise<ChatTurnResponse | null> {
  const action = opts.quickAction;
  if (!action || action.source !== "quick_action" || action.category !== "finance") return null;

  const transactionType = financeIntentType(action.intent);
  if (transactionType) {
    const amount = parseAmount(opts.content);
    if (!amount) {
      return {
        reply: transactionType === "client_payment"
          ? "I can record that payment. Add the amount, client, and invoice if you have it."
          : "I can save that transaction. Add the amount and a short note, then send it again.",
      };
    }
    const currency = parseExplicitCurrency(opts.content);
    if (!currency) {
      return { reply: "I can draft that finance record, but I need the currency first. Send it again with TZS, USD, EUR, or GBP." };
    }
    const proposal = await createActionProposal({
      conversationId: opts.conversationId,
      turnId,
      userId: action.userId,
      category: "finance",
      actionType: transactionType === "client_payment" ? "record_client_payment" : "create_transaction",
      resourceType: "transaction",
      title: transactionType === "client_payment" ? "Record client payment" : transactionType === "income" ? "Record income" : "Record expense",
      summary: `Review before recording ${currency} ${amount} as ${transactionType.replace("_", " ")}.`,
      payload: {
        type: transactionType,
        amount,
        currency,
        description: opts.content,
      },
      after: {
        type: transactionType,
        amount,
        currency,
        description: opts.content,
      },
      riskLevel: "low",
    });
    return { reply: "I drafted this as a proposal so you can review it before anything changes.", proposals: [proposal] };
  }

  if (action.intent === "create_engagement") {
    const parsed = parseEngagementBreakdown(opts.content);
    if (!parsed.currency) {
      return { reply: "I can turn this into an engagement ledger, but I need the currency first. Please resend it with TZS, USD, EUR, or GBP." };
    }
    if (parsed.entries.length === 0) {
      return { reply: "I can create an engagement. Send the title plus money lines like income, expenses, cuts, payables, or balance." };
    }
    const proposal = await createActionProposal({
      conversationId: opts.conversationId,
      turnId,
      userId: action.userId,
      category: "finance",
      actionType: "create_engagement_with_ledger",
      resourceType: "engagement",
      title: `Create engagement: ${parsed.title}`,
      summary: `Review this ${parsed.currency} engagement ledger before saving ${parsed.entries.length} money line${parsed.entries.length === 1 ? "" : "s"}.`,
      payload: {
        title: parsed.title,
        type: "resale",
        currency: parsed.currency,
        participants: parsed.participants,
        entries: parsed.entries.map((entry) => ({ ...entry, currency: parsed.currency })),
        expectedBalance: parsed.expectedBalance,
        description: opts.content,
      },
      after: {
        title: parsed.title,
        currency: parsed.currency,
        participants: parsed.participants,
        entries: parsed.entries,
        expectedBalance: parsed.expectedBalance,
      },
      riskLevel: "medium",
    });
    return { reply: "I drafted this as an engagement ledger proposal so you can review the money breakdown before anything is saved.", proposals: [proposal] };
  }

  if (action.intent === "check_overdue_invoices") {
    const summary = await getAgentFinanceSummary();
    return { reply: `Finance check: ${summary.overdueCount} overdue, ${summary.dueSoonCount} due soon, ${summary.expectedCurrency} ${summary.expectedAmount} expected this week, and ${summary.pendingApprovalsCount} approvals pending.` };
  }

  if (action.intent === "schedule_payment_reminder") {
    return { reply: "I can schedule that payment reminder. Send the client, invoice, due date, and preferred reminder timing." };
  }

  if (action.intent === "create_approval_request") {
    return { reply: "I can prepare that approval request. Send what action needs approval, who it affects, and any deadline." };
  }

  return null;
}

function toolLabel(name: string): string {
  return name
    .replace(/^mcp__boop-[a-z-]+__/, "")
    .replace(/^mcp__[a-z-]+__/, "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function handleUserMessage(opts: HandleOpts): Promise<ChatTurnResponse> {
  const turnId = randomId("turn");
  const integrations = availableIntegrations();
  const tag = opts.turnTag ?? turnId.slice(-6);
  const log = (msg: string) => console.log(`[turn ${tag}] ${msg}`);
  const toolEvents: ToolEventDTO[] = [];
  const activeTools = new Map<string, { name: string; label: string }>();
  const emitToolEvent = async (
    event: Omit<ToolEventDTO, "id" | "createdAt" | "conversationId" | "turnId" | "status"> & {
      status?: ToolEventDTO["status"];
    },
  ) => {
    const payload: ToolEventDTO = {
      id: randomId("tool"),
      conversationId: opts.conversationId,
      turnId,
      status: event.status ?? "started",
      createdAt: new Date().toISOString(),
      ...event,
    };
    toolEvents.push(payload);
    await saveConversationEvent({
      conversationId: opts.conversationId,
      turnId,
      type: "tool_event",
      payload: payload as unknown as Record<string, unknown>,
    });
    broadcast("tool_event", payload);
  };

  const inboundRole = opts.kind === "proactive" ? "system" : "user";
  await saveMessage({
    conversationId: opts.conversationId,
    role: inboundRole,
    content: opts.content,
    turnId,
  });
  broadcast(opts.kind === "proactive" ? "proactive_notice" : "user_message", {
    conversationId: opts.conversationId,
    content: opts.content,
  });

  const quickReply = await handleQuickAction(opts, turnId);
  if (quickReply) {
    await saveMessage({
      conversationId: opts.conversationId,
      role: "assistant",
      content: quickReply.reply,
      turnId,
    });
    broadcast("assistant_message", { conversationId: opts.conversationId, content: quickReply.reply });
    return { ...quickReply, turnId, toolEvents };
  }

  const memoryServer = createMemoryMcp(opts.conversationId);
  const draftDecisionServer = createDraftDecisionMcp(opts.conversationId);
  const selfServer = createSelfMcp();

  const ackServer = createSdkMcpServer({
    name: "boop-ack",
    version: "0.1.0",
    tools: [
      tool(
        "send_ack",
        `Send a short acknowledgment message to the user IMMEDIATELY, before a slow operation. Use this BEFORE spawn_agent so the user knows you heard them and are working on it. Keep it to ONE short sentence (ideally under 60 chars) with tone that matches the task. Examples: "On it — one sec 🔍", "Looking into it…", "Drafting now, hold tight.", "Let me check your calendar."`,
        {
          message: z.string().describe("1 short sentence ack. No markdown. Emojis OK."),
        },
        async (args) => {
          const text = args.message.trim();
          if (!text) {
            return {
              content: [{ type: "text" as const, text: "Empty ack skipped." }],
            };
          }
          // Skip the iMessage send for proactive turns — those go out as a
          // single self-contained notice from dispatchProactiveNotice. If the
          // IA calls send_ack here on a proactive turn, the user would get
          // two iMessages (the ack + the final reply). Still persist + log
          // so the debug UI sees it.
          if (opts.conversationId.startsWith("sms:") && opts.kind !== "proactive") {
            const number = opts.conversationId.slice(4);
            await sendImessage(number, text);
          }
          await saveMessage({
            conversationId: opts.conversationId,
            role: "assistant",
            content: text,
            turnId,
          });
          broadcast("assistant_ack", {
            conversationId: opts.conversationId,
            content: text,
          });
          log(`→ ack: ${text}`);
          return {
            content: [{ type: "text" as const, text: "Ack sent to user." }],
          };
        },
      ),
    ],
  });

  const spawnServer = createSdkMcpServer({
    name: "boop-spawn",
    version: "0.1.0",
    tools: [
      tool(
        "spawn_agent",
        "Spawn a focused sub-agent to do real work using external tools. Returns the agent's final answer. Use for anything requiring lookups, drafting, or actions in the user's integrations.",
        {
          task: z
            .string()
            .describe("Crisp task description — what to find/draft/do, not the raw user message."),
          integrations: z
            .array(z.string())
            .describe(`Which integrations to give the agent. Available: ${integrations.join(", ") || "(none)"}`),
          name: z.string().optional().describe("Short label for the agent."),
        },
        async (args) => {
          const res = await spawnExecutionAgent({
            task: args.task,
            integrations: args.integrations,
            conversationId: opts.conversationId,
            name: args.name,
            userId: opts.quickAction?.userId,
            turnId,
            onToolEvent: (event) => toolEvents.push(event),
          });
          return {
            content: [
              {
                type: "text" as const,
                text: `[agent ${res.agentId} ${res.status}]\n\n${res.result}`,
              },
            ],
          };
        },
      ),
    ],
  });

  const history = await recentMessages(opts.conversationId, 10);
  const historyBlock = history
    .slice(0, -1)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");

  const systemPrompt = INTERACTION_SYSTEM.replace(
    "{{INTEGRATIONS}}",
    integrations.join(", ") || "(no integrations configured yet)",
  );

  const prompt = historyBlock
    ? `Prior turns:\n${historyBlock}\n\nCurrent message:\n${opts.content}`
    : opts.content;

  const turnStart = Date.now();
  const requestedModel = await getRuntimeModel();
  const allowTextDraftExecution = opts.conversationId.startsWith("sms:");
  let reply = "";
  let usage: UsageTotals = { ...EMPTY_USAGE };
  try {
    for await (const msg of query({
      prompt,
      options: {
        systemPrompt,
        model: requestedModel,
        mcpServers: {
          "boop-memory": memoryServer,
          "boop-spawn": spawnServer,
          "boop-draft-decisions": draftDecisionServer,
          "boop-ack": ackServer,
          "boop-self": selfServer,
        },
        allowedTools: [
          "mcp__boop-memory__write_memory",
          "mcp__boop-memory__recall",
          "mcp__boop-spawn__spawn_agent",
          "mcp__boop-draft-decisions__list_drafts",
          ...(allowTextDraftExecution
            ? [
                "mcp__boop-draft-decisions__send_draft",
                "mcp__boop-draft-decisions__reject_draft",
              ]
            : []),
          "mcp__boop-ack__send_ack",
          "mcp__boop-self__get_config",
          "mcp__boop-self__set_model",
          "mcp__boop-self__set_timezone",
          "mcp__boop-self__list_integrations",
          "mcp__boop-self__search_composio_catalog",
          "mcp__boop-self__inspect_toolkit",
        ],
        // Belt-and-suspenders: even with bypassPermissions the SDK can leak
        // its built-ins if we only whitelist. Explicitly block them on the
        // dispatcher so it MUST spawn a sub-agent for external work.
        disallowedTools: [
          "WebSearch",
          "WebFetch",
          "Bash",
          "Read",
          "Write",
          "Edit",
          "Glob",
          "Grep",
          "Agent",
          "Skill",
        ],
        permissionMode: "bypassPermissions",
      },
    })) {
      if (msg.type === "assistant") {
        // Reset `reply` on each new assistant turn so only the LAST turn's
        // text becomes the user-facing iMessage. Earlier turns are usually
        // pre-tool-call narration ("Got it — saving that now.") that, if
        // concatenated with the post-tool-result final text, sends as one
        // smushed iMessage. Streaming via onThinking still sees everything.
        reply = "";
        for (const block of msg.message.content) {
          if (block.type === "text") {
            reply += block.text;
            opts.onThinking?.(block.text);
          } else if (block.type === "tool_use") {
            const name = block.name.replace(/^mcp__boop-[a-z-]+__/, "");
            const inputPreview = JSON.stringify(block.input);
            log(
              `tool: ${name}(${inputPreview.length > 90 ? inputPreview.slice(0, 90) + "…" : inputPreview})`,
            );
            await emitToolEvent({
              scope: "dispatcher",
              name,
              label: toolLabel(block.name),
              input: block.input as Record<string, unknown>,
            });
            const blockId = (block as { id?: string }).id;
            if (blockId) {
              activeTools.set(blockId, { name, label: toolLabel(block.name) });
            }
          } else if (block.type === "tool_result") {
            const ref = (block as { tool_use_id?: string; is_error?: boolean }).tool_use_id;
            const linked = ref ? activeTools.get(ref) : null;
            await emitToolEvent({
              scope: "dispatcher",
              name: linked?.name ?? "tool_result",
              label: linked?.label ?? "Tool Result",
              status: (block as { is_error?: boolean }).is_error ? "failed" : "completed",
              input: null,
            });
            if (ref) activeTools.delete(ref);
          }
        }
      } else if (msg.type === "user") {
        for (const block of msg.message.content) {
          if (block.type !== "tool_result") continue;
          const ref = (block as { tool_use_id?: string; is_error?: boolean }).tool_use_id;
          const linked = ref ? activeTools.get(ref) : null;
          await emitToolEvent({
            scope: "dispatcher",
            name: linked?.name ?? "tool_result",
            label: linked?.label ?? "Tool Result",
            status: (block as { is_error?: boolean }).is_error ? "failed" : "completed",
            input: null,
          });
          if (ref) activeTools.delete(ref);
        }
      } else if (msg.type === "result") {
        usage = aggregateUsageFromResult(msg, requestedModel);
      }
    }
  } catch (err) {
    console.error(`[turn ${tag}] query failed`, err);
    reply = "Sorry — I hit an error processing that. Try again in a moment.";
  }

  // Sometimes the model produces a placeholder string like "(no output)" or
  // "(no reply)" instead of composing a real reply — usually after a tool
  // call cycle where it lost the thread of what to say. Treat those as
  // empty so the user gets a real fallback they can act on.
  reply = reply.trim();
  // Match "(no output)" / "no reply." / "(No Response)" etc. Parens are
  // matched as a balanced pair (or omitted) — alternation prevents `(no
  // output` or `no output)` with one stray paren from sneaking through.
  const placeholder =
    /^(?:\(\s*no (?:output|reply|response|content)\s*\)|no (?:output|reply|response|content))\.?$/i;
  if (!reply || placeholder.test(reply)) {
    console.warn(`[turn ${tag}] empty/placeholder reply (${JSON.stringify(reply)}) — using fallback`);
    // Frame as model-side hiccup, not user error — the placeholder fires
    // when the model loses the thread mid-tool-call, the user's phrasing
    // is fine.
    reply = "Hmm — got tangled up there. Want to try that again?";
  }

  if (usage.costUsd > 0 || usage.inputTokens > 0) {
    log(
      `cost: in/out ${usage.inputTokens}/${usage.outputTokens}, cache r/w ${usage.cacheReadTokens}/${usage.cacheCreationTokens}, $${usage.costUsd.toFixed(4)}`,
    );
    await recordUsage({
      source: "dispatcher",
      conversationId: opts.conversationId,
      turnId,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens,
      cacheCreationTokens: usage.cacheCreationTokens,
      costUsd: usage.costUsd,
      durationMs: Date.now() - turnStart,
    });
  }

  await saveMessage({
    conversationId: opts.conversationId,
    role: "assistant",
    content: reply,
    turnId,
  });
  broadcast("assistant_message", { conversationId: opts.conversationId, content: reply });

  const proposalPage = await listActionProposalsPage({
    conversationId: opts.conversationId,
    userId: opts.quickAction?.userId,
    status: "pending",
    page: 1,
    pageSize: 5,
    order: "desc",
  });
  const freshProposals = proposalPage.data.filter((proposal) => {
    const createdAt = new Date(proposal.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt >= turnStart;
  });

  return { turnId, reply, toolEvents, ...(freshProposals.length ? { proposals: freshProposals } : {}) };
}
