import "../../api/server/env-setup.js";
import { parseRuntimeEnv } from "@boop/config";
import {
  claimDueAutomations,
  claimApprovedReminderApprovals,
  claimDuePaymentSchedules,
  completeAutomationRun,
  createApproval,
  createAutomationRun,
  createPaymentReminder,
  getPaymentScheduleContext,
  releaseAutomationLease,
  releasePaymentScheduleLease,
  updatePaymentReminder,
} from "../../api/server/store.js";
import { spawnExecutionAgent } from "../../api/server/execution-agent.js";
import { sendFinanceReminderEmail } from "../../api/server/finance-notifications.js";
import { emitLog, newTraceId } from "../../api/server/observability.js";
import {
  processApprovedReminder as processApprovedReminderCore,
  processDuePaymentSchedule as processDuePaymentScheduleCore,
} from "./reminder-processing.js";

parseRuntimeEnv(process.env);

const workerId = `worker_${process.pid}`;
const intervalMs = Number(process.env.AUTOMATION_POLL_MS ?? 5000);
let stopping = false;

const reminderDeps = {
  getPaymentScheduleContext,
  releasePaymentScheduleLease,
  createPaymentReminder,
  createApproval,
  updatePaymentReminder,
  sendFinanceReminderEmail,
};

async function tick() {
  const traceId = newTraceId("worker_tick");
  const due = await claimDueAutomations(workerId, 10);
  if (due.length > 0) {
    await emitLog({
      traceId,
      component: "worker.automation",
      severity: "info",
      message: "claimed due automations",
      data: { count: due.length, workerId },
    });
  }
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
      await emitLog({
        traceId,
        jobId: runId,
        entityId: automation.id,
        component: "worker.automation",
        severity: "error",
        message: "automation execution failed",
        data: { error: String(err) },
      });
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

  const dueSchedules = await claimDuePaymentSchedules(workerId, 10);
  if (dueSchedules.length > 0) {
    await emitLog({
      traceId,
      component: "worker.reminders",
      severity: "info",
      message: "claimed payment schedules",
      data: { count: dueSchedules.length, workerId },
    });
  }
  for (const schedule of dueSchedules) {
    try {
      await processDuePaymentScheduleCore(reminderDeps, schedule);
    } catch (err) {
      await emitLog({
        traceId,
        entityId: schedule.id,
        component: "worker.reminders",
        severity: "error",
        message: "payment schedule processing failed",
        data: { error: String(err) },
      });
      await releasePaymentScheduleLease(schedule.id, schedule.cadence, schedule.timezone);
    }
  }

  // Process approvals that were approved after queueing and atomically consume them once.
  const approved = await claimApprovedReminderApprovals(workerId, 200);
  if (approved.length > 0) {
    await emitLog({
      traceId,
      component: "worker.approvals",
      severity: "info",
      message: "claimed approved reminder approvals",
      data: { count: approved.length, workerId },
    });
  }
  for (const approval of approved) {
    try {
      await processApprovedReminderCore(reminderDeps, approval);
    } catch (err) {
      await emitLog({
        traceId,
        entityId: approval.id,
        component: "worker.approvals",
        severity: "error",
        message: "approved reminder processing failed",
        data: { error: String(err), reminderId: approval.resourceId },
      });
      await updatePaymentReminder(approval.resourceId, {
        status: "failed",
        lastError: String(err),
      });
    }
  }
}

async function main() {
  await emitLog({
    traceId: newTraceId("worker_start"),
    component: "worker.lifecycle",
    severity: "info",
    message: "worker started",
    data: { workerId, intervalMs },
  });
  while (!stopping) {
    try {
      await tick();
    } catch (err) {
      await emitLog({
        traceId: newTraceId("worker_tick_fail"),
        component: "worker.lifecycle",
        severity: "error",
        message: "tick failed",
        data: { error: String(err), workerId },
      });
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  await emitLog({
    traceId: newTraceId("worker_stop"),
    component: "worker.lifecycle",
    severity: "warn",
    message: "worker stopped",
    data: { workerId },
  });
}

process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});

main().catch((err) => {
  void emitLog({
    traceId: newTraceId("worker_fatal"),
    component: "worker.lifecycle",
    severity: "error",
    message: "worker fatal",
    data: { error: String(err), workerId },
  });
  process.exit(1);
});
