function baseUrl() {
  return process.env.API_BASE_URL ?? "http://localhost:3456";
}

export async function fetchServerApi<T>(path: string, params?: Record<string, string | number | undefined>) {
  const url = new URL(path, baseUrl());
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === "") continue;
      url.searchParams.set(key, String(value));
    }
  }
  const response = await fetch(url, { cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.error?.message ?? `Request failed (${response.status})`);
  }
  return payload.data as T;
}
