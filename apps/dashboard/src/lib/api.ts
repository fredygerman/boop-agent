export type ApiEnvelope<T> =
  | { ok: true; data: T; meta?: Record<string, unknown> }
  | { ok: false; error: { code: string; message: string; details?: unknown } };

export function unwrapApi<T>(payload: ApiEnvelope<T>): T {
  if (!payload.ok) {
    throw new Error(payload.error.message);
  }
  return payload.data;
}

export async function fetchApi<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok) {
    if (!json.ok) throw new Error(json.error.message);
    throw new Error(`Request failed with status ${res.status}`);
  }
  return unwrapApi(json);
}
