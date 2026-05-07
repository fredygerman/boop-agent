import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function GET(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const url = new URL(req.url);
  const data = await callInternal(`/api/agent/reminders?${url.searchParams.toString()}`, auth.session.user.id, auth.session.user.email ?? "agent-user");
  return NextResponse.json({ ok: true, data });
}

export async function POST(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const body = await req.json();
  const data = await callInternal("/api/agent/reminders", auth.session.user.id, auth.session.user.email ?? "agent-user", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return NextResponse.json({ ok: true, data });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const body = await req.json();
  const id = String(body.id ?? "");
  const data = await callInternal(`/api/agent/reminders/${id}`, auth.session.user.id, auth.session.user.email ?? "agent-user", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return NextResponse.json({ ok: true, data });
}
