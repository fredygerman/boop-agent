import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { createMemory, hybridRecallMemories } from "../store.js";

export function createMemoryMcp(_conversationId: string) {
  return createSdkMcpServer({
    name: "boop-memory",
    version: "0.3.0",
    tools: [
      tool(
        "write_memory",
        "Write a durable memory for this user.",
        {
          content: z.string(),
          segment: z.string(),
          importance: z.number().optional(),
          tier: z.string().optional(),
        },
        async (args) => {
          const memoryId = await createMemory({
            content: args.content,
            segment: args.segment,
            tier: args.tier,
            importance: args.importance,
          });
          return {
            content: [{ type: "text" as const, text: `Memory saved (${memoryId}).` }],
          };
        },
      ),
      tool(
        "recall",
        "Recall relevant memories for this user with vector search and keyword fallback.",
        {
          query: z.string(),
        },
        async ({ query }) => {
          const rows = await hybridRecallMemories(query, 12);
          if (rows.length === 0) {
            return {
              content: [{ type: "text" as const, text: "No relevant memories found." }],
            };
          }
          const body = rows
            .map((r) => `• ${r.content} [${r.segment}/${r.tier}] (${r.score.toFixed(2)})`)
            .join("\n");
          return { content: [{ type: "text" as const, text: body }] };
        },
      ),
    ],
  });
}
