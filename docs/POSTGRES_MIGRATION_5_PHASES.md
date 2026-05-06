# Postgres Migration Plan (5 Phases)

This document defines a focused migration path from the current Convex-backed Boop template to a Postgres + pgvector architecture for a personal operations agent (finance, clients, payments, server monitoring, and tasks), while preserving the multi-agent model.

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
- Monorepo boots with `pnpm install` and `turbo run dev`.
- Migrations run successfully.
- Local/dev/staging environments connect to DB.
- pgvector similarity query works in a smoke test.
- Resend and S3-compatible credentials validated by health checks.

## Phase 2: Persistence Layer Replacement

Scope:
- Replace Convex query/mutation calls with service/repository modules backed by Postgres in monorepo packages.
- Port critical read/write paths first: messages, agent runs/logs, memory, automations, drafts/approvals.
- Keep HTTP/WebSocket contract stable for the debug UI where possible.

Implementation notes:
- Introduce typed repositories (for example: `MessageRepo`, `MemoryRepo`, `ClientRepo`, `PaymentRepo`).
- Keep business logic in service layer, not in route handlers.
- Add transactional boundaries for sensitive flows (payment state updates, approval transitions).

Exit criteria:
- Core chat flow runs without Convex.
- Agent logs persist and can be streamed to UI.
- Memory read/write and recall use Postgres + pgvector.
- Convex dependency removed from runtime path.

## Phase 3: Integrations Platform (Hosted + Custom)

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
- Agent can spawn with either hosted or custom integrations.
- Registry lists active integrations and capabilities.
- Integration actions are logged with account and scope context.

## Phase 4: Workflow Safety, Notifications, and Files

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
- Approval queue gates sensitive writes and sends.
- Resend notifications are delivered for key workflow events.
- Upload/download lifecycle works with S3-compatible storage and audit logs.

## Phase 5: UI, Channels, and Cutover

Scope:
- Build responsive web-first command center (desktop + mobile).
- Port key panels: chat, clients, payments, tasks, servers, automations, approvals, memory, settings.
- Preserve/upgrade real-time updates via WebSocket or SSE.
- Execute data migration from Convex if historical data is needed.

Cutover plan:
- Run dual-write or staged migration for critical entities (messages, memories, automations).
- Re-embed migrated memory records into pgvector.
- Validate record counts and sample integrity before final switch.
- Disable Convex runtime path after acceptance checks.

Release readiness:
- Add runbooks for rollback and incident handling.
- Validate backup and restore for Postgres and object storage.
- Confirm alerting, notification reliability, and permission controls.

Exit criteria:
- Web app is fully usable across mobile/desktop viewports.
- Core workflows (finance, client payments, task management, server diagnostics) work end-to-end.
- Production cutover complete with documented rollback path.

---

## Non-Negotiable Guardrails

- No autonomous money movement without explicit approval.
- No destructive server operation without explicit approval.
- Every external side effect must be auditable.
- Fail closed on missing permissions or uncertain integration scope.
