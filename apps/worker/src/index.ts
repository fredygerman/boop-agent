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
  getUserById,
  listDueGeneralReminders,
  listPushSubscriptionsByUser,
  pruneConversationEventsOlderThan,
  releaseAutomationLease,
  releasePaymentScheduleLease,
  updateGeneralReminder,
  updatePaymentReminder,
  createNotification,
} from "../../api/server/store.js";
import { spawnExecutionAgent } from "../../api/server/execution-agent.js";
import { sendFinanceReminderEmail, sendGeneralReminderEmail } from "../../api/server/finance-notifications.js";
import { emitLog, newTraceId } from "../../api/server/observability.js";
import {
  processApprovedReminder as processApprovedReminderCore,
  processDuePaymentSchedule as processDuePaymentScheduleCore,
} from "./reminder-processing.js";

parseRuntimeEnv(process.env);

const workerId = `worker_${process.pid}`;
const intervalMs = Number(process.env.AUTOMATION_POLL_MS ?? 5000);
let stopping = false;
let webPushReady = false;
let webPush: any = null;
const timelineRetentionDays = Number(process.env.TIMELINE_RETENTION_DAYS ?? 90);
const timelinePruneIntervalMs = Number(process.env.TIMELINE_PRUNE_INTERVAL_MINUTES ?? 60) * 60_000;
let nextTimelinePruneAt = 0;

async function initWebPush() {
  if (webPushReady) return;
  webPushReady = true;
  const pub = process.env.WEB_PUSH_PUBLIC_KEY;
  const priv = process.env.WEB_PUSH_PRIVATE_KEY;
  const subj = process.env.WEB_PUSH_SUBJECT;
  if (!pub || !priv || !subj) return;
  try {
    const mod = await import("web-push");
    webPush = mod.default ?? mod;
    webPush.setVapidDetails(subj, pub, priv);
  } catch {
    webPush = null;
  }
}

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
  if (Date.now() >= nextTimelinePruneAt) {
    const pruned = await pruneConversationEventsOlderThan(timelineRetentionDays);
    nextTimelinePruneAt = Date.now() + Math.max(60_000, timelinePruneIntervalMs);
    if (pruned.deleted > 0) {
      await emitLog({
        traceId,
        component: "worker.timeline_retention",
        severity: "info",
        message: "pruned old conversation events",
        data: pruned,
      });
    }
  }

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

  await initWebPush();
  const dueGeneral = await listDueGeneralReminders(100);
  for (const reminder of dueGeneral) {
    try {
      await createNotification({
        userId: reminder.userId,
        sourceType: "general_reminder",
        sourceId: reminder.id,
        title: reminder.title,
        body: reminder.detail ?? "Reminder due",
      });

      if (reminder.notifyEmail === 1) {
        const user = await getUserById(reminder.userId);
        if (user?.email) {
          await sendGeneralReminderEmail({
            toEmail: user.email,
            title: reminder.title,
            detail: reminder.detail,
            dueAtIso: reminder.dueAt.toISOString(),
          });
        }
      }

      if (reminder.notifyPush === 1 && webPush) {
        const subscriptions = await listPushSubscriptionsByUser(reminder.userId);
        for (const sub of subscriptions) {
          try {
            await webPush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              JSON.stringify({
                title: reminder.title,
                body: reminder.detail ?? "Reminder due",
                reminderId: reminder.id,
              }),
            );
          } catch {
            // Best-effort push delivery, keep processing.
          }
        }
      }

      await updateGeneralReminder(reminder.id, { status: "due", snoozedUntil: null });
    } catch (err) {
      await updateGeneralReminder(reminder.id, {
        status: "pending",
        detail: reminder.detail,
      });
      await emitLog({
        traceId,
        entityId: reminder.id,
        component: "worker.general_reminders",
        severity: "error",
        message: "general reminder processing failed",
        data: { error: String(err) },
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
