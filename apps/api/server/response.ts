export type ApiError = {
  code: string;
  message: string;
  details?: unknown;
};

export function ok<T>(data: T, meta?: Record<string, unknown>) {
  return meta ? { ok: true as const, data, meta } : { ok: true as const, data };
}

export function err(code: string, message: string, details?: unknown) {
  const error: ApiError = details === undefined ? { code, message } : { code, message, details };
  return { ok: false as const, error };
}
