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
