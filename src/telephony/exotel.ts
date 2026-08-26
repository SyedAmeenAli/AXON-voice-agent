import type { Env } from "../config/env";
import type { OutboundCallRequest, OutboundCallResult, TelephonyProvider } from "./interface";

const E164_RE = /^\+[1-9]\d{7,14}$/;

export function isValidE164(phone: string): boolean {
  return E164_RE.test(phone);
}

export class MissingExotelCredentialsError extends Error {
  constructor() {
    super(
      "Exotel call credentials are not configured (EXOTEL_ACCOUNT_SID / EXOTEL_API_KEY / " +
        "EXOTEL_API_TOKEN / EXOTEL_CALLER_ID / PUBLIC_BASE_URL)."
    );
    this.name = "MissingExotelCredentialsError";
  }
}

/**
 * Exotel AgentStream "Connect Voice AI" provider.
 * Docs: https://docs.exotel.com/exotel-agentstream/connect-voice-ai-api
 *   POST /v1/accounts/{accountSid}/calls/connect
 *   auth: HTTP Basic (api_key / api_token)
 *   params: from, callerid, streamurl, streamtype, statuscallback, statuscallbackevents
 */
export class ExotelProvider implements TelephonyProvider {
  constructor(private readonly env: Env) {}

  async createOutboundCall(req: OutboundCallRequest): Promise<OutboundCallResult> {
    const { EXOTEL_API_BASE, EXOTEL_ACCOUNT_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_CALLER_ID, PUBLIC_BASE_URL } =
      this.env;

    if (!EXOTEL_ACCOUNT_SID || !EXOTEL_API_KEY || !EXOTEL_API_TOKEN || !EXOTEL_CALLER_ID || !PUBLIC_BASE_URL) {
      throw new MissingExotelCredentialsError();
    }
    if (!isValidE164(req.to)) {
      throw new Error(`Invalid destination phone number: ${req.to}`);
    }

    const wsBase = PUBLIC_BASE_URL.replace(/^http/, "ws");
    const streamUrl = `${wsBase}/voice/stream?sample_rate=${this.env.EXOTEL_STREAM_SAMPLE_RATE}`;
    const statusCallback = `${PUBLIC_BASE_URL}/api/exotel/status`;

    const url = `${EXOTEL_API_BASE}/v1/accounts/${encodeURIComponent(EXOTEL_ACCOUNT_SID)}/calls/connect`;

    const body = new URLSearchParams({
      from: req.to,
      callerid: EXOTEL_CALLER_ID,
      streamurl: streamUrl,
      streamtype: "bidirectional",
      statuscallback: statusCallback,
      statuscallbackevents: "answered,terminal",
    });

    const authHeader = "Basic " + Buffer.from(`${EXOTEL_API_KEY}:${EXOTEL_API_TOKEN}`).toString("base64");

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    const text = await res.text();
    if (!res.ok) {
      // Never leak auth header/token in the thrown error.
      throw new Error(`Exotel call/connect failed: HTTP ${res.status} ${res.statusText} — ${text.slice(0, 500)}`);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("Exotel call/connect returned non-JSON response");
    }

    const p = parsed as Record<string, any>;
    const callSid: string | undefined = p?.Call?.Sid ?? p?.sid ?? p?.call_sid;
    const status: string | undefined = p?.Call?.Status ?? p?.status;

    if (!callSid) {
      throw new Error(
        "Exotel call/connect response did not include a recognizable call SID — inspect provider response shape."
      );
    }

    return { providerCallId: callSid, status: status ?? "unknown" };
  }
}
