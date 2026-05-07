# Observability and Alerts

## Hosted Observability Inputs

Environment variables:
- `OBS_PROVIDER` (label only, e.g. `grafana-cloud`, `datadog`, `newrelic`)
- `OBS_INGEST_URL` (HTTP endpoint for log/event ingestion)
- `OBS_API_KEY` (optional bearer token)
- `ALERT_WEBHOOK_URL` (webhook for monitor alerts)

Structured fields emitted:
- `traceId`
- `jobId`
- `entityId`
- `component`
- `severity`
- `message`
- `data`

## Core Alert Signals

1. Readiness failures
- Trigger when `/ready` is non-200 or `{ ok: false }`.

2. Worker lease regressions
- Trigger on stale automation leases.
- Trigger on stale payment schedule leases.

3. Reminder failures
- Trigger when failed reminders in last 30m exceed threshold.

## Alert Check Command

```bash
pnpm --filter @boop/api tsx scripts/ops-monitor.ts
```

Exit code:
- `0`: healthy
- `2`: one or more failing checks

## Playbook Links

- Rollback and incident handling: `docs/RUNBOOK_ROLLBACK_INCIDENT.md`
- Backup/restore drills: `docs/RUNBOOK_BACKUP_RESTORE_DRILLS.md`
