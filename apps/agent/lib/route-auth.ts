import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "./auth";

export async function requireRouteSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return { error: NextResponse.json({ ok: false, error: { code: "UNAUTHORIZED", message: "sign in required" } }, { status: 401 }) };
  }
  return { session };
}
