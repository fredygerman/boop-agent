import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function GET(req: NextRequest) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const url = new URL(req.url);
  const data = await callInternal(
    `/api/agent/engagements/recent?${url.searchParams.toString()}`,
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
  );
  return NextResponse.json({ ok: true, data });
}
