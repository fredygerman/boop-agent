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
