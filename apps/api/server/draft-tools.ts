import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { getDraft, listPendingDrafts, saveDraft, setDraftStatus } from "./store.js";
import { spawnExecutionAgent } from "./execution-agent.js";

export function createDraftStagingMcp(_conversationId: string) {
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
          return {
            content: [{ type: "text" as const, text: `Draft saved as ${draftId}.` }],
          };
        },
      ),
    ],
  });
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
