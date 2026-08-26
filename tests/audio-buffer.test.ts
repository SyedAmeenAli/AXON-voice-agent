import { describe, expect, it } from "vitest";
import { OutboundAudioBuffer } from "../src/voice/audio-buffer";
import { EXOTEL_CHUNK_ALIGNMENT_BYTES } from "../src/voice/audio";

describe("OutboundAudioBuffer", () => {
  it("queues frames and reports queued duration", () => {
    const buf = new OutboundAudioBuffer(16000);
    const oneSecond = Buffer.alloc(16000 * 2); // 1s of PCM16 mono @16kHz
    buf.push(oneSecond, 0);
    expect(buf.queuedDurationMs()).toBeCloseTo(1000, 0);
  });

  it("drains in Exotel-aligned chunks", () => {
    const buf = new OutboundAudioBuffer(16000);
    buf.push(Buffer.alloc(10_000, 1), 0);
    const chunks = buf.drainChunked();
    const total = chunks.reduce((s, c) => s + c.length, 0);
    expect(total).toBe(10_000);
    for (const c of chunks.slice(0, -1)) {
      expect(c.length % EXOTEL_CHUNK_ALIGNMENT_BYTES).toBe(0);
    }
  });

  it("clear() empties the queue instantly and bumps generation", () => {
    const buf = new OutboundAudioBuffer(16000);
    buf.push(Buffer.alloc(1000), 0);
    expect(buf.queuedBytes()).toBe(1000);
    const genBefore = buf.currentGeneration();
    buf.clear();
    expect(buf.queuedBytes()).toBe(0);
    expect(buf.currentGeneration()).toBe(genBefore + 1);
  });

  it("drops pushes stamped with a stale (pre-interruption) generation", () => {
    const buf = new OutboundAudioBuffer(16000);
    const gen0 = buf.currentGeneration();
    buf.clear(); // simulate an interruption that happened before this audio arrived
    const accepted = buf.push(Buffer.alloc(320), gen0);
    expect(accepted).toBe(false);
    expect(buf.queuedBytes()).toBe(0);
  });

  it("accepts a push stamped with the current generation", () => {
    const buf = new OutboundAudioBuffer(16000);
    const accepted = buf.push(Buffer.alloc(320), buf.currentGeneration());
    expect(accepted).toBe(true);
    expect(buf.queuedBytes()).toBe(320);
  });

  it("end() makes the buffer permanently inert", () => {
    const buf = new OutboundAudioBuffer(16000);
    buf.push(Buffer.alloc(320), 0);
    buf.end();
    expect(buf.isEnded()).toBe(true);
    expect(buf.queuedBytes()).toBe(0);
    expect(buf.push(Buffer.alloc(320), buf.currentGeneration())).toBe(false);
    expect(buf.drainChunked()).toEqual([]);
  });

  it("drainChunked on an empty buffer returns an empty array", () => {
    const buf = new OutboundAudioBuffer(16000);
    expect(buf.drainChunked()).toEqual([]);
  });
});
