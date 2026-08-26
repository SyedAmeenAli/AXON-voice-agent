import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createHttpServer } from "../src/server";
import { envSchemaForTest } from "./helpers/env-schema";
import type { Env } from "../src/config/env";

const env = envSchemaForTest.parse({}) as unknown as Env; // VOICE_PROVIDER/TELEPHONY_PROVIDER default to mock

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createHttpServer(env);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("failed to bind");
  baseUrl = `http://localhost:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function postScenario(scenario: string) {
  const res = await fetch(`${baseUrl}/api/dev/test-call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenario }),
  });
  return { status: res.status, body: await res.json() };
}

describe("GET /health", () => {
  it("reports mock providers and no secrets", async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      service: "voice-agent-platform",
      mode: "development",
      providers: { telephony: "mock", voice: "mock" },
    });
  });
});

describe("POST /api/dev/test-call", () => {
  it("rejects an unknown scenario", async () => {
    const { status, body } = await postScenario("not-a-real-scenario");
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
  });

  for (const scenario of ["basic", "interruption", "disconnect", "malformed-audio", "slow-response", "multiple-turns"]) {
    it(`runs the '${scenario}' scenario entirely locally and ends cleanly`, async () => {
      const { status, body } = await postScenario(scenario);
      expect(status).toBe(200);
      expect(body.scenario).toBe(scenario);
      expect(body.finalState).toBe("ENDED");
      expect(body.ok).toBe(true);
    }, 10_000);
  }
});
