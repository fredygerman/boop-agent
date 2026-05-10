export type HaStateRow = {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
};

export type HaServiceResult = unknown;

function normalizeBaseUrl(input: string) {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Home Assistant base URL is required");
  const url = new URL(trimmed);
  return `${url.protocol}//${url.host}`;
}

async function haFetch<T>(baseUrl: string, token: string, path: string, init?: RequestInit): Promise<T> {
  const endpoint = new URL(path, `${normalizeBaseUrl(baseUrl)}/`).toString();
  const response = await fetch(endpoint, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Home Assistant request failed (${response.status})${text ? `: ${text.slice(0, 220)}` : ""}`);
  }
  if (response.status === 204) return null as T;
  return response.json() as Promise<T>;
}

export async function testHomeAssistantConnection(input: { baseUrl: string; token: string }) {
  const config = await haFetch<Record<string, unknown>>(input.baseUrl, input.token, "/api/config");
  return {
    ok: true,
    message: `Connected${typeof config.location_name === "string" ? ` to ${config.location_name}` : ""}`,
  };
}

export async function fetchHomeAssistantStates(input: { baseUrl: string; token: string }) {
  return haFetch<HaStateRow[]>(input.baseUrl, input.token, "/api/states");
}

export async function callHomeAssistantService(input: {
  baseUrl: string;
  token: string;
  domain: string;
  service: string;
  data?: Record<string, unknown>;
}) {
  return haFetch<HaServiceResult>(input.baseUrl, input.token, `/api/services/${input.domain}/${input.service}`, {
    method: "POST",
    body: JSON.stringify(input.data ?? {}),
  });
}
