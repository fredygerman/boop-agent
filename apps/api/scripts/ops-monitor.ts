#!/usr/bin/env tsx
import { db } from "@boop/db";
import { sql } from "drizzle-orm";

type CheckResult = {
  key: string;
  ok: boolean;
  severity: "info" | "warn" | "error";
  message: string;
  value?: number;
};

const READY_URL = process.env.READY_URL ?? "http://localhost:3456/ready";
const ALERT_WEBHOOK_URL = process.env.ALERT_WEBHOOK_URL ?? "";
const REMINDER_FAILURE_THRESHOLD = Number(process.env.REMINDER_FAILURE_THRESHOLD ?? 5);
const STALE_LEASE_MINUTES = Number(process.env.STALE_LEASE_MINUTES ?? 5);

async function checkReadiness(): Promise<CheckResult> {
  try {
    const res = await fetch(READY_URL);
    if (!res.ok) {
      return {
        key: "readiness",
        ok: false,
        severity: "error",
        message: `readiness failed with status ${res.status}`,
      };
    }
    const body = await res.json();
    return {
      key: "readiness",
      ok: Boolean(body.ok),
      severity: body.ok ? "info" : "error",
      message: body.ok ? "ready" : "not ready",
    };
  } catch (error) {
    return {
      key: "readiness",
      ok: false,
      severity: "error",
      message: `readiness check error: ${String(error)}`,
    };
  }
}

async function checkStaleLeases(): Promise<CheckResult[]> {
  const rows = await db.execute(sql`
    select
      (select count(*)::int from automations where lease_owner is not null and lease_expires_at < now() - (${STALE_LEASE_MINUTES} || ' minutes')::interval) as stale_automation_leases,
      (select count(*)::int from payment_schedules where lease_owner is not null and lease_expires_at < now() - (${STALE_LEASE_MINUTES} || ' minutes')::interval) as stale_payment_schedule_leases
  `) as any;
  const r = (rows.rows ?? rows)[0] ?? {};
  const a = Number(r.stale_automation_leases ?? 0);
  const p = Number(r.stale_payment_schedule_leases ?? 0);
  return [
    {
      key: "stale_automation_leases",
      ok: a === 0,
      severity: a === 0 ? "info" : "warn",
      message: a === 0 ? "no stale automation leases" : `${a} stale automation leases`,
      value: a,
    },
    {
      key: "stale_payment_schedule_leases",
      ok: p === 0,
      severity: p === 0 ? "info" : "warn",
      message: p === 0 ? "no stale payment schedule leases" : `${p} stale payment schedule leases`,
      value: p,
    },
  ];
}

async function checkReminderFailures(): Promise<CheckResult> {
  const rows = await db.execute(sql`
    select count(*)::int as failed_count
    from payment_reminders
    where status = 'failed'
      and updated_at > now() - interval '30 minutes'
  `) as any;
  const failed = Number((rows.rows ?? rows)[0]?.failed_count ?? 0);
  const ok = failed < REMINDER_FAILURE_THRESHOLD;
  return {
    key: "reminder_failures_30m",
    ok,
    severity: ok ? "info" : "error",
    message: ok
      ? `${failed} reminder failures in last 30m`
      : `${failed} reminder failures in last 30m (threshold ${REMINDER_FAILURE_THRESHOLD})`,
    value: failed,
  };
}

async function sendAlert(results: CheckResult[]) {
  if (!ALERT_WEBHOOK_URL) return;
  const failed = results.filter((r) => !r.ok);
  if (!failed.length) return;
  await fetch(ALERT_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      at: new Date().toISOString(),
      source: "ops-monitor",
      failures: failed,
      all: results,
    }),
  });
}

async function main() {
  const checks: CheckResult[] = [];
  checks.push(await checkReadiness());
  checks.push(...(await checkStaleLeases()));
  checks.push(await checkReminderFailures());
  await sendAlert(checks);
  console.log(JSON.stringify({ at: new Date().toISOString(), checks }, null, 2));
  const ok = checks.every((c) => c.ok);
  if (!ok) process.exitCode = 2;
}

main().catch((error) => {
  console.error("[ops-monitor] fatal", error);
  process.exit(1);
});
