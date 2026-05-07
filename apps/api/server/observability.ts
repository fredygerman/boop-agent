type Severity = "debug" | "info" | "warn" | "error";

type LogEvent = {
  traceId?: string;
  jobId?: string;
  entityId?: string;
  component: string;
  severity: Severity;
  message: string;
  data?: Record<string, unknown>;
};

const provider = process.env.OBS_PROVIDER ?? "";
const ingestUrl = process.env.OBS_INGEST_URL ?? "";
const ingestKey = process.env.OBS_API_KEY ?? "";

export function newTraceId(prefix = "trace"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function emitLog(event: LogEvent): Promise<void> {
  const payload = {
    at: new Date().toISOString(),
    provider,
    ...event,
  };
  const line = JSON.stringify(payload);
  if (event.severity === "error") console.error(line);
  else if (event.severity === "warn") console.warn(line);
  else console.log(line);

  if (!ingestUrl) return;
  try {
    await fetch(ingestUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(ingestKey ? { authorization: `Bearer ${ingestKey}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        at: new Date().toISOString(),
        component: "observability",
        severity: "warn",
        message: "log shipping failed",
        data: { error: String(error) },
      }),
    );
  }
}
