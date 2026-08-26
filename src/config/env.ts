import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),

  AWS_REGION: z.string().min(1).default("ap-northeast-1"),
  // AWS credentials are optional here on purpose: the SDK's standard credential
  // chain (env vars, shared config/profile, EC2/ECS role) can resolve them.
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  NOVA_MODEL_ID: z.string().min(1).default("amazon.nova-2-sonic-v1:0"),

  EXOTEL_API_BASE: z.string().url().default("https://api.exotel.com"),
  EXOTEL_ACCOUNT_SID: z.string().optional(),
  EXOTEL_API_KEY: z.string().optional(),
  EXOTEL_API_TOKEN: z.string().optional(),
  EXOTEL_CALLER_ID: z.string().optional(),

  PUBLIC_BASE_URL: z.string().url().optional(),

  EXOTEL_STREAM_SAMPLE_RATE: z.coerce.number().int().positive().default(16000),

  // Local-first M2: default to fully offline mock providers. Real providers
  // are opt-in, never a silent fallback.
  VOICE_PROVIDER: z.enum(["nova", "mock"]).default("mock"),
  TELEPHONY_PROVIDER: z.enum(["exotel", "mock"]).default("mock"),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Never dump raw process.env (could contain secrets) — only field-level issues.
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${issues.join("\n")}`);
  }
  return parsed.data;
}

export const env = loadEnv();

/** True once the app has enough config to place a real Exotel call. */
export function hasExotelCallCredentials(env_: Env): boolean {
  return Boolean(
    env_.EXOTEL_ACCOUNT_SID &&
      env_.EXOTEL_API_KEY &&
      env_.EXOTEL_API_TOKEN &&
      env_.EXOTEL_CALLER_ID &&
      env_.PUBLIC_BASE_URL
  );
}
