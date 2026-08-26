import { describe, expect, it } from "vitest";
import { CallMetrics } from "../src/voice/metrics";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

describe("CallMetrics", () => {
  it("tracks all documented timestamps", async () => {
    const m = new CallMetrics("call-1");
    m.markConnected();
    m.markAudioIn();
    await sleep(5);
    m.markAudioOut();
    await sleep(5);
    m.markAudioIn();
    m.markAudioOut();
    m.markEnded();

    const s = m.summary();
    expect(s.callId).toBe("call-1");
    expect(s.startedAt).toBeTypeOf("number");
    expect(s.connectedAt).not.toBeNull();
    expect(s.firstAudioInAt).not.toBeNull();
    expect(s.firstAudioOutAt).not.toBeNull();
    expect(s.lastAudioInAt).not.toBeNull();
    expect(s.lastAudioOutAt).not.toBeNull();
    expect(s.endedAt).not.toBeNull();
  });

  it("computes connection latency and time-to-first-response", async () => {
    const m = new CallMetrics("call-2");
    await sleep(10);
    m.markConnected();
    await sleep(10);
    m.markAudioOut();
    const s = m.summary();
    expect(s.connectionLatencyMs).toBeGreaterThanOrEqual(9);
    expect(s.timeToFirstResponseAudioMs).toBeGreaterThanOrEqual(9);
  });

  it("marks are idempotent for 'first' timestamps but update 'last'", async () => {
    const m = new CallMetrics("call-3");
    m.markAudioIn();
    const first = m.summary().firstAudioInAt;
    await sleep(5);
    m.markAudioIn();
    const s = m.summary();
    expect(s.firstAudioInAt).toBe(first);
    expect(s.lastAudioInAt).toBeGreaterThanOrEqual(first!);
  });

  it("leaves unreached metrics null", () => {
    const m = new CallMetrics("call-4");
    const s = m.summary();
    expect(s.connectedAt).toBeNull();
    expect(s.firstAudioInAt).toBeNull();
    expect(s.audioInDurationMs).toBeNull();
  });
});
