/**
 * Thin client for the EXISTING backend (../src). Only wraps endpoints that
 * are real today — GET /health, POST /api/dev/test-call, POST /api/calls.
 * No agent/contact/campaign/call-history calls exist here because those
 * endpoints don't exist on the backend yet (see docs/ARCHITECTURE.md).
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch (err) {
    throw new ApiError(`Cannot reach backend at ${API_BASE_URL} — is it running? (${(err as Error).message})`, 0);
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError(`Backend returned non-JSON response (HTTP ${res.status})`, res.status);
    }
  }

  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error ?? `HTTP ${res.status}`;
    throw new ApiError(message, res.status);
  }

  return body as T;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  mode: string;
  providers: {
    telephony: "exotel" | "mock";
    voice: "nova" | "mock";
  };
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export type TestCallScenario =
  | "basic"
  | "interruption"
  | "disconnect"
  | "malformed-audio"
  | "slow-response"
  | "multiple-turns";

export interface CallMetricsSummary {
  callId: string;
  startedAt: number;
  connectedAt: number | null;
  firstAudioInAt: number | null;
  firstAudioOutAt: number | null;
  lastAudioInAt: number | null;
  lastAudioOutAt: number | null;
  endedAt: number | null;
  connectionLatencyMs: number | null;
  timeToFirstResponseAudioMs: number | null;
  sessionDurationMs: number;
  audioInDurationMs: number | null;
  audioOutDurationMs: number | null;
}

export interface TestCallResult {
  callId: string;
  scenario: TestCallScenario;
  finalState: string;
  mediaFramesSent: number;
  interruptionCount: number;
  metrics: CallMetricsSummary;
  ok: boolean;
  notes: string[];
}

export function runDevTestCall(scenario: TestCallScenario): Promise<TestCallResult> {
  return request<TestCallResult>("/api/dev/test-call", {
    method: "POST",
    body: JSON.stringify({ scenario }),
  });
}

export interface OutboundCallResponse {
  ok: true;
  callSid: string;
  status: string;
}

/** Real outbound call via Exotel. Will throw ApiError (503) if Exotel/AWS creds aren't configured. */
export function placeOutboundCall(phone: string): Promise<OutboundCallResponse> {
  return request<OutboundCallResponse>("/api/calls", {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
}
