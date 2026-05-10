import { z } from "zod";

const optionalEnv = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    },
    schema.optional(),
  );

const EnvSchema = z.object({
  DATABASE_URL: z
    .string({ required_error: "set DATABASE_URL to your Postgres connection string" })
    .min(1, "set DATABASE_URL to your Postgres connection string"),
  RESEND_API_KEY: optionalEnv(z.string().min(1, "set RESEND_API_KEY for email notifications")),
  RESEND_FROM_EMAIL: optionalEnv(z.string().email("set RESEND_FROM_EMAIL to a valid sender email")),
  S3_ENDPOINT: optionalEnv(z.string().url("set S3_ENDPOINT to a valid S3-compatible endpoint URL")),
  S3_REGION: optionalEnv(z.string().min(1, "set S3_REGION for your S3-compatible bucket")),
  S3_BUCKET: optionalEnv(z.string().min(1, "set S3_BUCKET to your storage bucket name")),
  S3_ACCESS_KEY_ID: optionalEnv(z.string().min(1, "set S3_ACCESS_KEY_ID for storage access")),
  S3_SECRET_ACCESS_KEY: optionalEnv(z.string().min(1, "set S3_SECRET_ACCESS_KEY for storage access")),
  HOME_ASSISTANT_TOKEN_ENCRYPTION_KEY: optionalEnv(z.string().min(16, "set HOME_ASSISTANT_TOKEN_ENCRYPTION_KEY with at least 16 characters")),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
});

export type RuntimeEnv = z.infer<typeof EnvSchema>;

export function parseRuntimeEnv(raw: Record<string, string | undefined>): RuntimeEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Postgres-native environment is incomplete. Run \`pnpm setup\` or copy \`.env.example\` to \`.env.local\`, then fill in required values. Missing/invalid values: ${issues}`,
    );
  }
  return parsed.data;
}
