import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const data = await callInternal(
    `/api/agent/conversations/${id}/timeline?${url.searchParams.toString()}`,
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
  );
  return NextResponse.json({ ok: true, data });
}
