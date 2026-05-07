import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";
import type { ChatResponseDTO } from "@boop/types";

export async function POST(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const body = await req.json();
  const data = await callInternal<ChatResponseDTO>(
    "/api/agent/chat",
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
    { method: "POST", body: JSON.stringify(body) },
  );
  return NextResponse.json({ ok: true, data });
}
