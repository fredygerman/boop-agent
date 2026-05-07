import { pool } from "@boop/db";
import { parseRuntimeEnv } from "@boop/config";
import type { ReadyPayload } from "@boop/types";
import { Resend } from "resend";
import { S3Client, HeadBucketCommand } from "@aws-sdk/client-s3";

const env = parseRuntimeEnv(process.env);

function hasResendConfig() {
  return Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

function hasS3Config() {
  return Boolean(env.S3_ENDPOINT && env.S3_REGION && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY);
}

function pass() {
  return { ok: true as const };
}

function fail(message: string) {
  return { ok: false as const, message };
}

export function validateRuntimeEnvOrThrow() {
  parseRuntimeEnv(process.env);
}

export async function runReadinessChecks(): Promise<ReadyPayload> {
  const checks: ReadyPayload["checks"] = {
    db: pass(),
    pgvector: pass(),
    resend: hasResendConfig() ? pass() : fail("optional: resend env vars not configured"),
    s3: hasS3Config() ? pass() : fail("optional: s3 env vars not configured"),
  };

  try {
    await pool.query("SELECT 1");
  } catch (err) {
    checks.db = fail(String(err));
  }

  try {
    await pool.query("SELECT extname FROM pg_extension WHERE extname = 'vector'");
  } catch (err) {
    checks.pgvector = fail(String(err));
  }

  if (hasResendConfig()) {
    const resend = new Resend(env.RESEND_API_KEY!);
    try {
      await resend.domains.list();
    } catch (err) {
      checks.resend = fail(String(err));
    }
  }

  if (hasS3Config()) {
    const s3 = new S3Client({
      endpoint: env.S3_ENDPOINT!,
      region: env.S3_REGION!,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      },
      forcePathStyle: env.S3_FORCE_PATH_STYLE ?? false,
    });

    try {
      await s3.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET! }));
    } catch (err) {
      checks.s3 = fail(String(err));
    }
  }

  const ok = Object.values(checks).every((check) => check.ok);
  return {
    ok,
    service: "boop-agent",
    checks,
  };
}
