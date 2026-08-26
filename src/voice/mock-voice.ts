import { EventEmitter } from "node:events";
import type { VoiceProvider } from "./interface";

/**
 * LOCAL MOCK — NOT NOVA.
 *
 * Deterministic, offline stand-in for NovaSonicClient. Exists purely to
 * exercise the audio/session/WebSocket pipeline (resampling, chunking,
 * barge-in, metrics, cleanup) without AWS, without cost, without a real
 * conversational model. It does not understand speech and does not
 * generate real language — it echoes a fixed synthetic tone on every
 * caller turn. Never treat its output as evidence of conversational
 * quality; it only proves the plumbing works.
 */
export interface MockVoiceProviderOptions {
  /** Simulated "thinking" delay before responding, ms. Deterministic (not random). */
  thinkingDelayMs?: number;
  /** Response tone duration, ms, at 24kHz to match Nova's real output contract. */
  responseDurationMs?: number;
  /** If true, close()/error simulate a mid-call provider failure (for error-path tests). */
  failOnTurn?: boolean;
}

const OUTPUT_SAMPLE_RATE_HZ = 24000;

export class MockVoiceProvider extends EventEmitter implements VoiceProvider {
  private readonly thinkingDelayMs: number;
  private readonly responseDurationMs: number;
  private readonly failOnTurn: boolean;
  private closed = false;
  private turnHasAudio = false;
  private pendingTimer: NodeJS.Timeout | null = null;

  constructor(opts: MockVoiceProviderOptions = {}) {
    super();
    this.thinkingDelayMs = opts.thinkingDelayMs ?? 20;
    this.responseDurationMs = opts.responseDurationMs ?? 200;
    this.failOnTurn = opts.failOnTurn ?? false;
  }

  async start(): Promise<void> {
    // No real connection to open — deterministic no-op, resolves immediately.
  }

  sendAudio(pcm16leBytes: Buffer): void {
    if (this.closed) return;
    if (pcm16leBytes.length > 0) this.turnHasAudio = true;
  }

  endAudioTurn(): void {
    if (this.closed || !this.turnHasAudio) return;
    this.turnHasAudio = false;

    if (this.failOnTurn) {
      this.pendingTimer = setTimeout(() => {
        if (this.closed) return;
        this.emit("error", new Error("MockVoiceProvider: simulated provider failure"));
      }, this.thinkingDelayMs);
      return;
    }

    this.pendingTimer = setTimeout(() => {
      if (this.closed) return;
      this.emit("audio", this.generateTone());
      // Completion arrives after simulated playback, not instantly — leaves a
      // real window (like a live model) in which a fresh caller turn counts
      // as a barge-in instead of racing turnComplete on the same tick.
      this.pendingTimer = setTimeout(() => {
        if (this.closed) return;
        this.emit("turnComplete");
      }, this.responseDurationMs);
    }, this.thinkingDelayMs);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.emit("close");
  }

  /** Deterministic 440Hz PCM16 tone, fixed seed, same output every call. */
  private generateTone(): Buffer {
    const sampleCount = Math.round((this.responseDurationMs / 1000) * OUTPUT_SAMPLE_RATE_HZ);
    const buf = Buffer.alloc(sampleCount * 2);
    const freqHz = 440;
    for (let i = 0; i < sampleCount; i++) {
      const t = i / OUTPUT_SAMPLE_RATE_HZ;
      const sample = Math.round(Math.sin(2 * Math.PI * freqHz * t) * 8000);
      buf.writeInt16LE(sample, i * 2);
    }
    return buf;
  }
}
