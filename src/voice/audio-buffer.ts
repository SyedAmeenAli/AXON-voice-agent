import { chunkPcm16ForExotel, EXOTEL_MIN_CHUNK_BYTES } from "./audio";

const BYTES_PER_SAMPLE = 2; // PCM16

/**
 * Reusable outbound audio buffer with generation-based staleness protection.
 *
 * Every `push` is stamped with the generation the caller captured when it
 * started the current speaking turn. `clear()` (barge-in) bumps the
 * generation — any audio pushed under the old generation is silently
 * dropped, so audio Nova was already generating before an interruption never
 * reaches the caller. `end()` makes the buffer permanently inert (never
 * sends audio after session termination).
 */
export class OutboundAudioBuffer {
  private queue: Buffer[] = [];
  private generation = 0;
  private ended = false;

  constructor(private readonly sampleRateHz: number = 16000) {}

  currentGeneration(): number {
    return this.generation;
  }

  isEnded(): boolean {
    return this.ended;
  }

  /** Returns true if the frame was accepted, false if dropped (stale generation or buffer ended). */
  push(buf: Buffer, generation: number): boolean {
    if (this.ended) return false;
    if (generation !== this.generation) return false;
    this.queue.push(buf);
    return true;
  }

  queuedBytes(): number {
    return this.queue.reduce((sum, b) => sum + b.length, 0);
  }

  queuedDurationMs(): number {
    return (this.queuedBytes() / BYTES_PER_SAMPLE / this.sampleRateHz) * 1000;
  }

  /** Instantly drop everything queued and advance the generation (barge-in). */
  clear(): void {
    this.queue = [];
    this.generation++;
  }

  /** Drain everything queued, re-chunked to Exotel's size/alignment rules. Empties the queue. */
  drainChunked(targetChunkBytes: number = EXOTEL_MIN_CHUNK_BYTES): Buffer[] {
    if (this.queue.length === 0) return [];
    const merged = Buffer.concat(this.queue);
    this.queue = [];
    return chunkPcm16ForExotel(merged, targetChunkBytes);
  }

  /** Permanently stop accepting/emitting audio (session over). */
  end(): void {
    this.ended = true;
    this.queue = [];
  }
}
