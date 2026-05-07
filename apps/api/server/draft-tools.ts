import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import {
  createActionProposal,
  getDraft,
  listPendingDrafts,
  markActionProposalExecuted,
  markActionProposalFailed,
  saveDraft,
  setDraftStatus,
} from "./store.js";
import { spawnExecutionAgent } from "./execution-agent.js";
import type { ActionProposalDTO } from "@boop/types";

function proposalCategory(kind: string): string {
  const lower = kind.toLowerCase();
  if (lower.includes("calendar") || lower.includes("event")) return "calendar";
  if (lower.includes("email") || lower.includes("message")) return "communication";
  if (lower.includes("slack")) return "communication";
  return "external_action";
}

function proposalRisk(kind: string): "medium" | "high" {
  const lower = kind.toLowerCase();
  return lower.includes("server") || lower.includes("delete") ? "high" : "medium";
}

export function createDraftStagingMcp(_conversationId: string, userId?: string, integrations: string[] = [], turnId?: string) {
  const conversationId = _conversationId;
  return createSdkMcpServer({
    name: "boop-drafts",
    version: "0.2.0",
    tools: [
      tool(
        "save_draft",
        "Save a draft action for later approval by the user.",
        {
          kind: z.string(),
          summary: z.string(),
          payload: z.string(),
        },
        async ({ kind, summary, payload }) => {
          const draftId = await saveDraft({ conversationId, kind, summary, payload });
          await createActionProposal({
            conversationId,
            turnId,
            userId,
            category: proposalCategory(kind),
            actionType: "execute_draft",
            resourceType: "draft",
            resourceId: draftId,
            title: summary || `Approve ${kind}`,
            summary: `Review this ${kind} before anything is sent or created.`,
            payload: {
              draftId,
              kind,
              summary,
              payload,
              integrations,
            },
            after: {
              kind,
              summary,
              payload,
            },
            riskLevel: proposalRisk(kind),
          });
          return {
            content: [{ type: "text" as const, text: `Draft saved as ${draftId}.` }],
          };
        },
      ),
    ],
  });
}

export async function approveDraftProposal(input: {
  proposal: ActionProposalDTO;
  actor: string;
  confirmationText?: string;
  integrations: string[];
}) {
  if (input.proposal.actionType !== "execute_draft") return null;
  if (input.proposal.riskLevel === "high" && input.confirmationText !== "APPROVE") {
    throw new Error("high-risk proposal requires confirmation text APPROVE");
  }
  const draftId = input.proposal.resourceId ?? (
    typeof input.proposal.payload.draftId === "string" ? input.proposal.payload.draftId : undefined
  );
  if (!draftId) throw new Error("draft proposal is missing a draft id");
  const draft = await getDraft(draftId);
  if (!draft || draft.status !== "pending") {
    throw new Error("draft is no longer pending");
  }

  try {
    await setDraftStatus(draftId, "sent");
    const task = `Execute approved draft.\nkind: ${draft.kind}\nsummary: ${draft.summary}\npayload: ${draft.payload}`;
    const result = await spawnExecutionAgent({
      task,
      integrations: input.integrations,
      conversationId: draft.conversationId,
      name: `send:${draft.kind}`,
    });
    return markActionProposalExecuted({
      proposalId: input.proposal.id,
      actor: input.actor,
      resourceType: "draft",
      resourceId: draftId,
      result: { draftId, agentStatus: result.status, result: result.result },
    });
  } catch (error) {
    await setDraftStatus(draftId, "pending");
    return markActionProposalFailed({
      proposalId: input.proposal.id,
      actor: input.actor,
      error: error instanceof Error ? error.message : "draft execution failed",
    });
  }
}

export async function rejectDraftProposal(proposal: ActionProposalDTO) {
  if (proposal.actionType !== "execute_draft") return;
  const draftId = proposal.resourceId ?? (
    typeof proposal.payload.draftId === "string" ? proposal.payload.draftId : undefined
  );
  if (draftId) await setDraftStatus(draftId, "rejected");
}

export function createDraftDecisionMcp(_conversationId: string) {
  const conversationId = _conversationId;
  return createSdkMcpServer({
    name: "boop-draft-decisions",
    version: "0.2.0",
    tools: [
      tool("list_drafts", "List pending drafts in this conversation.", {}, async () => {
        const rows = await listPendingDrafts(conversationId);
        if (rows.length === 0) {
          return { content: [{ type: "text" as const, text: "No pending drafts." }] };
        }
        const body = rows.map((d) => `• [${d.id}] (${d.kind}) ${d.summary}`).join("\n");
        return { content: [{ type: "text" as const, text: body }] };
      }),
      tool(
        "send_draft",
        "Approve and execute draft by spawning an execution agent.",
        { draftId: z.string(), integrations: z.array(z.string()) },
        async ({ draftId, integrations }) => {
          const draft = await getDraft(draftId);
          if (!draft || draft.status !== "pending") {
            return { content: [{ type: "text" as const, text: `Draft ${draftId} not pending.` }] };
          }
          await setDraftStatus(draftId, "sent");
          const task = `Execute approved draft.\nkind: ${draft.kind}\nsummary: ${draft.summary}\npayload: ${draft.payload}`;
          const result = await spawnExecutionAgent({
            task,
            integrations,
            conversationId,
            name: `send:${draft.kind}`,
          });
          return {
            content: [{ type: "text" as const, text: `Draft ${draftId} executed.\n\n${result.result}` }],
          };
        },
      ),
      tool("reject_draft", "Reject pending draft.", { draftId: z.string() }, async ({ draftId }) => {
        await setDraftStatus(draftId, "rejected");
        return { content: [{ type: "text" as const, text: `Draft ${draftId} rejected.` }] };
      }),
    ],
  });
}
