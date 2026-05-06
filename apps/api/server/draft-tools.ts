import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

export function createDraftStagingMcp(_conversationId: string) {
  return createSdkMcpServer({
    name: "boop-drafts",
    version: "0.2.0",
    tools: [
      tool(
        "save_draft",
        "Phase 1B placeholder. Draft persistence is not migrated yet.",
        {
          kind: z.string(),
          summary: z.string(),
          payload: z.string(),
        },
        async ({ summary }) => ({
          content: [{ type: "text" as const, text: `Draft noted: ${summary}.` }],
        }),
      ),
    ],
  });
}

export function createDraftDecisionMcp(_conversationId: string) {
  return createSdkMcpServer({
    name: "boop-draft-decisions",
    version: "0.2.0",
    tools: [
      tool("list_drafts", "Phase 1B placeholder.", {}, async () => ({
        content: [{ type: "text" as const, text: "Drafts are not migrated yet." }],
      })),
      tool(
        "send_draft",
        "Phase 1B placeholder.",
        { draftId: z.string(), integrations: z.array(z.string()) },
        async ({ draftId }) => ({
          content: [{ type: "text" as const, text: `Draft ${draftId} cannot be executed in this phase.` }],
        }),
      ),
      tool("reject_draft", "Phase 1B placeholder.", { draftId: z.string() }, async ({ draftId }) => ({
        content: [{ type: "text" as const, text: `Draft ${draftId} rejected.` }],
      })),
    ],
  });
}
