import type { Env } from "../config/env";
import { hasExotelCallCredentials } from "../config/env";
import type { TelephonyProvider } from "../telephony/interface";
import { ExotelProvider } from "../telephony/exotel";
import { MockTelephonyProvider } from "../telephony/mock";
import type { VoiceProvider } from "./interface";
import { NovaSonicClient } from "./nova-sonic";
import { MockVoiceProvider } from "./mock-voice";

export class MissingProviderCredentialsError extends Error {}

/**
 * Never silently falls back from a real provider to mock: if VOICE_PROVIDER
 * or TELEPHONY_PROVIDER is set to the real value, the real implementation is
 * constructed — if it's actually unusable (no credentials), it fails loudly
 * at the point of use, not by quietly becoming a mock.
 */
export function createVoiceProvider(env: Env): VoiceProvider {
  if (env.VOICE_PROVIDER === "mock") {
    return new MockVoiceProvider();
  }
  // "nova": construction itself needs no credentials (AWS SDK resolves them
  // lazily via the standard credential chain on first real call); if none
  // are resolvable, the SDK throws a CredentialsProviderError when the
  // session actually opens — that's the "fail clearly" point for this path.
  return new NovaSonicClient({ env });
}

export function createTelephonyProvider(env: Env): TelephonyProvider {
  if (env.TELEPHONY_PROVIDER === "mock") {
    return new MockTelephonyProvider();
  }
  if (!hasExotelCallCredentials(env)) {
    throw new MissingProviderCredentialsError(
      "TELEPHONY_PROVIDER=exotel but EXOTEL_ACCOUNT_SID/EXOTEL_API_KEY/EXOTEL_API_TOKEN/EXOTEL_CALLER_ID/PUBLIC_BASE_URL " +
        "are not fully configured. Set TELEPHONY_PROVIDER=mock for local development, or complete Exotel config."
    );
  }
  return new ExotelProvider(env);
}
