import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function POST(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const body = await req.json();
  const data = await callInternal("/api/agent/push/subscribe", auth.session.user.id, auth.session.user.email ?? "agent-user", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return NextResponse.json({ ok: true, data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const body = await req.json();
  const data = await callInternal("/api/agent/push/subscribe", auth.session.user.id, auth.session.user.email ?? "agent-user", {
    method: "DELETE",
    body: JSON.stringify(body),
  });
  return NextResponse.json({ ok: true, data });
}
