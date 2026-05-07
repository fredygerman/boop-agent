# Postgres-Native Build Plan

This document tracks the rewrite into a Postgres + pgvector personal operations agent. The active product is Postgres-first; fresh installs do not need historical imports.

## Current Status

- Completed:
  - Monorepo foundation with `pnpm`, `turbo`, `apps/*`, and `packages/*`.
  - Postgres/Drizzle schema, migrations, pgvector baseline, env validation, readiness checks.
  - Runtime persistence on Postgres for chat, agents, logs, memory, automations, approvals, and finance entities.
  - Dedicated worker for automations and payment reminders.
  - Dashboard route split, DataTable consistency, server-side sorting/filtering/pagination, and `nuqs` URL state.
  - Unified API response contract with contract tests.
  - Production hardening scaffolds: observability hooks, alert checks, rollback runbooks, backup/restore drill scripts.
  - Runtime guard that blocks old backend imports from reappearing.
- Optional:
  - Legacy JSON import support exists for users with old exported data. Fresh installs can ignore it. See `docs/LEGACY_IMPORTS.md`.

## Phase 1: Foundation

Status: Completed

- Convert to monorepo structure aligned to the `superspeed` style.
- Add `packages/db`, `packages/config`, and `packages/types`.
- Add Drizzle migrations, Postgres client, pgvector smoke path, and runtime env contract.
- Add `/health` and `/ready` checks for DB, pgvector, Resend, and S3-compatible storage.

## Phase 2: Runtime + Dashboard Parity

Status: Completed

- Use Postgres as authoritative persistence for messages, conversations, agents, logs, memory, automations, approvals, and finance data.
- Restore dashboard panels on API-backed data.
- Add scheduler worker for automations and reminders.
- Upgrade memory recall to pgvector-first retrieval with keyword fallback.
- Standardize API envelopes and list responses for reusable table components.

## Phase 3: Finance + Approvals

Status: Completed

- Add clients, deals, invoices, payment schedules, reminders, approvals, and audit logs.
- Implement approval-gated reminder flow.
- Add Resend finance reminder templates and worker delivery path.
- Add reporting panels and server-side list contracts.

## Phase 4: Operations Hardening

Status: In Progress

- Hosted observability env hooks are available via:
  - `OBS_PROVIDER`
  - `OBS_INGEST_URL`
  - `OBS_API_KEY`
  - `ALERT_WEBHOOK_URL`
- Runbooks are available:
  - `docs/OBSERVABILITY_ALERTS.md`
  - `docs/RUNBOOK_ROLLBACK_INCIDENT.md`
  - `docs/RUNBOOK_BACKUP_RESTORE_DRILLS.md`
- Drill commands are available:
  - `pnpm ops:monitor`
  - `pnpm ops:drill:postgres`
  - `pnpm ops:drill:s3`

Remaining work:
- Wire real hosted observability credentials in the deployment environment.
- Run real Postgres and S3 restore drills against staging/prod infrastructure.
- Capture RTO/RPO values from the drills.

## Phase 5: Product Expansion

Status: Next

- Complete task management vertical.
- Complete server monitoring and diagnostics vertical.
- Expand notification coverage beyond finance reminders.
- Complete document/file lifecycle on S3-compatible storage.
- Finish custom integration permission matrix and audit review.

## Fresh Install Path

```bash
pnpm install
pnpm db:migrate
pnpm db:smoke
pnpm dev
pnpm worker:dev
```

Required env:

- `DATABASE_URL`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `S3_ENDPOINT`
- `S3_REGION`
- `S3_BUCKET`
- `S3_ACCESS_KEY_ID`
- `S3_SECRET_ACCESS_KEY`

## Guardrails

- No autonomous money movement.
- Sensitive sends/actions require approval.
- External side effects must be auditable.
- Runtime fails fast when required infrastructure env is missing.
