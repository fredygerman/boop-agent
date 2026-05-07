import { ChatUI } from "@/components/chat-ui";
import { requireSession } from "@/lib/session";
import { callInternal } from "@/lib/api";
import type { ConversationTimelineItemDTO } from "@boop/types";

export default async function ChatPage() {
  const session = await requireSession();
  const conversationId = `web:${session.user.id}`;
  const actor = session.user.email ?? "agent-user";
  const timeline = await callInternal<{ data: ConversationTimelineItemDTO[] }>(
    `/api/agent/conversations/${conversationId}/timeline?page=1&pageSize=80&order=asc`,
    session.user.id,
    actor,
  ).then((x) => x.data).catch(() => []);
  return (
    <ChatUI
      initialConversationId={conversationId}
      initialTimeline={timeline}
    />
  );
}
