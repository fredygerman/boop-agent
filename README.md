# Boop Agent

Postgres-native personal operations agent with a web dashboard, worker scheduler, memory recall, finance workflows, hosted integrations, Resend email notifications, and S3-compatible storage.

The current project is designed to run directly on Postgres. You do not need any previous backend, exported data, or legacy service connection to start using it.

## What It Does

- Chat and agent runtime backed by Postgres.
- Multi-agent execution with logs, retry/cancel, and dashboard visibility.
- Dashboard for overview, finance, reminders, approvals, automations, events, memory, settings, and connections.
- Finance workflow for clients, deals, invoices, payment reminders, approval gates, and reminder delivery.
- Dedicated worker for automations and payment schedules.
- Memory storage with pgvector-backed recall and keyword fallback.
- Hosted integrations through Composio, with room for custom integration modules.
- Resend for outbound email and S3-compatible storage for files/object workflows.

## Requirements

- Node.js `>=20.17.0`
- pnpm `9.15.4`
- Postgres with `pgvector`
- Resend account/API key
- S3-compatible bucket
- Claude Code login or an Anthropic API key
- Optional: Sendblue for iMessage/SMS webhook flows
- Optional: Composio for hosted OAuth integrations

## Fresh Postgres Setup

Install dependencies:

```bash
pnpm install
```

Create `.env.local` from `.env.example` and set the required values:

```bash
DATABASE_URL=postgres://...
RESEND_API_KEY=...
RESEND_FROM_EMAIL=you@example.com
S3_ENDPOINT=https://...
S3_REGION=...
S3_BUCKET=...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

Run migrations and smoke checks:

```bash
pnpm db:migrate
pnpm db:smoke
```

Start the dashboard/API:

```bash
pnpm dev
```

Start the worker in a separate terminal:

```bash
pnpm worker:dev
```

Useful URLs:

- API health: `http://localhost:3456/health`
- API readiness: `http://localhost:3456/ready`
- Dashboard: `http://localhost:5173`

## Common Commands

```bash
pnpm dev              # API + dashboard
pnpm worker:dev       # scheduler/automation worker
pnpm typecheck        # guard + TS typecheck
pnpm test             # workspace tests
pnpm build            # production build/type validation
pnpm db:migrate       # apply Drizzle migrations
pnpm db:smoke         # DB + vector smoke check
pnpm ops:monitor      # readiness/worker/reminder alert checks
```

## Optional Legacy Imports

Most fresh installs should ignore this section.

If you have JSON exports from an older system and want to import them, place files in:

```text
data/legacy-import/messages.json
data/legacy-import/memories.json
data/legacy-import/automations.json
data/legacy-import/events.json
```

Then run:

```bash
pnpm legacy:import:all -- --dry-run
pnpm legacy:import:all
pnpm legacy:import:validate
```

The importer is idempotent, checkpointed, and writes reports to `data/migration-reports/`.

## Operations

Runbooks and operational checks live in `docs/`:

- [Observability and Alerts](docs/OBSERVABILITY_ALERTS.md)
- [Rollback and Incident Response](docs/RUNBOOK_ROLLBACK_INCIDENT.md)
- [Backup and Restore Drills](docs/RUNBOOK_BACKUP_RESTORE_DRILLS.md)

Backup drill scripts:

```bash
pnpm ops:drill:postgres
pnpm ops:drill:s3
```

## Project Shape

```text
apps/api          API server, chat/runtime routes, setup scripts
apps/dashboard    React dashboard
apps/worker       Scheduler and reminder worker
packages/db       Drizzle schema, migrations, DB client
packages/config   Shared runtime env validation
packages/types    Shared types
docs              Runbooks and migration notes
ops/scripts       Backup/restore drill scripts
```

## Safety Rules

- No autonomous money movement.
- Sensitive sends/actions require approval gates.
- External side effects are logged for auditability.
- Runtime fails fast when required Postgres/Resend/S3 env is missing.
