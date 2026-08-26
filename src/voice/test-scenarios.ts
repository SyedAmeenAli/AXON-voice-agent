import type { Env } from "../config/env";
import { FakeWebSocket } from "../dev/fake-ws";
import { VoiceSession } from "./session";
import { MockVoiceProvider } from "./mock-voice";
import { chunkPcm16ForExotel } from "./audio";

export type TestCallScenario =
  | "basic"
  | "interruption"
  | "disconnect"
  | "malformed-audio"
  | "slow-response"
  | "multiple-turns";

export interface TestCallResult {
  callId: string;
  scenario: TestCallScenario;
  finalState: string;
  mediaFramesSent: number;
  interruptionCount: number;
  metrics: ReturnType<VoiceSession["getMetrics"]>;
  ok: boolean;
  notes: string[];
}

function toneMediaFrame(streamSid: string, durationMs = 200, freqHz = 300): string[] {
  const sampleRate = 16000;
  const sampleCount = Math.round((durationMs / 1000) * sampleRate);
  const buf = Buffer.alloc(sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleRate;
    buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freqHz * t) * 6000), i * 2);
  }
  return chunkPcm16ForExotel(buf).map((chunk) =>
    JSON.stringify({ event: "media", stream_sid: streamSid, media: { payload: chunk.toString("base64") } })
  );
}

async function waitUntil(predicate: () => boolean, timeoutMs = 2000, intervalMs = 5): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return predicate();
}

const STREAM_SID = "dev-test-stream";

function makeSession(env: Env, providerOpts: ConstructorParameters<typeof MockVoiceProvider>[0] = {}) {
  const ws = new FakeWebSocket();
  const session = new VoiceSession(ws as any, env, {
    createProvider: () => new MockVoiceProvider(providerOpts),
  });
  return { ws, session };
}

function countMediaFrames(ws: FakeWebSocket): number {
  return ws.outbox.filter((raw) => {
    try {
      return JSON.parse(raw).event === "media";
    } catch {
      return false;
    }
  }).length;
}

export async function runTestCallScenario(env: Env, scenario: TestCallScenario): Promise<TestCallResult> {
  const notes: string[] = [];

  switch (scenario) {
    case "basic": {
      const { ws, session } = makeSession(env);
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      for (const frame of toneMediaFrame(STREAM_SID)) ws.simulateMessage(frame);
      session.commitTurn();
      await waitUntil(() => countMediaFrames(ws) > 0, 1000);
      ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: STREAM_SID }));
      notes.push(`received ${countMediaFrames(ws)} outbound media frame(s)`);
      return finish(session, ws, scenario, notes, false, true);
    }

    case "interruption": {
      const { ws, session } = makeSession(env, { thinkingDelayMs: 30, responseDurationMs: 150 });
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      for (const frame of toneMediaFrame(STREAM_SID)) ws.simulateMessage(frame);
      session.commitTurn();
      const gotAudio = await waitUntil(() => session.getState() === "SPEAKING", 1000);
      notes.push(`reached SPEAKING before interrupting: ${gotAudio}`);
      for (const frame of toneMediaFrame(STREAM_SID, 100)) ws.simulateMessage(frame); // barge-in
      notes.push(`interruptions detected: ${session.getInterruptionCount()}`);
      session.commitTurn();
      await waitUntil(() => countMediaFrames(ws) > 0, 1000);
      ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: STREAM_SID }));
      return finish(session, ws, scenario, notes, session.getInterruptionCount() > 0);
    }

    case "disconnect": {
      const { ws, session } = makeSession(env);
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      for (const frame of toneMediaFrame(STREAM_SID)) ws.simulateMessage(frame);
      session.commitTurn();
      // Abrupt disconnect before any response arrives.
      ws.close();
      notes.push("simulated abrupt WebSocket close mid-turn");
      return finish(session, ws, scenario, notes);
    }

    case "malformed-audio": {
      const { ws, session } = makeSession(env);
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      ws.simulateMessage(JSON.stringify({ event: "media", stream_sid: STREAM_SID, media: { payload: "***not-base64***" } }));
      ws.simulateMessage("{not even json");
      notes.push("sent malformed media payload and malformed frame — expecting no crash");
      ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: STREAM_SID }));
      return finish(session, ws, scenario, notes);
    }

    case "slow-response": {
      const { ws, session } = makeSession(env, { thinkingDelayMs: 400, responseDurationMs: 100 });
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      for (const frame of toneMediaFrame(STREAM_SID)) ws.simulateMessage(frame);
      session.commitTurn();
      const before = Date.now();
      await waitUntil(() => countMediaFrames(ws) > 0, 2000);
      notes.push(`waited ${Date.now() - before}ms for slow mock response`);
      ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: STREAM_SID }));
      return finish(session, ws, scenario, notes, false, true);
    }

    case "multiple-turns": {
      const { ws, session } = makeSession(env, { thinkingDelayMs: 15, responseDurationMs: 30 });
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: STREAM_SID, start: {} }));
      for (let turn = 0; turn < 3; turn++) {
        for (const frame of toneMediaFrame(STREAM_SID, 80)) ws.simulateMessage(frame);
        session.commitTurn();
        await waitUntil(() => session.getState() === "SPEAKING", 1000);
        await waitUntil(() => session.getState() === "LISTENING", 1000);
      }
      notes.push(`completed 3 turns, ${countMediaFrames(ws)} total outbound media frame(s)`);
      ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: STREAM_SID }));
      return finish(session, ws, scenario, notes, false, true);
    }
  }
}

function finish(
  session: VoiceSession,
  ws: FakeWebSocket,
  scenario: TestCallScenario,
  notes: string[],
  requireInterruption = false,
  requireMediaFrames = false
): TestCallResult {
  const finalState = session.getState();
  const ok =
    finalState === "ENDED" &&
    (!requireInterruption || session.getInterruptionCount() > 0) &&
    (!requireMediaFrames || countMediaFrames(ws) > 0);
  return {
    callId: session.callId,
    scenario,
    finalState,
    mediaFramesSent: countMediaFrames(ws),
    interruptionCount: session.getInterruptionCount(),
    metrics: session.getMetrics(),
    ok,
    notes,
  };
}
