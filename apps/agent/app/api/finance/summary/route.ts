import { NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function GET() {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const data = await callInternal(
    "/api/agent/finance/summary",
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
  );
  return NextResponse.json({ ok: true, data });
}
