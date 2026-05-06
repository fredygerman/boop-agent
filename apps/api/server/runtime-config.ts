import { clearSetting, getSetting, setSetting } from "./store.js";
let overrideModel: string | null = null;
const MODEL_KEY = "model";

// User-friendly aliases the agent can pass through from iMessage. Resolved to
// canonical Anthropic model IDs before being handed to the SDK.
export const MODEL_ALIASES: Record<string, string> = {
  opus: "claude-opus-4-7",
  "opus 4.7": "claude-opus-4-7",
  sonnet: "claude-sonnet-4-6",
  "sonnet 4.6": "claude-sonnet-4-6",
  haiku: "claude-haiku-4-5-20251001",
  "haiku 4.5": "claude-haiku-4-5-20251001",
};

export const KNOWN_MODELS = new Set<string>([
  "claude-opus-4-7",
  "claude-sonnet-4-6",
  "claude-haiku-4-5-20251001",
]);

export function resolveModelInput(input: string): string | null {
  const lower = input.trim().toLowerCase();
  if (KNOWN_MODELS.has(lower)) return lower;
  return MODEL_ALIASES[lower] ?? null;
}

function envFallback(): string {
  return process.env.BOOP_MODEL ?? "claude-sonnet-4-6";
}

export async function getRuntimeModel(): Promise<string> {
  const stored = await getSetting(MODEL_KEY);
  const normalized = stored && KNOWN_MODELS.has(stored) ? stored : null;
  return overrideModel ?? normalized ?? envFallback();
}

export async function setRuntimeModel(model: string): Promise<void> {
  overrideModel = model;
  await setSetting(MODEL_KEY, model);
}

export async function clearRuntimeModel(): Promise<void> {
  overrideModel = null;
  await clearSetting(MODEL_KEY);
}
