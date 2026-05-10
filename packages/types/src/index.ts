export interface ReadinessState {
  ok: boolean;
  message?: string;
}

export interface ReadyPayload {
  ok: boolean;
  service: string;
  checks: {
    db: ReadinessState;
    pgvector: ReadinessState;
    resend: ReadinessState;
    s3: ReadinessState;
  };
}

export interface AutomationDTO {
  id: string;
  name: string;
  task: string;
  integrations: string[];
  schedule: string;
  timezone: string;
  enabled: boolean;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  notifyConversationId?: string | null;
}

export interface AutomationRunDTO {
  id: string;
  automationId: string;
  status: string;
  result?: string | null;
  error?: string | null;
  agentId?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

export interface EventDTO {
  id: string;
  source: "message" | "agent_log" | "automation_run" | "usage" | "invoice" | "reminder" | "approval";
  title: string;
  detail: string;
  at: string;
}

export interface SettingDTO {
  model: string | null;
  timezone: string | null;
  toggles: {
    automationsEnabled: boolean;
    memoryWriteEnabled: boolean;
  };
  raw: Record<string, string>;
}

export interface MemoryDTO {
  memoryId: string;
  content: string;
  tier: string;
  segment: string;
  importance: number;
  score?: number;
}

export interface MemoryGraphDTO {
  nodes: Array<{
    id: string;
    label: string;
    segment: string;
    tier: string;
    importance: number;
  }>;
  links: Array<{ source: string; target: string }>;
}

export interface ClientDTO {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  status: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealDTO {
  id: string;
  clientId: string;
  title: string;
  stage: string;
  owner?: string | null;
  amount: string;
  currency: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EngagementStatus = "active" | "settled" | "cancelled" | "archived";
export type EngagementType = "resale" | "commission" | "client_project" | "side_business" | "errand" | "other";
export type EngagementParticipantRole = "owner" | "customer" | "partner" | "client" | "vendor" | "runner" | "other";
export type EngagementLedgerEntryType =
  | "income"
  | "expense"
  | "user_cut"
  | "payable"
  | "payable_paid"
  | "receivable"
  | "receivable_received"
  | "refund"
  | "adjustment";

export interface EngagementDTO {
  id: string;
  userId?: string | null;
  clientId?: string | null;
  dealId?: string | null;
  title: string;
  type: EngagementType | string;
  status: EngagementStatus | string;
  currency: string;
  description?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementParticipantDTO {
  id: string;
  engagementId: string;
  name: string;
  role: EngagementParticipantRole | string;
  contact?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementLedgerEntryDTO {
  id: string;
  engagementId: string;
  participantId?: string | null;
  entryType: EngagementLedgerEntryType | string;
  label: string;
  amount: string;
  currency: string;
  occurredAt: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EngagementSummaryDTO {
  engagementId: string;
  currency: string;
  grossIncome: string;
  expenses: string;
  userProfit: string;
  payables: string;
  payablesPaid: string;
  receivables: string;
  receivablesReceived: string;
  refunds: string;
  adjustments: string;
  remainingBalance: string;
  netPosition: string;
}

export interface InvoiceDTO {
  id: string;
  clientId: string;
  dealId?: string | null;
  number: string;
  amountDue: string;
  currency: string;
  dueDate: string;
  status: string;
  issuedAt?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentScheduleDTO {
  id: string;
  invoiceId: string;
  cadence: string;
  timezone: string;
  enabled: boolean;
  requireApproval: boolean;
  nextRunAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentReminderDTO {
  id: string;
  scheduleId: string;
  invoiceId: string;
  clientId: string;
  status: string;
  channel: string;
  reminderType: string;
  approvalId?: string | null;
  providerMessageId?: string | null;
  providerStatus?: string | null;
  retries: number;
  lastError?: string | null;
  sentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalDTO {
  id: string;
  actionType: string;
  resourceId: string;
  status: string;
  payload: string;
  approvedBy?: string | null;
  rejectedReason?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

export interface ConversationDTO {
  id: string;
  title?: string | null;
  summary?: string | null;
  messageCount: number;
  lastActivityAt: string;
}

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
}

export interface ReminderItemDTO {
  id: string;
  sourceType: "general" | "payment";
  title: string;
  detail?: string | null;
  status: "pending" | "due" | "done" | "snoozed" | "cancelled" | "sent" | "awaiting_approval" | "failed";
  dueAt: string;
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  title: string;
  body: string;
  sourceType: string;
  sourceId: string;
  readAt?: string | null;
  createdAt: string;
}

export interface PushSubscriptionDTO {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type AgentCategory = "finance" | "clients" | "tasks" | "servers" | "reminders" | "approvals";

export type AgentIntent =
  | "add_income"
  | "add_expense"
  | "record_client_payment"
  | "check_overdue_invoices"
  | "schedule_payment_reminder"
  | "create_approval_request"
  | "create_engagement"
  | "add_engagement_entry"
  | "update_engagement_entry"
  | "mark_engagement_paid"
  | "summarize_engagement"
  | "close_engagement"
  | "add_client_note"
  | "create_deal"
  | "follow_up_client"
  | "create_task"
  | "plan_day"
  | "check_server_health"
  | "investigate_error"
  | "create_reminder"
  | "review_approvals";

export interface QuickActionContext {
  category?: AgentCategory;
  intent?: AgentIntent | string;
  source?: "chat" | "quick_action";
}

export interface FinanceSummaryDTO {
  overdueCount: number;
  dueSoonCount: number;
  expectedAmount: string;
  expectedCurrency: string;
  pendingApprovalsCount: number;
}

export interface TransactionDTO {
  id: string;
  userId?: string | null;
  clientId?: string | null;
  invoiceId?: string | null;
  type: "income" | "expense" | "client_payment";
  amount: string;
  currency: string;
  category?: string | null;
  counterparty?: string | null;
  description?: string | null;
  paymentMethod?: string | null;
  source: "manual" | "agent" | "integration";
  status: "posted" | "pending" | "ignored";
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = "open" | "done" | "archived";
export type TaskPriority = "low" | "medium" | "high";
export type TaskDueBucket = "today" | "overdue" | "upcoming" | "none";

export interface TaskDTO {
  id: string;
  userId: string;
  title: string;
  notes?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TasksListQueryDTO {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: TaskStatus | "";
  priority?: TaskPriority | "";
  dueBucket?: TaskDueBucket | "";
  sortBy?: "createdAt" | "updatedAt" | "dueDate" | "priority" | "title" | "status";
  order?: "asc" | "desc";
}

export interface TrustedActionRuleDTO {
  id: string;
  userId: string;
  actionType: string;
  resourceType?: string | null;
  category?: string | null;
  signature: string;
  scope: Record<string, unknown>;
  isActive: boolean;
  lastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HomeAssistantSettingsDTO {
  userId: string;
  baseUrl: string;
  tokenConfigured: boolean;
  enabled: boolean;
  lastCheckAt?: string | null;
  lastCheckOk?: boolean | null;
  lastCheckMessage?: string | null;
}

export interface HomeAssistantConnectionTestDTO {
  ok: boolean;
  message: string;
  checkedAt: string;
}

export interface HomeAssistantRoomDTO {
  id: string;
  name: string;
  entityCount: number;
}

export interface HomeAssistantEntityDTO {
  entityId: string;
  domain: string;
  name: string;
  room: string;
  state: string;
  available: boolean;
  attributes: Record<string, unknown>;
}

export interface HomeAssistantSceneDTO {
  entityId: string;
  name: string;
  room: string;
  state: string;
}

export type HomeAssistantActionRisk = "low" | "medium" | "high" | "critical";

export interface HomeAssistantActionResultDTO {
  executed: boolean;
  risk: HomeAssistantActionRisk;
  proposalId?: string;
  result?: Record<string, unknown>;
}

export type ActionProposalStatus = "pending" | "approved" | "declined" | "executed" | "failed" | "expired" | "stale";

export type ActionRiskLevel = "low" | "medium" | "high" | "critical";

export interface ActionProposalDTO {
  id: string;
  conversationId: string;
  userId?: string | null;
  category: AgentCategory | string;
  actionType: string;
  resourceType?: string | null;
  resourceId?: string | null;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  riskLevel: ActionRiskLevel;
  status: ActionProposalStatus;
  expiresAt?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  executionResult?: Record<string, unknown> | string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ActionProposalDecisionDTO {
  proposal: ActionProposalDTO;
  executed: boolean;
  result?: Record<string, unknown> | string | null;
}

export interface ToolEventDTO {
  id: string;
  conversationId?: string | null;
  turnId?: string | null;
  scope: "dispatcher" | "agent";
  agentId?: string | null;
  agentName?: string | null;
  name: string;
  label: string;
  input?: Record<string, unknown> | string | null;
  accounts?: string[];
  status: "started" | "completed" | "failed";
  createdAt: string;
}

export type ConversationEventType = "tool_event" | "proposal_created" | "receipt" | "status" | "error";

export interface ConversationEventDTO {
  id: string;
  conversationId: string;
  turnId?: string | null;
  type: ConversationEventType;
  resourceType?: string | null;
  resourceId?: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export type ConversationTimelineItemDTO =
  | { id: string; type: "message"; turnId?: string | null; at: string; message: ChatMessageDTO }
  | { id: string; type: "tool_event"; turnId?: string | null; at: string; event: ToolEventDTO }
  | { id: string; type: "proposal"; turnId?: string | null; at: string; proposal: ActionProposalDTO }
  | { id: string; type: "receipt"; turnId?: string | null; at: string; event: ConversationEventDTO }
  | { id: string; type: "status"; turnId?: string | null; at: string; event: ConversationEventDTO }
  | { id: string; type: "error"; turnId?: string | null; at: string; event: ConversationEventDTO };

export interface ChatResponseDTO {
  turnId?: string;
  reply: string;
  proposals?: ActionProposalDTO[];
  toolEvents?: ToolEventDTO[];
}
