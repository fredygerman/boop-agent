import "../../api/server/env-setup.js";
import { parseRuntimeEnv } from "@boop/config";
import {
  claimDueAutomations,
  claimDuePaymentSchedules,
  completeAutomationRun,
  createApproval,
  createAutomationRun,
  createPaymentReminder,
  getPaymentReminder,
  getPaymentScheduleContext,
  listApprovals,
  releaseAutomationLease,
  releasePaymentScheduleLease,
  updatePaymentReminder,
} from "../../api/server/store.js";
import { spawnExecutionAgent } from "../../api/server/execution-agent.js";
import { sendFinanceReminderEmail } from "../../api/server/finance-notifications.js";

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

  const dueSchedules = await claimDuePaymentSchedules(workerId, 10);
  for (const schedule of dueSchedules) {
    try {
      const context = await getPaymentScheduleContext(schedule.id);
      if (!context || !context.client) {
        await releasePaymentScheduleLease(schedule.id, schedule.cadence);
        continue;
      }

      const reminderType: "upcoming" | "overdue" | "follow_up" =
        context.invoice.dueDate.getTime() < Date.now() ? "overdue" : "upcoming";

      const reminder = await createPaymentReminder({
        scheduleId: schedule.id,
        invoiceId: context.invoice.id,
        clientId: context.client.id,
        reminderType,
        status: "queued",
      });

      if (schedule.requireApproval === 1) {
        const approval = await createApproval({
          actionType: "send_payment_reminder",
          resourceId: reminder.id,
          payload: {
            toEmail: context.client.email,
            clientName: context.client.name,
            invoiceNumber: context.invoice.number,
            amountDue: context.invoice.amountDue,
            currency: context.invoice.currency,
            dueDateIso: context.invoice.dueDate.toISOString(),
            reminderType,
          },
        });
        await updatePaymentReminder(reminder.id, {
          status: "awaiting_approval",
          approvalId: approval.id,
        });
      } else if (!context.client.email) {
        await updatePaymentReminder(reminder.id, {
          status: "failed",
          lastError: "missing recipient email",
          retries: (reminder.retries ?? 0) + 1,
        });
      } else {
        const sent = await sendFinanceReminderEmail({
          toEmail: context.client.email,
          clientName: context.client.name,
          invoiceNumber: context.invoice.number,
          amountDue: String(context.invoice.amountDue),
          currency: context.invoice.currency,
          dueDateIso: context.invoice.dueDate.toISOString(),
          reminderType,
        });
        await updatePaymentReminder(reminder.id, {
          status: "sent",
          providerMessageId: sent.providerMessageId,
          providerStatus: sent.providerStatus,
          sentAt: new Date(),
        });
      }
      await releasePaymentScheduleLease(schedule.id, schedule.cadence);
    } catch (err) {
      console.error("[worker] payment schedule failed", err);
      await releasePaymentScheduleLease(schedule.id, schedule.cadence);
    }
  }

  // Process approvals that were approved after queueing and still awaiting send.
  const approvals = await listApprovals(200);
  const approved = approvals.filter((a) => a.status === "approved" && a.actionType === "send_payment_reminder");
  for (const approval of approved) {
    try {
      const reminder = await getPaymentReminder(approval.resourceId);
      if (!reminder || reminder.status !== "awaiting_approval") continue;
      const payload = JSON.parse(approval.payload) as {
        toEmail?: string;
        clientName?: string;
        invoiceNumber?: string;
        amountDue?: string;
        currency?: string;
        dueDateIso?: string;
        reminderType?: "upcoming" | "overdue" | "follow_up";
      };
      if (!payload.toEmail || !payload.clientName || !payload.invoiceNumber || !payload.amountDue || !payload.currency || !payload.dueDateIso || !payload.reminderType) {
        await updatePaymentReminder(approval.resourceId, {
          status: "failed",
          lastError: "approval payload incomplete",
        });
        continue;
      }
      const sent = await sendFinanceReminderEmail({
        toEmail: payload.toEmail,
        clientName: payload.clientName,
        invoiceNumber: payload.invoiceNumber,
        amountDue: payload.amountDue,
        currency: payload.currency,
        dueDateIso: payload.dueDateIso,
        reminderType: payload.reminderType,
      });
      await updatePaymentReminder(approval.resourceId, {
        status: "sent",
        providerMessageId: sent.providerMessageId,
        providerStatus: sent.providerStatus,
        sentAt: new Date(),
      });
    } catch (err) {
      await updatePaymentReminder(approval.resourceId, {
        status: "failed",
        lastError: String(err),
      });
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
