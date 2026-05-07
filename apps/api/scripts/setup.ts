#!/usr/bin/env tsx
import prompts from "prompts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseRuntimeEnv } from "@boop/config";

const REPO_ROOT = resolve(new URL(".", import.meta.url).pathname, "../../..");
const ENV_PATH = resolve(REPO_ROOT, ".env.local");
const EXAMPLE_PATH = resolve(REPO_ROOT, ".env.example");

function readEnv(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const lines = readFileSync(path, "utf8").split("\n");
  const env: Record<string, string> = {};
  for (const line of lines) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

function writeEnv(path: string, env: Record<string, string>): void {
  const example = existsSync(EXAMPLE_PATH) ? readFileSync(EXAMPLE_PATH, "utf8") : "";

  let out = "";
  const seen = new Set<string>();
  const sections = example.split(/\n(?=# ----)/);

  for (const section of sections) {
    const sectionKeys = [...section.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]);
    let s = section;
    for (const k of sectionKeys) {
      // Remove ALL existing occurrences of this key in the section (dedupe).
      const pattern = new RegExp(`^${k}=.*(\\r?\\n)?`, "gm");
      const matches = [...s.matchAll(pattern)];
      if (matches.length === 0) continue;

      if (seen.has(k)) {
        // Already written in an earlier section — just strip any re-occurrences.
        s = s.replace(pattern, "");
        continue;
      }

      const v = env[k] ?? "";
      // Replace first occurrence, remove the rest.
      let replaced = false;
      s = s.replace(pattern, (match) => {
        if (!replaced) {
          replaced = true;
          return `${k}=${v}` + (match.endsWith("\n") ? "\n" : "");
        }
        return "";
      });
      seen.add(k);
    }
    out += s + "\n";
  }
  writeFileSync(path, out.trim() + "\n");
}

function banner(s: string) {
  console.log("\n" + "━".repeat(60));
  console.log("  " + s);
  console.log("━".repeat(60));
}

async function main() {
  banner("boop-agent setup");

  console.log(`
What this does:
  1. Asks for the required Postgres, Resend, and S3-compatible storage values
  2. Asks for basic local runtime settings
  3. Writes a clean Postgres-first .env.local

Before you start:
  • Postgres database with pgvector available
  • Resend API key and sender email
  • S3-compatible bucket credentials
  • Claude Code login, or ANTHROPIC_API_KEY if you prefer API-key auth
`);

  const existing = readEnv(ENV_PATH);
  const required = (label: string) => (value: string) =>
    value.trim() ? true : `${label} is required for the Postgres-native runtime`;
  const validUrl = (label: string) => (value: string) => {
    if (!value.trim()) return `${label} is required for the Postgres-native runtime`;
    try {
      new URL(value);
      return true;
    } catch {
      return `${label} must be a valid URL`;
    }
  };
  const validEmail = (label: string) => (value: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? true : `${label} must be a valid email`;

  const answers = await prompts(
    [
      {
        type: "text",
        name: "DATABASE_URL",
        message: "Postgres connection string",
        initial: existing.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/boop_agent",
        validate: required("DATABASE_URL"),
      },
      {
        type: "password",
        name: "RESEND_API_KEY",
        message: "Resend API key",
        initial: existing.RESEND_API_KEY ?? "",
        validate: required("RESEND_API_KEY"),
      },
      {
        type: "text",
        name: "RESEND_FROM_EMAIL",
        message: "Resend sender email",
        initial: existing.RESEND_FROM_EMAIL ?? "",
        validate: validEmail("RESEND_FROM_EMAIL"),
      },
      {
        type: "text",
        name: "S3_ENDPOINT",
        message: "S3-compatible endpoint URL",
        initial: existing.S3_ENDPOINT ?? "",
        validate: validUrl("S3_ENDPOINT"),
      },
      {
        type: "text",
        name: "S3_REGION",
        message: "S3 region",
        initial: existing.S3_REGION ?? "auto",
        validate: required("S3_REGION"),
      },
      {
        type: "text",
        name: "S3_BUCKET",
        message: "S3 bucket name",
        initial: existing.S3_BUCKET ?? "",
        validate: required("S3_BUCKET"),
      },
      {
        type: "text",
        name: "S3_ACCESS_KEY_ID",
        message: "S3 access key id",
        initial: existing.S3_ACCESS_KEY_ID ?? "",
        validate: required("S3_ACCESS_KEY_ID"),
      },
      {
        type: "password",
        name: "S3_SECRET_ACCESS_KEY",
        message: "S3 secret access key",
        initial: existing.S3_SECRET_ACCESS_KEY ?? "",
        validate: required("S3_SECRET_ACCESS_KEY"),
      },
      {
        type: "confirm",
        name: "S3_FORCE_PATH_STYLE",
        message: "Use S3 path-style addressing? (often true for MinIO/R2)",
        initial: existing.S3_FORCE_PATH_STYLE === "true",
      },
      {
        type: "select",
        name: "BOOP_MODEL",
        message: "Which Claude model should the agent use?",
        choices: [
          { title: "claude-sonnet-4-6 (recommended)", value: "claude-sonnet-4-6" },
          { title: "claude-opus-4-6 (slowest, most capable)", value: "claude-opus-4-6" },
          { title: "claude-haiku-4-5 (fastest, cheapest)", value: "claude-haiku-4-5" },
        ],
        initial: 0,
      },
      {
        type: "text",
        name: "PORT",
        message: "Local server port",
        initial: existing.PORT ?? "3456",
        validate: required("PORT"),
      },
      {
        type: "text",
        name: "PUBLIC_URL",
        message: "Public API URL",
        initial: existing.PUBLIC_URL ?? `http://localhost:${existing.PORT ?? "3456"}`,
        validate: validUrl("PUBLIC_URL"),
      },
    ],
    {
      onCancel: () => {
        console.log("Setup cancelled.");
        process.exit(1);
      },
    },
  );

  const env: Record<string, string> = {
    ...existing,
    ...answers,
    S3_FORCE_PATH_STYLE: answers.S3_FORCE_PATH_STYLE ? "true" : "false",
  };
  env.PUBLIC_URL = env.PUBLIC_URL.replace(/\/$/, "");
  parseRuntimeEnv(env);
  writeEnv(ENV_PATH, env);

  banner("Claude authentication");
  console.log(`This project uses your Claude Code subscription — no Anthropic API key needed.

If you haven't already:
  • Install Claude Code:  npm install -g @anthropic-ai/claude-code
  • Run once:              claude
  • Sign in when prompted

The Claude Agent SDK reads the credentials Claude Code saves on disk.
You can override with ANTHROPIC_API_KEY in .env.local if you'd rather use an API key.
`);

  banner("You're set up. Here's how to actually run it.");
  console.log(`
Next:

  pnpm db:migrate
  pnpm db:seed
  pnpm db:smoke
  pnpm dev

In a second terminal, start the worker:

  pnpm worker:dev

Test it:
  • API health:     http://localhost:${env.PORT}/health
  • API readiness:  http://localhost:${env.PORT}/ready
  • Dashboard:      http://localhost:5173

Optional later:
  • Add SENDBLUE_* values if you want iMessage/SMS access.
  • Add COMPOSIO_API_KEY if you want hosted integrations.
  • Add VOYAGE_API_KEY or OPENAI_API_KEY if you prefer paid embeddings over local fallback.
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
