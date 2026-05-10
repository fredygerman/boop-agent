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
  BETTER_AUTH_SECRET: optionalEnv(z.string().min(1)).default("dev-secret-change-me"),
  BETTER_AUTH_URL: optionalEnv(z.string().url()).default("http://localhost:3001"),
  INTERNAL_API_KEY: optionalEnv(z.string().min(1)).default("dev-internal-key"),
  API_BASE_URL: optionalEnv(z.string().url()).default("http://localhost:3456"),
  NEXT_PUBLIC_API_WS_URL: optionalEnv(z.string().url()).default("ws://localhost:3456/ws"),
  NEXT_PUBLIC_AGENT_APP_URL: optionalEnv(z.string().url()),
  NEXT_PUBLIC_DASHBOARD_URL: optionalEnv(z.string().url()).default("http://localhost:5173"),
  WEB_PUSH_PUBLIC_KEY: optionalEnv(z.string()),
  WEB_PUSH_PRIVATE_KEY: optionalEnv(z.string()),
  WEB_PUSH_SUBJECT: optionalEnv(z.string()),
});

export function getEnv() {
  return EnvSchema.parse({
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    INTERNAL_API_KEY: process.env.INTERNAL_API_KEY,
    API_BASE_URL: process.env.API_BASE_URL,
    NEXT_PUBLIC_API_WS_URL: process.env.NEXT_PUBLIC_API_WS_URL,
    NEXT_PUBLIC_AGENT_APP_URL: process.env.NEXT_PUBLIC_AGENT_APP_URL,
    NEXT_PUBLIC_DASHBOARD_URL: process.env.NEXT_PUBLIC_DASHBOARD_URL,
    WEB_PUSH_PUBLIC_KEY: process.env.WEB_PUSH_PUBLIC_KEY,
    WEB_PUSH_PRIVATE_KEY: process.env.WEB_PUSH_PRIVATE_KEY,
    WEB_PUSH_SUBJECT: process.env.WEB_PUSH_SUBJECT,
  });
}
