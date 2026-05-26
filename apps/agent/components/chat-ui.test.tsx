import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatUI } from "./chat-ui";
import type { ActionProposalDTO, ConversationTimelineItemDTO } from "@boop/types";

function createPendingProposal(): ActionProposalDTO {
  return {
    id: "proposal_test_1",
    conversationId: "conv_e2e_1",
    userId: "user_default_owner",
    category: "reminders",
    actionType: "create_general_reminder",
    title: "Create reminder",
    summary: "Create reminder for tonight",
    payload: {
      title: "Dinner reminder",
      dueAt: "2026-05-08T18:00:00.000Z",
    },
    riskLevel: "low",
    status: "pending",
    createdAt: "2026-05-08T10:00:00.000Z",
    updatedAt: "2026-05-08T10:00:00.000Z",
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

describe("ChatUI golden flow", () => {
  it("chat -> proposal -> approve -> receipt persists after refresh", async () => {
    const user = userEvent.setup();
    const proposal = createPendingProposal();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            turnId: "turn_e2e_1",
            reply: "Draft ready for your approval.",
            proposals: [proposal],
            toolEvents: [],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            ...proposal,
            status: "executed",
            resolvedAt: "2026-05-08T10:01:00.000Z",
            resolvedBy: "owner@test.local",
          },
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    const firstRender = render(
      <ChatUI initialConversationId="conv_e2e_1" initialTimeline={[]} />,
    );

    await user.type(screen.getByPlaceholderText("Ask your agent anything"), "Set a reminder for dinner");
    await user.click(screen.getByLabelText("Send message"));

    await screen.findByText("Draft ready for your approval.");
    await screen.findByText("Create reminder");

    await user.click(screen.getByRole("button", { name: "Approve once" }));

    await waitFor(() => {
      expect(screen.getByText("executed")).toBeTruthy();
    });

    firstRender.unmount();

    const refreshedTimeline: ConversationTimelineItemDTO[] = [
      {
        id: "message:user_refresh",
        type: "message",
        turnId: "turn_e2e_1",
        at: "2026-05-08T10:00:00.000Z",
        message: {
          id: "user_refresh",
          conversationId: "conv_e2e_1",
          role: "user",
          content: "Set a reminder for dinner",
          createdAt: "2026-05-08T10:00:00.000Z",
        },
      },
      {
        id: "proposal:proposal_test_1",
        type: "proposal",
        turnId: "turn_e2e_1",
        at: "2026-05-08T10:00:10.000Z",
        proposal: {
          ...proposal,
          status: "executed",
          resolvedAt: "2026-05-08T10:01:00.000Z",
          resolvedBy: "owner@test.local",
        },
      },
      {
        id: "receipt:refresh_1",
        type: "receipt",
        turnId: "turn_e2e_1",
        at: "2026-05-08T10:01:01.000Z",
        event: {
          id: "evt_refresh_1",
          conversationId: "conv_e2e_1",
          turnId: "turn_e2e_1",
          type: "receipt",
          payload: {
            summary: "Approved · Google Calendar event created",
            status: "executed",
          },
          createdAt: "2026-05-08T10:01:01.000Z",
        },
      },
    ];

    render(
      <ChatUI initialConversationId="conv_e2e_1" initialTimeline={refreshedTimeline} />,
    );

    await screen.findByText("Approved · Google Calendar event created");
    expect(screen.getByText("executed")).toBeTruthy();
  });
});
