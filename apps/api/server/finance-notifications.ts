import { Resend } from "resend";
import { parseRuntimeEnv } from "@boop/config";

const env = parseRuntimeEnv(process.env);

function getResendClient() {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    throw new Error("Email notifications are not configured (set RESEND_API_KEY and RESEND_FROM_EMAIL).");
  }
  return new Resend(env.RESEND_API_KEY);
}

function getResendFromEmail() {
  if (!env.RESEND_FROM_EMAIL) {
    throw new Error("Email notifications are not configured (set RESEND_FROM_EMAIL).");
  }
  return env.RESEND_FROM_EMAIL;
}

type ReminderPayload = {
  toEmail: string;
  clientName: string;
  invoiceNumber: string;
  amountDue: string;
  currency: string;
  dueDateIso: string;
  reminderType: "upcoming" | "overdue" | "follow_up";
};

function subjectFor(type: ReminderPayload["reminderType"], invoiceNumber: string): string {
  if (type === "overdue") return `Overdue invoice reminder: ${invoiceNumber}`;
  if (type === "follow_up") return `Follow-up reminder: invoice ${invoiceNumber}`;
  return `Upcoming invoice due: ${invoiceNumber}`;
}

function htmlFor(payload: ReminderPayload): string {
  const dueDate = new Date(payload.dueDateIso).toLocaleString();
  if (payload.reminderType === "overdue") {
    return `<p>Hi ${payload.clientName},</p><p>Your invoice <strong>${payload.invoiceNumber}</strong> is overdue.</p><p>Amount due: <strong>${payload.currency} ${payload.amountDue}</strong><br/>Due date: ${dueDate}</p><p>Please process payment at your earliest convenience.</p>`;
  }
  if (payload.reminderType === "follow_up") {
    return `<p>Hi ${payload.clientName},</p><p>Following up on invoice <strong>${payload.invoiceNumber}</strong>.</p><p>Amount due: <strong>${payload.currency} ${payload.amountDue}</strong><br/>Due date: ${dueDate}</p><p>Let us know if anything is needed from our side.</p>`;
  }
  return `<p>Hi ${payload.clientName},</p><p>This is a reminder that invoice <strong>${payload.invoiceNumber}</strong> is coming due.</p><p>Amount due: <strong>${payload.currency} ${payload.amountDue}</strong><br/>Due date: ${dueDate}</p><p>Thanks in advance.</p>`;
}

export async function sendFinanceReminderEmail(payload: ReminderPayload) {
  const resend = getResendClient();
  const fromEmail = getResendFromEmail();
  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to: payload.toEmail,
    subject: subjectFor(payload.reminderType, payload.invoiceNumber),
    html: htmlFor(payload),
  });

  if (error) {
    throw new Error(error.message || "resend failed");
  }

  return {
    providerMessageId: data?.id ?? null,
    providerStatus: "sent",
  };
}

export async function sendGeneralReminderEmail(input: {
  toEmail: string;
  title: string;
  detail?: string | null;
  dueAtIso: string;
}) {
  const resend = getResendClient();
  const fromEmail = getResendFromEmail();
  const dueDate = new Date(input.dueAtIso).toLocaleString();
  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to: input.toEmail,
    subject: `Reminder: ${input.title}`,
    html: [
      `<p>Reminder: <strong>${input.title}</strong></p>`,
      input.detail ? `<p>${input.detail}</p>` : "",
      `<p>Due: ${dueDate}</p>`,
    ]
      .filter(Boolean)
      .join(""),
  });
  if (error) {
    throw new Error(error.message || "resend failed");
  }
  return {
    providerMessageId: data?.id ?? null,
    providerStatus: "sent",
  };
}
