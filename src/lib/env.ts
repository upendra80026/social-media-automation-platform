import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default("postgresql://postgres:postgres@localhost:5432/socialpilot_ai?schema=public"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 characters")
    .default("dev-only-socialpilot-ai-session-secret-change-me"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  PUBLISHING_PROVIDER: z.enum(["mock", "meta"]).default("mock"),
  MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  META_PAGE_ACCESS_TOKEN: z.string().optional().default(""),
  META_FACEBOOK_PAGE_ID: z.string().optional().default(""),
  META_INSTAGRAM_ACCOUNT_ID: z.string().optional().default(""),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5)
});

let cachedEnv: z.infer<typeof serverEnvSchema> | null = null;

export function getEnv() {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment configuration: ${parsed.error.message}`);
  }
  if (
    parsed.data.NODE_ENV === "production" &&
    parsed.data.SESSION_SECRET === "dev-only-socialpilot-ai-session-secret-change-me"
  ) {
    throw new Error("SESSION_SECRET must be explicitly configured in production");
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
}
