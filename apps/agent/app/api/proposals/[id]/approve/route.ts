import { NextRequest, NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data = await callInternal(
    `/api/agent/proposals/${id}/approve`,
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
    { method: "POST", body: JSON.stringify(body) },
  );
  return NextResponse.json({ ok: true, data });
}
