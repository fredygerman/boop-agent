export type ReminderKind = "upcoming" | "overdue" | "follow_up";

export type ScheduleRecord = {
  id: string;
  cadence: string;
  timezone: string;
  requireApproval: number;
};

export type ApprovalRecord = {
  id: string;
  resourceId: string;
  payload: string;
};

export type ReminderDeps = {
  getPaymentScheduleContext: (scheduleId: string) => Promise<any | null>;
  releasePaymentScheduleLease: (scheduleId: string, cadence: string, timezone: string) => Promise<void>;
  createPaymentReminder: (input: any) => Promise<any>;
  createApproval: (input: any) => Promise<any>;
  updatePaymentReminder: (id: string, patch: any) => Promise<any>;
  sendFinanceReminderEmail: (payload: any) => Promise<{ providerMessageId: string | null; providerStatus: string | null }>;
};

export async function processDuePaymentSchedule(deps: ReminderDeps, schedule: ScheduleRecord) {
  const context = await deps.getPaymentScheduleContext(schedule.id);
  if (!context || !context.client) {
    await deps.releasePaymentScheduleLease(schedule.id, schedule.cadence, schedule.timezone);
    return "cancelled" as const;
  }

  const reminderType: ReminderKind =
    context.invoice.dueDate.getTime() < Date.now() ? "overdue" : "upcoming";

  const reminder = await deps.createPaymentReminder({
    scheduleId: schedule.id,
    invoiceId: context.invoice.id,
    clientId: context.client.id,
    reminderType,
    status: "queued",
  });

  if (schedule.requireApproval === 1) {
    const approval = await deps.createApproval({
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
    await deps.updatePaymentReminder(reminder.id, {
      status: "awaiting_approval",
      approvalId: approval.id,
    });
    await deps.releasePaymentScheduleLease(schedule.id, schedule.cadence, schedule.timezone);
    return "awaiting_approval" as const;
  }

  if (!context.client.email) {
    await deps.updatePaymentReminder(reminder.id, {
      status: "failed",
      lastError: "missing recipient email",
      retries: (reminder.retries ?? 0) + 1,
    });
    await deps.releasePaymentScheduleLease(schedule.id, schedule.cadence, schedule.timezone);
    return "failed" as const;
  }

  const sent = await deps.sendFinanceReminderEmail({
    toEmail: context.client.email,
    clientName: context.client.name,
    invoiceNumber: context.invoice.number,
    amountDue: String(context.invoice.amountDue),
    currency: context.invoice.currency,
    dueDateIso: context.invoice.dueDate.toISOString(),
    reminderType,
  });

  await deps.updatePaymentReminder(reminder.id, {
    status: "sent",
    providerMessageId: sent.providerMessageId,
    providerStatus: sent.providerStatus,
    sentAt: new Date(),
  });
  await deps.releasePaymentScheduleLease(schedule.id, schedule.cadence, schedule.timezone);
  return "sent" as const;
}

export async function processApprovedReminder(
  deps: Pick<ReminderDeps, "updatePaymentReminder" | "sendFinanceReminderEmail">,
  approval: ApprovalRecord,
) {
  const payload = JSON.parse(approval.payload) as {
    toEmail?: string;
    clientName?: string;
    invoiceNumber?: string;
    amountDue?: string;
    currency?: string;
    dueDateIso?: string;
    reminderType?: ReminderKind;
  };

  if (!payload.toEmail || !payload.clientName || !payload.invoiceNumber || !payload.amountDue || !payload.currency || !payload.dueDateIso || !payload.reminderType) {
    await deps.updatePaymentReminder(approval.resourceId, {
      status: "failed",
      lastError: "approval payload incomplete",
    });
    return "failed" as const;
  }

  const sent = await deps.sendFinanceReminderEmail({
    toEmail: payload.toEmail,
    clientName: payload.clientName,
    invoiceNumber: payload.invoiceNumber,
    amountDue: payload.amountDue,
    currency: payload.currency,
    dueDateIso: payload.dueDateIso,
    reminderType: payload.reminderType,
  });
  await deps.updatePaymentReminder(approval.resourceId, {
    status: "sent",
    providerMessageId: sent.providerMessageId,
    providerStatus: sent.providerStatus,
    sentAt: new Date(),
  });
  return "sent" as const;
}
