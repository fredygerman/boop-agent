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
  source: "message" | "agent_log" | "automation_run" | "usage";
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
