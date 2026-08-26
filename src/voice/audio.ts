/**
 * Audio conversion module — isolated, unit-testable, no I/O.
 *
 * Contract (per docs.exotel.com/exotel-agentstream and AWS Nova 2 Sonic docs):
 *   Exotel <-> us:  raw/slin PCM16, little-endian, mono, 16000 Hz, base64
 *   Nova input:     LPCM, 16 kHz, mono, 16-bit
 *   Nova output:    LPCM, 24 kHz, mono, 16-bit
 *
 * Exotel and Nova input already agree on 16 kHz PCM16 mono — no conversion
 * needed on the inbound path beyond base64 decode. The only real resample
 * work is Nova's 24 kHz output down to Exotel's 16 kHz.
 */

/** Decode a base64 payload into a PCM16 sample buffer (Int16Array), little-endian. */
export function decodeBase64ToPcm16(base64: string): Int16Array {
  const buf = Buffer.from(base64, "base64");
  if (buf.length % 2 !== 0) {
    throw new Error(`Invalid PCM16 buffer: odd byte length ${buf.length}`);
  }
  const samples = new Int16Array(buf.length / 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = buf.readInt16LE(i * 2);
  }
  return samples;
}

/** Encode a PCM16 sample buffer into a base64 payload, little-endian. */
export function encodePcm16ToBase64(samples: Int16Array): string {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    buf.writeInt16LE(samples[i]!, i * 2);
  }
  return buf.toString("base64");
}

/**
 * Resample PCM16 mono audio via linear interpolation.
 * Not "studio quality" but correct, cheap, and dependency-free — adequate
 * for telephony-grade 16 kHz voice. Swap for a proper polyphase resampler
 * later if quality demands it.
 */
export function resamplePcm16(input: Int16Array, fromRateHz: number, toRateHz: number): Int16Array {
  if (fromRateHz <= 0 || toRateHz <= 0) {
    throw new Error("Sample rates must be positive");
  }
  if (fromRateHz === toRateHz) {
    return input.slice();
  }
  if (input.length === 0) {
    return new Int16Array(0);
  }

  const ratio = fromRateHz / toRateHz;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const srcIndexLow = Math.floor(srcPos);
    const srcIndexHigh = Math.min(srcIndexLow + 1, input.length - 1);
    const frac = srcPos - srcIndexLow;
    const lowSample = input[srcIndexLow] ?? 0;
    const highSample = input[srcIndexHigh] ?? 0;
    const interpolated = lowSample + (highSample - lowSample) * frac;
    output[i] = Math.max(-32768, Math.min(32767, Math.round(interpolated)));
  }

  return output;
}

export function resample24kTo16k(input: Int16Array): Int16Array {
  return resamplePcm16(input, 24000, 16000);
}

/**
 * Exotel AgentStream bidirectional chunk constraints:
 *   min 3.2 KB (100ms @ 16kHz/16-bit/mono), max 100 KB, multiple of 320 bytes.
 */
export const EXOTEL_MIN_CHUNK_BYTES = 3200;
export const EXOTEL_MAX_CHUNK_BYTES = 100_000;
export const EXOTEL_CHUNK_ALIGNMENT_BYTES = 320;

/**
 * Split a raw PCM16 byte buffer into Exotel-compliant chunks: each chunk is a
 * multiple of 320 bytes, at least EXOTEL_MIN_CHUNK_BYTES except possibly the
 * final (shorter) chunk, and never exceeds EXOTEL_MAX_CHUNK_BYTES.
 */
export function chunkPcm16ForExotel(
  buf: Buffer,
  targetChunkBytes: number = EXOTEL_MIN_CHUNK_BYTES
): Buffer[] {
  if (targetChunkBytes % EXOTEL_CHUNK_ALIGNMENT_BYTES !== 0) {
    throw new Error(
      `targetChunkBytes (${targetChunkBytes}) must be a multiple of ${EXOTEL_CHUNK_ALIGNMENT_BYTES}`
    );
  }
  if (targetChunkBytes > EXOTEL_MAX_CHUNK_BYTES) {
    throw new Error(`targetChunkBytes (${targetChunkBytes}) exceeds max ${EXOTEL_MAX_CHUNK_BYTES}`);
  }

  const chunks: Buffer[] = [];
  let offset = 0;
  while (offset < buf.length) {
    const end = Math.min(offset + targetChunkBytes, buf.length);
    chunks.push(buf.subarray(offset, end));
    offset = end;
  }
  return chunks;
}
