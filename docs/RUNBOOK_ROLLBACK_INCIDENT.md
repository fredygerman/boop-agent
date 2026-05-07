# Runbook: Rollback and Incident Response

## Decision Tree

1. Readiness degraded (`/ready` not ok):
- Pause incoming automation execution by scaling worker to 0.
- Confirm DB/S3/Resend sub-check failures from readiness payload.
- If dependency outage is external, keep API live in degraded mode and queue retries.

2. Worker lease contention or stuck jobs:
- Run `pnpm --filter @boop/api tsx scripts/ops-monitor.ts`.
- If stale leases found, restart worker and verify lease counts return to zero.
- If recurrence persists, reduce worker replica count and investigate lock duration.

3. Reminder delivery regression:
- Check failed reminder count alert.
- Pause reminder sends (set schedule `enabled=0` for affected jobs).
- Reprocess only approved reminders after provider incident clears.

## Safe Mode Actions

- Pause worker:
  - deployment-level scale to zero replicas.
- Disable automations globally (settings toggle + worker paused).
- Keep API read paths available for dashboard diagnostics.

## Rollback Procedure

1. Stop workers.
2. Restore Postgres from latest verified snapshot/PITR point.
3. Validate with:
  - `select count(*) from messages;`
  - `select count(*) from memories;`
  - `select count(*) from automations;`
4. Run readiness check and smoke tests.
5. Start one worker replica and monitor alerts for 15 minutes before full scale.

## Post-Incident Checklist

- Save incident timeline and root cause.
- Link affected alerts and traces.
- Document remediation and prevention actions.
