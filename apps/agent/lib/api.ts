import { getEnv } from "./env";

type ApiEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export async function callInternal<T>(
  path: string,
  userId: string,
  actor: string,
  init?: RequestInit,
): Promise<T> {
  const env = getEnv();
  const res = await fetch(`${env.API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-internal-api-key": env.INTERNAL_API_KEY,
      "x-agent-user-id": userId,
      "x-agent-actor": actor,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || !json.ok) {
    throw new Error(!json.ok ? json.error.message : `request failed ${res.status}`);
  }
  return json.data;
}
