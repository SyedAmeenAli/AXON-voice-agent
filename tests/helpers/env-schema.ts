import { z } from "zod";

/**
 * Standalone copy of the env schema for unit testing, so tests don't trigger
 * src/config/env.ts's module-load-time validation/throw against whatever the
 * test runner's process.env happens to contain. Keep in sync with src/config/env.ts.
 */
export const envSchemaForTest = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  AWS_REGION: z.string().min(1).default("ap-northeast-1"),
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
  VOICE_PROVIDER: z.enum(["nova", "mock"]).default("mock"),
  TELEPHONY_PROVIDER: z.enum(["exotel", "mock"]).default("mock"),
});
