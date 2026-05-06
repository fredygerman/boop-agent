import { describe, expect, it, vi } from "vitest";
import { processApprovedReminder, processDuePaymentSchedule } from "./reminder-processing.js";

function makeDeps(overrides: Partial<any> = {}) {
  return {
    getPaymentScheduleContext: vi.fn(async () => ({
      invoice: {
        id: "inv_1",
        number: "INV-001",
        amountDue: "1200.00",
        currency: "USD",
        dueDate: new Date(Date.now() + 3600_000),
      },
      client: {
        id: "client_1",
        name: "Acme",
        email: "billing@acme.test",
      },
    })),
    releasePaymentScheduleLease: vi.fn(async () => {}),
    createPaymentReminder: vi.fn(async () => ({ id: "rem_1", retries: 0 })),
    createApproval: vi.fn(async () => ({ id: "appr_1" })),
    updatePaymentReminder: vi.fn(async () => ({})),
    sendFinanceReminderEmail: vi.fn(async () => ({ providerMessageId: "msg_1", providerStatus: "sent" })),
    ...overrides,
  };
}

describe("processDuePaymentSchedule", () => {
  it("moves queued -> awaiting_approval when schedule requires approval", async () => {
    const deps = makeDeps();
    const result = await processDuePaymentSchedule(deps, {
      id: "sched_1",
      cadence: "0 9 * * *",
      timezone: "UTC",
      requireApproval: 1,
    });

    expect(result).toBe("awaiting_approval");
    expect(deps.createPaymentReminder).toHaveBeenCalled();
    expect(deps.createApproval).toHaveBeenCalled();
    expect(deps.updatePaymentReminder).toHaveBeenCalledWith("rem_1", expect.objectContaining({ status: "awaiting_approval" }));
    expect(deps.releasePaymentScheduleLease).toHaveBeenCalled();
    expect(deps.sendFinanceReminderEmail).not.toHaveBeenCalled();
  });

  it("moves queued -> sent when no approval required and recipient exists", async () => {
    const deps = makeDeps();
    const result = await processDuePaymentSchedule(deps, {
      id: "sched_1",
      cadence: "0 9 * * *",
      timezone: "UTC",
      requireApproval: 0,
    });

    expect(result).toBe("sent");
    expect(deps.sendFinanceReminderEmail).toHaveBeenCalled();
    expect(deps.updatePaymentReminder).toHaveBeenCalledWith("rem_1", expect.objectContaining({ status: "sent" }));
  });

  it("moves queued -> failed when recipient email missing", async () => {
    const deps = makeDeps({
      getPaymentScheduleContext: vi.fn(async () => ({
        invoice: { id: "inv_1", number: "INV-001", amountDue: "10", currency: "USD", dueDate: new Date() },
        client: { id: "client_1", name: "Acme", email: "" },
      })),
    });

    const result = await processDuePaymentSchedule(deps, {
      id: "sched_1",
      cadence: "0 9 * * *",
      timezone: "UTC",
      requireApproval: 0,
    });

    expect(result).toBe("failed");
    expect(deps.updatePaymentReminder).toHaveBeenCalledWith("rem_1", expect.objectContaining({ status: "failed" }));
  });

  it("returns cancelled when context is missing", async () => {
    const deps = makeDeps({ getPaymentScheduleContext: vi.fn(async () => null) });
    const result = await processDuePaymentSchedule(deps, {
      id: "sched_1",
      cadence: "0 9 * * *",
      timezone: "UTC",
      requireApproval: 1,
    });

    expect(result).toBe("cancelled");
    expect(deps.releasePaymentScheduleLease).toHaveBeenCalled();
  });
});

describe("processApprovedReminder", () => {
  it("moves awaiting_approval -> sent for valid payload", async () => {
    const deps = makeDeps();
    const approval = {
      id: "appr_1",
      resourceId: "rem_1",
      payload: JSON.stringify({
        toEmail: "billing@acme.test",
        clientName: "Acme",
        invoiceNumber: "INV-001",
        amountDue: "1200.00",
        currency: "USD",
        dueDateIso: new Date().toISOString(),
        reminderType: "upcoming",
      }),
    };

    const result = await processApprovedReminder(deps, approval);
    expect(result).toBe("sent");
    expect(deps.sendFinanceReminderEmail).toHaveBeenCalled();
    expect(deps.updatePaymentReminder).toHaveBeenCalledWith("rem_1", expect.objectContaining({ status: "sent" }));
  });

  it("moves awaiting_approval -> failed for malformed payload", async () => {
    const deps = makeDeps();
    const result = await processApprovedReminder(deps, {
      id: "appr_1",
      resourceId: "rem_1",
      payload: JSON.stringify({ clientName: "Acme" }),
    });

    expect(result).toBe("failed");
    expect(deps.updatePaymentReminder).toHaveBeenCalledWith("rem_1", expect.objectContaining({ status: "failed" }));
  });
});
