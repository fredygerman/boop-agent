import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

export function createMemoryMcp(_conversationId: string) {
  return createSdkMcpServer({
    name: "boop-memory",
    version: "0.2.0",
    tools: [
      tool(
        "write_memory",
        "Phase 1B placeholder. Memory persistence migration is not active yet.",
        {
          content: z.string(),
          segment: z.string(),
          importance: z.number().optional(),
          tier: z.string().optional(),
        },
        async () => ({
          content: [{ type: "text" as const, text: "Memory write queued for future migration phase." }],
        }),
      ),
      tool(
        "recall",
        "Phase 1B placeholder. Memory recall migration is not active yet.",
        {
          query: z.string(),
        },
        async () => ({
          content: [{ type: "text" as const, text: "No migrated memory backend yet for recall." }],
        }),
      ),
    ],
  });
}
