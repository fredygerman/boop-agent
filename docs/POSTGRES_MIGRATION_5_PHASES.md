# Postgres Migration Plan (5 Phases)

This document defines a focused migration path from the current Convex-backed Boop template to a Postgres + pgvector architecture for a personal operations agent (finance, clients, payments, server monitoring, and tasks), while preserving the multi-agent model.

## Current Status Snapshot (Updated)

- Completed:
  - Phase 1A foundation: monorepo (`pnpm` + `turbo`), shared env contract, readiness checks, Drizzle baseline.
  - Phase 1B big-bang runtime cutover: Convex removed from active runtime path, Postgres as primary store.
  - Phase 1C restoration: dashboard parity baseline, dedicated Postgres-backed worker scheduler, hybrid memory recall.
  - Phase 2 finance/clients vertical baseline: clients/deals/invoices, reminder scheduling, approvals, Resend reminder send path.
  - Phase 2B API/UI hardening:
    - unified API response envelope (`ok/data/meta` + standardized error envelope),
    - reusable DataTable + server-side pagination/sort/filter + `nuqs` URL state across major list pages,
    - strict sort allowlists and list-query shared utilities,
    - API contract integration tests for envelope and pagination shape,
    - DB index expansion for real list-query patterns.
- In progress:
  - Final migration and operational hardening for production-grade cutover.
- Next:
  - Complete remaining Convex artifact cleanup and historical data migration strategy.
  - Ship observability/runbooks/backup posture and deployment hardening for cutover confidence.

Latest implementation artifacts:
- Convex archive tag + bundle created (`docs/legacy-convex.md`).
- Core migration commands added:
  - `pnpm migrate:convex:messages`
  - `pnpm migrate:convex:memories`
  - `pnpm migrate:convex:automations`
  - `pnpm migrate:convex:events`
  - `pnpm migrate:convex:validate`
- Deprecation gate command added:
  - `pnpm convex:deprecation-gate`
- Ops hardening docs/scripts added:
  - `docs/RUNBOOK_ROLLBACK_INCIDENT.md`
  - `docs/RUNBOOK_BACKUP_RESTORE_DRILLS.md`
  - `docs/OBSERVABILITY_ALERTS.md`
  - `ops/scripts/postgres-backup-restore-drill.sh`
  - `ops/scripts/s3-restore-drill.sh`

## Goals

- Replace Convex with standard Postgres for structured data.
- Use pgvector for memory and semantic recall.
- Keep hosted integrations (Composio-style) and support custom integrations.
- Add email notifications through Resend.
- Use S3-compatible object storage for files and attachments.
- Convert the project into a monorepo aligned to `/Users/fredygerman/Personal/builds/superspeed`.
- Keep approvals and auditability for sensitive actions.

## Target Monorepo Shape

Follow the same top-level style as `superspeed`:

- `apps/*` for runnable applications
- `packages/*` for shared libraries
- `pnpm-workspace.yaml` with `apps/*` and `packages/*`
- `turbo.json` for build/dev/lint/typecheck/test orchestration

Proposed initial layout:

- `apps/api` (agent backend, routes, workers)
- `apps/dashboard` (responsive web app)
- `packages/db` (schema, migrations, seed, DB utilities)
- `packages/agents` (dispatcher + worker orchestration)
- `packages/integrations` (hosted + custom integration registry)
- `packages/notifications` (Resend templates and sending)
- `packages/storage` (S3-compatible upload/download helpers)
- `packages/types` (shared domain types)
- `packages/config` (eslint/tsconfig/env validation)

## Phase 1: Foundation and Data Model

Status: Completed

Scope:
- Convert repo to `pnpm` + `turbo` monorepo (`apps/*`, `packages/*`) using the `superspeed` structure as reference.
- Set up Postgres and enable pgvector.
- Add migration tooling (Drizzle or Prisma).
- Define initial schema and indexes.
- Prepare environment config for DB, Resend, and S3-compatible storage.

Core tables:
- `users`, `conversations`, `messages`
- `execution_agents`, `agent_logs`, `usage_records`
- `clients`, `deals`, `invoices`, `payments`, `payment_schedules`
- `tasks`, `reminders`, `automations`, `automation_runs`
- `approvals`, `audit_logs`
- `memories`, `memory_embeddings`
- `integrations`, `integration_accounts`
- `documents` (metadata only, file bytes in S3-compatible storage)

Storage and email setup:
- Configure S3-compatible bucket (R2, MinIO, Backblaze B2, AWS S3, etc.).
- Define upload/download policy and signed URL flow.
- Configure Resend for outbound notifications and templates.

Exit criteria:
- Monorepo boots with `pnpm install` and `turbo run dev`. ✅
- Migrations run successfully. ✅
- Local/dev/staging environments connect to DB. ✅
- pgvector similarity query works in a smoke test. ✅
- Resend and S3-compatible credentials validated by health checks. ✅

## Phase 2: Persistence Layer Replacement

Status: Substantially Completed (runtime + dashboard parity baseline done)

Scope:
- Replace Convex query/mutation calls with service/repository modules backed by Postgres in monorepo packages.
- Port critical read/write paths first: messages, agent runs/logs, memory, automations, drafts/approvals.
- Keep HTTP/WebSocket contract stable for the debug UI where possible.

Implementation notes:
- Introduce typed repositories (for example: `MessageRepo`, `MemoryRepo`, `ClientRepo`, `PaymentRepo`).
- Keep business logic in service layer, not in route handlers.
- Add transactional boundaries for sensitive flows (payment state updates, approval transitions).

Exit criteria:
- Core chat flow runs without Convex. ✅
- Agent logs persist and can be streamed to UI. ✅
- Memory read/write and recall use Postgres + pgvector. ✅
- Convex dependency removed from runtime path. ✅ (runtime path)

Phase 2 extensions completed:
- Finance entities and workflows (clients/deals/invoices/reminders/approvals) shipped on Postgres.
- Dedicated scheduler worker and reminder send/approval flow operational.
- API contract and DataTable/URL-state parity implemented across migrated dashboards.

## Phase 3: Integrations Platform (Hosted + Custom)

Status: Partially Completed

Scope:
- Keep hosted integration provider support for OAuth-heavy apps.
- Add a unified integration registry that supports both hosted and custom tools.
- Implement capability and permission declarations per integration.

Examples:
- Hosted: Gmail, Calendar, Slack, GitHub, Notion.
- Custom: payment gateways, bank importers, server diagnostics, internal APIs.

Security model:
- Per-integration scopes (`read`, `draft`, `write`).
- Account-level mapping for multi-account tools.
- Explicit deny-list for dangerous operations unless approved.

Exit criteria:
- Agent can spawn with either hosted or custom integrations. ⚠️ Partial (hosted path is active; custom registry surface needs completion)
- Registry lists active integrations and capabilities. ✅
- Integration actions are logged with account and scope context. ⚠️ Partial (coverage is good but needs formal audit matrix)

## Phase 4: Workflow Safety, Notifications, and Files

Status: In Progress

Scope:
- Enforce draft-and-approval flow for high-risk actions.
- Add notification events for reminders, overdue invoices, task deadlines, and incident alerts.
- Add file handling for invoices, receipts, reports, and diagnostic exports.

Resend usage:
- Email notifications for:
  - upcoming/overdue payment reminders
  - client follow-up reminders
  - server alert digests
  - daily/weekly summaries
- Template strategy:
  - short transactional templates
  - digest templates for daily/weekly rollups

S3-compatible storage usage:
- Store binary assets: invoice PDFs, receipts, exports, uploaded attachments.
- Keep object keys and metadata in Postgres `documents` table.
- Use signed URLs for upload/download and retention policies by file type.

Exit criteria:
- Approval queue gates sensitive writes and sends. ✅ (finance reminder path)
- Resend notifications are delivered for key workflow events. ⚠️ Partial (finance reminders done; broader event coverage pending)
- Upload/download lifecycle works with S3-compatible storage and audit logs. ⚠️ Pending full document/file lifecycle rollout

## Phase 5: UI, Channels, and Cutover

Status: In Progress

Scope:
- Build responsive web-first command center (desktop + mobile).
- Port key panels: chat, clients, payments, tasks, servers, automations, approvals, memory, settings.
- Preserve/upgrade real-time updates via WebSocket or SSE.
- Execute data migration from Convex if historical data is needed.

Cutover plan:
- Run staged migration for critical entities and residual historical records where needed.
- Re-embed migrated memory records into pgvector.
- Validate record counts and sample integrity before final switch.
- Disable Convex runtime path after acceptance checks.

Release readiness:
- Add runbooks for rollback and incident handling.
- Validate backup and restore for Postgres and object storage.
- Confirm alerting, notification reliability, and permission controls.

Exit criteria:
- Web app is fully usable across mobile/desktop viewports. ✅ (core dashboard paths)
- Core workflows (finance, client payments, task management, server diagnostics) work end-to-end. ⚠️ Partial (finance core done; tasks/server vertical depth pending)
- Production cutover complete with documented rollback path. ⚠️ Pending

## What Is Left (Major Migration)

1. Convex completion and data migration
- Remove remaining non-runtime Convex artifacts or formally archive them.
- Decide and execute historical migration scope (messages/memory/automations/events as needed).
- Validate migrated counts and integrity checks before final removal.

2. Operational hardening for production cutover
- Add runbooks for incident/rollback and explicit post-cutover verification checklist.
- Finalize DB backup/restore drills and retention policy for S3-compatible objects.
- Add targeted monitoring/alerts for worker leases, reminder send failures, and readiness regressions.

3. Integrations and permissions completion
- Finish custom integration registry contracts and permission scope matrix.
- Enforce fail-closed behavior uniformly for uncertain scope/action contexts.
- Complete audit coverage review for all external side effects.

4. Workflow depth expansion
- Extend reminder/notification coverage beyond current finance path (task deadlines, server alerts, digests).
- Complete document/file lifecycle (upload, metadata, retention, retrieval) on S3-compatible storage.

5. Final acceptance and launch gates
- End-to-end UAT across chat + automations + finance + approvals + memory.
- Performance checks on indexed list endpoints under realistic loads.
- Signed-off cutover plan with rollback rehearsed.

---

## Non-Negotiable Guardrails

- No autonomous money movement without explicit approval.
- No destructive server operation without explicit approval.
- Every external side effect must be auditable.
- Fail closed on missing permissions or uncertain integration scope.
