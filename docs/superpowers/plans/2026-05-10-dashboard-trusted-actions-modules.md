# Dashboard Modules + Trusted Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mature the dashboard into the owner of finance, tasks, Home Assistant, reminders/approvals, legacy finance visibility, and saved confirmation rules while keeping chat simple and confirmation-card driven.

**Architecture:** Keep `apps/agent` as the conversational surface and keep management/configuration in `apps/dashboard`. Add Postgres-native persistence through `packages/db` and repository helpers in `apps/api/server/store.ts`; expose dashboard and chat behavior through the existing Express API. Trusted Actions become a shared policy layer checked before proposal confirmation, while the dashboard owns rule management.

**Tech Stack:** Next.js App Router dashboard, Next.js agent chat, Express API, Drizzle/Postgres via `packages/db`, shared types in `packages/types`, existing proposal cards and agent interaction pipeline.

---

## Phase 1: Stabilize Daily Operations

**Outcome:** Finance is useful for real daily expense tracking, reminders/approvals stop feeling invoice-first, and old business finance is safely hidden but reachable if needed.

**Files:**
- Modify: `packages/db/src/schema/transactions.ts`
- Modify: `apps/api/server/store.ts`
- Modify: `apps/api/server/index.ts`
- Modify: `apps/api/server/api-contract.test.ts`
- Modify: `apps/dashboard/src/views/finance-page.tsx`
- Modify: `apps/dashboard/src/views/reminders-page.tsx`
- Modify: `apps/dashboard/src/components/dashboard/reminders-approvals-panel.tsx`
- Create: `apps/dashboard/src/views/legacy-finance-page.tsx`
- Create: `apps/dashboard/app/(dashboard)/legacy-finance/page.tsx`
- Modify: `apps/dashboard/src/components/dashboard-shell.tsx`
- Modify: `.env.example`

### Task 1.1: Verify Daily Expense Creation Against Postgres

- [ ] Add an API contract test for `POST /api/finance/transactions` that creates a posted expense and returns an API envelope.
- [ ] Add an API contract test for `GET /api/page/finance-simple` that returns `todayTotal`, `weekTotal`, `todayByCategory`, and `recentTransactions`.
- [ ] Run `pnpm --filter @boop/api test -- server/api-contract.test.ts` and confirm the new tests fail before implementation if endpoints are missing.
- [ ] Confirm existing endpoints pass after implementation.

### Task 1.2: Add Finance Edit/Delete Support

- [ ] Add store helpers in `apps/api/server/store.ts`:
  - `updateTransaction(input: { id: string; amount?: number; currency?: string; category?: string; counterparty?: string; description?: string; paymentMethod?: string; occurredAt?: string })`
  - `deleteTransaction(id: string)` using hard delete or `status = "ignored"`; prefer `status = "ignored"` so the audit trail is safer.
- [ ] Add API endpoints in `apps/api/server/index.ts`:
  - `PATCH /api/finance/transactions/:id`
  - `DELETE /api/finance/transactions/:id`
- [ ] Update tests in `apps/api/server/api-contract.test.ts` for edit/delete envelopes.
- [ ] Keep all changes Postgres-native; do not add another database layer.

### Task 1.3: Add Currency Default Decision

- [ ] Use a setting-backed default currency instead of hardcoding only `USD`.
- [ ] Recommended v1 default: `TZS`, with fallback to `USD` if no setting exists.
- [ ] Add dashboard setting key such as `finance.defaultCurrency` via existing settings storage.
- [ ] Update `apps/dashboard/src/views/finance-page.tsx` so the form initializes from the API response/default setting.
- [ ] Update `.env.example` only if an environment fallback is needed; prefer settings over env for user preference.

### Task 1.4: Add Finance Filters

- [ ] Extend `GET /api/page/finance-simple` query support:
  - `range=today|yesterday|week|custom`
  - `date=YYYY-MM-DD`
  - `from=ISO_DATE`
  - `to=ISO_DATE`
  - `paymentMethod=...`
  - `category=...`
- [ ] Update `getSimpleFinanceOverview()` in `apps/api/server/store.ts` to accept date/payment/category filters.
- [ ] Update dashboard finance UI with filter controls:
  - Today
  - Yesterday
  - This week
  - Custom date
  - Category
  - Payment method: Cash, Card, M-Pesa, Other
- [ ] Preserve table-first recent transactions.

### Task 1.5: Add Daily Note

- [ ] Decide whether a daily note belongs in settings-like key/value storage or a new table.
- [ ] Recommended v1: new table `dailyExpenseNotes` only if notes need history by date; otherwise defer.
- [ ] If implemented, create Drizzle schema in `packages/db/src/schema` and export from `packages/db/src/index.ts`.
- [ ] Add API endpoints:
  - `GET /api/finance/daily-note?date=YYYY-MM-DD`
  - `PUT /api/finance/daily-note`
- [ ] Add a small note panel to `apps/dashboard/src/views/finance-page.tsx`.

### Task 1.6: Clean Reminders/Approvals Page

- [ ] Rename page copy away from invoice/payment language.
- [ ] Make primary sections:
  - General reminders
  - Proposal approvals
  - Scheduled automations
- [ ] Keep old payment reminder/invoice approval data reachable only in a collapsed `Legacy payment reminders` section if needed.
- [ ] If the current `RemindersApprovalsPanel` becomes too mixed, split it into:
  - `apps/dashboard/src/components/dashboard/general-reminders-panel.tsx`
  - `apps/dashboard/src/components/dashboard/proposal-approvals-panel.tsx`
  - `apps/dashboard/src/components/dashboard/scheduled-automations-panel.tsx`

### Task 1.7: Handle Old Business Finance Surfaces

- [ ] Add `Legacy finance` route in dashboard.
- [ ] Move old clients/deals/invoices/engagements UI there if we still want access.
- [ ] Keep it out of primary nav or place it under a subdued `Advanced` link.
- [ ] Do not delete old APIs yet.

### Phase 1 Verification

- [ ] Run `pnpm --filter @boop/api test`.
- [ ] Run `pnpm --filter @boop/dashboard typecheck`.
- [ ] Run `pnpm --filter @boop/dashboard build`.
- [ ] Run `pnpm typecheck`.
- [ ] Start `pnpm api:dev` and manually verify finance add/edit/delete/filter using real Postgres data.

---

## Phase 2: Real Tasks + Trusted Actions Foundation

**Outcome:** Dashboard gets real tasks, and the backend gains a trusted-action policy layer that can later be used by Home Assistant, reminders, and other tools.

**Files:**
- Create: `packages/db/src/schema/tasks.ts`
- Create: `packages/db/src/schema/trusted-actions.ts`
- Modify: `packages/db/src/index.ts`
- Modify: `apps/api/server/store.ts`
- Modify: `apps/api/server/index.ts`
- Modify: `packages/types/src/index.ts`
- Modify: `apps/agent/components/proposal-card.tsx`
- Modify: `apps/api/server/interaction-agent.ts`
- Modify: `apps/dashboard/src/views/tasks-page.tsx`
- Create: `apps/dashboard/src/views/trusted-actions-page.tsx`
- Create: `apps/dashboard/app/(dashboard)/trusted-actions/page.tsx`
- Modify: `apps/dashboard/src/components/dashboard-shell.tsx`

### Task 2.1: Define Task Model

- [ ] Add a `tasks` table with fields:
  - `id`
  - `userId`
  - `title`
  - `detail`
  - `status`: `todo | doing | done | archived`
  - `priority`: `low | normal | high`
  - `source`: `manual | agent | integration`
  - `dueAt`
  - `completedAt`
  - `createdAt`
  - `updatedAt`
- [ ] Keep tasks separate from reminders.
- [ ] Use reminders for time-based nudges; use tasks for work/action items.
- [ ] Add shared DTOs in `packages/types/src/index.ts`.

### Task 2.2: Add Task API

- [ ] Add store helpers:
  - `listTasksPage()`
  - `createTask()`
  - `updateTask()`
  - `deleteTask()` or `archiveTask()`; prefer archive.
- [ ] Add Express endpoints:
  - `GET /api/tasks`
  - `POST /api/tasks`
  - `PATCH /api/tasks/:id`
  - `DELETE /api/tasks/:id`
- [ ] Add API contract tests for list/create/update/archive.

### Task 2.3: Build Dashboard Task UI

- [ ] Replace placeholder `apps/dashboard/src/views/tasks-page.tsx` with a real task board/table hybrid.
- [ ] Keep it operational, not kanban-heavy:
  - top input for quick add
  - filters by status/priority/source
  - table/list of tasks
  - inline complete/archive buttons
- [ ] Add an empty state that explains chat can create tasks but dashboard manages them.

### Task 2.4: Define Trusted Actions Schema

- [ ] Add `trustedActions` table with fields:
  - `id`
  - `userId`
  - `name`
  - `tool`
  - `actionType`
  - `resourceType`
  - `resourceId`
  - `conditionsJson`
  - `riskLevelMax`
  - `enabled`
  - `createdFromProposalId`
  - `lastUsedAt`
  - `useCount`
  - `createdAt`
  - `updatedAt`
- [ ] Rule matching should be structured, not phrase-based.
- [ ] Exact target rules are v1. Avoid broad wildcard rules until we have better safety UX.

### Task 2.5: Add Trusted Actions API

- [ ] Add store helpers:
  - `listTrustedActionsPage()`
  - `createTrustedActionFromProposal()`
  - `findMatchingTrustedAction()`
  - `markTrustedActionUsed()`
  - `updateTrustedAction()`
  - `deleteTrustedAction()` or disable; prefer disable.
- [ ] Add Express endpoints:
  - `GET /api/trusted-actions`
  - `POST /api/agent/proposals/:id/trust`
  - `PATCH /api/trusted-actions/:id`
  - `DELETE /api/trusted-actions/:id`
- [ ] High-risk and critical proposals must not be trustable by default.

### Task 2.6: Add `Always Allow` to Confirmation Cards

- [ ] Update `apps/agent/components/proposal-card.tsx` buttons:
  - `Approve once`
  - `Always allow this exact action`
  - `Decline`
- [ ] Only show `Always allow` when:
  - proposal status is pending
  - proposal risk is low or allowed medium
  - proposal payload has enough structured target data
- [ ] On trust, call `POST /api/proposals/:id/trust` from the agent route, which forwards to `POST /api/agent/proposals/:id/trust`.
- [ ] After trust creation, execute the proposal once and save the trusted rule.

### Task 2.7: Dashboard Trusted Actions Page

- [ ] Add dashboard nav item `Trusted Actions`.
- [ ] Build table with:
  - name
  - tool
  - action
  - target
  - max risk
  - enabled
  - use count
  - last used
  - pause/delete controls
- [ ] Add safety copy explaining that high-risk actions still require confirmation.

### Phase 2 Verification

- [ ] Run `pnpm --filter @boop/api test`.
- [ ] Run `pnpm --filter @boop/agent test`.
- [ ] Run `pnpm --filter @boop/dashboard typecheck`.
- [ ] Run `pnpm --filter @boop/dashboard build`.
- [ ] Run `pnpm typecheck`.
- [ ] Manually verify a low-risk proposal can be trusted and appears in dashboard.
- [ ] Manually verify high-risk proposal does not show `Always allow`.

---

## Phase 3: Home Assistant + Trusted Action Execution

**Outcome:** Home Assistant becomes a real dashboard module, safe actions can execute without repeated confirmation, and risky actions still stop at confirmation cards.

**Files:**
- Create: `apps/api/server/home-assistant.ts`
- Modify: `apps/api/server/index.ts`
- Modify: `apps/api/server/store.ts`
- Modify: `apps/api/server/interaction-agent.ts`
- Modify: `apps/api/server/integrations/registry.ts`
- Modify: `apps/dashboard/src/views/home-assistant-page.tsx`
- Modify: `apps/dashboard/src/views/trusted-actions-page.tsx`
- Modify: `.env.example`
- Modify: `packages/config`

### Task 3.1: Add Home Assistant Config Contract

- [ ] Add env contract through `packages/config`:
  - `HOME_ASSISTANT_URL`
  - `HOME_ASSISTANT_TOKEN`
- [ ] Update `.env.example` with commented guidance.
- [ ] API should fail gracefully if Home Assistant is not configured.

### Task 3.2: Add Home Assistant API Client

- [ ] Create `apps/api/server/home-assistant.ts` with helpers:
  - `getHomeAssistantStatus()`
  - `listHomeAssistantEntities()`
  - `callHomeAssistantService()`
- [ ] Do not expose token to dashboard client.
- [ ] Normalize entities into rooms/devices/scenes where possible.

### Task 3.3: Add Dashboard Home Assistant UI

- [ ] Replace placeholder page with:
  - connection status
  - entity search/filter
  - rooms/devices/scenes sections
  - safe controls for lights/scenes
  - warning copy for locks/security/alarm devices
- [ ] Use dashboard to browse and manage state; do not put this UI in chat.

### Task 3.4: Add Home Assistant Proposal Flow

- [ ] Teach `interaction-agent.ts` to create structured proposals for Home Assistant actions.
- [ ] Proposed payload should include:
  - `tool: "home_assistant"`
  - `actionType`
  - `domain`
  - `service`
  - `entityId`
  - `friendlyName`
  - `riskLevel`
- [ ] Risk rules:
  - low: turn on light, run harmless scene
  - medium: turn off devices, change climate
  - high: unlock, open, disable security, alarm changes
  - critical: destructive or security-sensitive broad commands

### Task 3.5: Check Trusted Actions Before Confirmation

- [ ] In the proposal creation/execution path, call `findMatchingTrustedAction()` before requiring confirmation.
- [ ] If a matching enabled rule exists and proposal risk is allowed:
  - execute immediately
  - create a receipt event saying auto-approved by Trusted Action
  - increment `useCount`
  - update `lastUsedAt`
- [ ] If no rule matches, return normal confirmation card.
- [ ] If rule matches but risk is too high, ignore rule and require confirmation.

### Task 3.6: Add Trusted Action Receipts

- [ ] Update chat timeline events to show when an action was auto-approved.
- [ ] Keep it subtle:
  - `Auto-approved by Trusted Action: Turn on living room light`
- [ ] Add dashboard recent activity item for trusted-action execution.

### Phase 3 Verification

- [ ] Run `pnpm --filter @boop/api test`.
- [ ] Run `pnpm --filter @boop/agent test`.
- [ ] Run `pnpm --filter @boop/dashboard build`.
- [ ] Run `pnpm typecheck`.
- [ ] With Home Assistant configured, manually verify:
  - dashboard shows connection status
  - lights/devices load
  - low-risk light action can be approved once
  - low-risk light action can be saved as trusted
  - next matching light command runs without confirmation
  - lock/security command still requires confirmation

---

## Recommended Execution Order

1. Phase 1 first, because it cleans the everyday dashboard and prevents more confusion.
2. Phase 2 second, because Trusted Actions need schema/API foundations before Home Assistant uses them.
3. Phase 3 third, because Home Assistant is where Trusted Actions become valuable but also risky.

## Safety Rules

- Chat never becomes a structured management UI.
- Dashboard owns management, browsing, filtering, and settings.
- Confirmation cards remain the chat mechanism for decisions.
- Trusted Actions are structured policy rules, not saved prompt phrases.
- High-risk actions always require confirmation unless a later explicit design says otherwise.
- No new database/backend runtime; use Drizzle/Postgres and `apps/api/server/store.ts`.

## Commit Strategy

- Commit after each phase.
- Suggested commits:
  - `feat: polish dashboard daily operations`
  - `feat: add tasks and trusted actions foundation`
  - `feat: add home assistant trusted execution`
