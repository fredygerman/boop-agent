import "../../api/server/env-setup.js";
import { parseRuntimeEnv } from "@boop/config";
import {
  claimDueAutomations,
  completeAutomationRun,
  createAutomationRun,
  releaseAutomationLease,
} from "../../api/server/store.js";
import { spawnExecutionAgent } from "../../api/server/execution-agent.js";

parseRuntimeEnv(process.env);

const workerId = `worker_${process.pid}`;
const intervalMs = Number(process.env.AUTOMATION_POLL_MS ?? 5000);
let stopping = false;

async function tick() {
  const due = await claimDueAutomations(workerId, 10);
  for (const automation of due) {
    const runId = await createAutomationRun(automation.id);
    try {
      const result = await spawnExecutionAgent({
        name: `automation:${automation.name}`,
        task: automation.task,
        integrations: automation.integrations ?? [],
        conversationId: automation.notifyConversationId ?? undefined,
      });
      await completeAutomationRun({
        runId,
        automationId: automation.id,
        status: result.status === "completed" ? "completed" : "failed",
        result: result.result,
        error: result.status === "completed" ? undefined : result.result,
        agentId: result.agentId,
        schedule: automation.schedule,
      });
    } catch (err) {
      await completeAutomationRun({
        runId,
        automationId: automation.id,
        status: "failed",
        error: String(err),
        schedule: automation.schedule,
      });
      await releaseAutomationLease(automation.id);
    }
  }
}

async function main() {
  console.log(`[worker] started as ${workerId}, poll=${intervalMs}ms`);
  while (!stopping) {
    try {
      await tick();
    } catch (err) {
      console.error("[worker] tick failed", err);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  console.log("[worker] stopped");
}

process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});

main().catch((err) => {
  console.error("[worker] fatal", err);
  process.exit(1);
});
