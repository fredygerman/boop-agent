import { Cron } from "croner";

export function computeNextRunAt(schedule: string, timezone = "UTC", startFrom = new Date()): Date | null {
  try {
    const job = new Cron(schedule, {
      timezone,
      paused: true,
      legacyMode: false,
    });
    const next = job.nextRun(startFrom);
    return next ?? null;
  } catch {
    return null;
  }
}
