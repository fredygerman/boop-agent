import { NextResponse } from "next/server";
import { requireRouteSession } from "@/lib/route-auth";
import { callInternal } from "@/lib/api";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRouteSession();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const data = await callInternal(
    `/api/agent/proposals/${id}/trust`,
    auth.session.user.id,
    auth.session.user.email ?? "agent-user",
    { method: "POST" },
  );
  return NextResponse.json({ ok: true, data });
}
