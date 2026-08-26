import { describe, expect, it } from "vitest";
import { VoiceSession } from "../src/voice/session";
import { FakeWebSocket } from "../src/dev/fake-ws";
import { MockVoiceProvider } from "../src/voice/mock-voice";
import { envSchemaForTest } from "./helpers/env-schema";
import type { Env } from "../src/config/env";

const env = envSchemaForTest.parse({}) as unknown as Env;

function toneFrame(streamSid: string, bytes = 3200): string {
  return JSON.stringify({
    event: "media",
    stream_sid: streamSid,
    media: { payload: Buffer.alloc(bytes, 1).toString("base64") },
  });
}

function newSession(providerOpts: ConstructorParameters<typeof MockVoiceProvider>[0] = {}) {
  const ws = new FakeWebSocket();
  const session = new VoiceSession(ws as any, env, {
    createProvider: () => new MockVoiceProvider(providerOpts),
  });
  return { ws, session };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function mediaFrames(ws: FakeWebSocket) {
  return ws.drainOutboxJson().filter((f: any) => f.event === "media");
}

describe("VoiceSession lifecycle", () => {
  it("goes IDLE -> LISTENING on start, -> ENDED on stop", async () => {
    const { ws, session } = newSession();
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(10);
    expect(session.getState()).toBe("LISTENING");
    ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: "s1" }));
    expect(session.getState()).toBe("ENDED");
  });

  it("responds to caller audio with resampled 16kHz media frames", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 5, responseDurationMs: 5 });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    await sleep(30);
    const frames = ws.outbox.map((r) => JSON.parse(r)).filter((f) => f.event === "media");
    expect(frames.length).toBeGreaterThan(0);
    // Every frame except a possible final short remainder must be 320-byte aligned
    // (mirrors the chunkPcm16ForExotel contract exercised directly in tests/audio.test.ts).
    for (const f of frames.slice(0, -1)) {
      const bytes = Buffer.from(f.media.payload, "base64").length;
      expect(bytes % 320).toBe(0);
    }
  });

  it("duplicate stop is a no-op, never throws", async () => {
    const { ws, session } = newSession();
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: "s1" }));
    expect(() => ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: "s1" }))).not.toThrow();
    expect(session.getState()).toBe("ENDED");
  });

  it("barge-in during SPEAKING clears the buffer and returns to LISTENING", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 10, responseDurationMs: 200 });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    await sleep(20); // audio has arrived, state should now be SPEAKING
    expect(session.getState()).toBe("SPEAKING");

    ws.simulateMessage(toneFrame("s1")); // barge-in
    expect(session.getInterruptionCount()).toBe(1);
    expect(session.getState()).toBe("LISTENING");

    const sentClear = ws.outbox.some((r) => JSON.parse(r).event === "clear");
    expect(sentClear).toBe(true);
  });

  it("malformed WS message does not crash the session", async () => {
    const { ws, session } = newSession();
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(10);
    expect(() => ws.simulateMessage("{not json")).not.toThrow();
    expect(() => ws.simulateMessage(JSON.stringify({ no_event_field: true }))).not.toThrow();
    expect(session.getState()).toBe("LISTENING");
  });

  it("malformed base64 / invalid PCM length in a media frame does not crash the session", async () => {
    const { ws, session } = newSession();
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    const badFrame = JSON.stringify({ event: "media", stream_sid: "s1", media: { payload: "abc" } }); // 3 base64 chars -> odd byte length
    expect(() => ws.simulateMessage(badFrame)).not.toThrow();
    expect(session.getState()).toBe("LISTENING");
  });

  it("connection closing mid-audio cleans up without throwing", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 50 });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    expect(() => ws.close()).not.toThrow();
    expect(session.getState()).toBe("ENDED");
  });

  it("voice provider failure (failOnTurn) transitions to ERROR and ends cleanly", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 5, failOnTurn: true });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    await sleep(20);
    expect(session.getState()).toBe("ENDED");
  });

  it("interruption while already interrupted (rapid double barge-in) does not throw", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 10, responseDurationMs: 300 });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    await sleep(20);
    expect(() => {
      ws.simulateMessage(toneFrame("s1"));
      ws.simulateMessage(toneFrame("s1"));
    }).not.toThrow();
  });

  it("audio arriving after session end is never sent (no leaked frames)", async () => {
    const { ws, session } = newSession({ thinkingDelayMs: 10, responseDurationMs: 10 });
    ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: "s1", start: {} }));
    await sleep(5);
    ws.simulateMessage(toneFrame("s1"));
    session.commitTurn();
    ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: "s1" })); // end before mock responds
    await sleep(30);
    const frames = mediaFrames(ws);
    expect(frames.length).toBe(0);
  });
});

describe("VoiceSession concurrency", () => {
  it("10 simultaneous sessions get unique callIds, don't leak audio, and clean up independently", async () => {
    const sessions = Array.from({ length: 10 }, () => newSession({ thinkingDelayMs: 5, responseDurationMs: 5 }));

    const callIds = sessions.map((s) => s.session.callId);
    expect(new Set(callIds).size).toBe(10);

    sessions.forEach(({ ws }, i) => {
      ws.simulateMessage(JSON.stringify({ event: "start", stream_sid: `stream-${i}`, start: {} }));
    });
    await sleep(10);

    sessions.forEach(({ ws, session }, i) => {
      ws.simulateMessage(toneFrame(`stream-${i}`));
      session.commitTurn();
    });
    await sleep(30);

    // End only the first session; the rest must be unaffected.
    sessions[0].ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: "stream-0" }));
    expect(sessions[0].session.getState()).toBe("ENDED");
    for (let i = 1; i < sessions.length; i++) {
      expect(sessions[i].session.getState()).not.toBe("ENDED");
    }

    // Every session's outbound frames reference only its own stream_sid — no cross-talk.
    for (let i = 1; i < sessions.length; i++) {
      const frames = mediaFrames(sessions[i].ws);
      for (const f of frames as any[]) {
        expect(f.stream_sid).toBe(`stream-${i}`);
      }
    }

    // Clean up the rest.
    sessions.forEach(({ ws }, i) => ws.simulateMessage(JSON.stringify({ event: "stop", stream_sid: `stream-${i}` })));
    for (const { session } of sessions) {
      expect(session.getState()).toBe("ENDED");
    }
  });
});
