import { describe, expect, it } from "vitest";
import {
  EXOTEL_CHUNK_ALIGNMENT_BYTES,
  EXOTEL_MAX_CHUNK_BYTES,
  EXOTEL_MIN_CHUNK_BYTES,
  chunkPcm16ForExotel,
  decodeBase64ToPcm16,
  encodePcm16ToBase64,
  resample24kTo16k,
  resamplePcm16,
} from "../src/voice/audio";
import { buildClearEvent, buildMarkEvent, buildMediaEvent, parseExotelEvent } from "../src/voice/events";
import { envSchemaForTest } from "./helpers/env-schema";

describe("PCM16 base64 round trip", () => {
  it("encodes and decodes without loss", () => {
    const original = new Int16Array([0, 1, -1, 32767, -32768, 1234, -1234]);
    const b64 = encodePcm16ToBase64(original);
    const decoded = decodeBase64ToPcm16(b64);
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it("rejects odd-length buffers", () => {
    const oddBuf = Buffer.from([1, 2, 3]).toString("base64");
    expect(() => decodeBase64ToPcm16(oddBuf)).toThrow(/odd byte length/);
  });
});

describe("resampling", () => {
  it("is a no-op when rates match", () => {
    const input = new Int16Array([1, 2, 3, 4]);
    const output = resamplePcm16(input, 16000, 16000);
    expect(Array.from(output)).toEqual(Array.from(input));
  });

  it("24k -> 16k shrinks length by ~2/3", () => {
    const input = new Int16Array(2400).fill(1000); // 100ms @ 24kHz
    const output = resample24kTo16k(input);
    // 24000 -> 16000 means ratio 1.5, so 2400 samples -> ~1600 samples
    expect(output.length).toBeGreaterThan(1550);
    expect(output.length).toBeLessThan(1650);
  });

  it("preserves a constant signal", () => {
    const input = new Int16Array(480).fill(5000);
    const output = resample24kTo16k(input);
    for (const sample of output) {
      expect(sample).toBe(5000);
    }
  });

  it("clamps interpolated values into Int16 range", () => {
    const input = new Int16Array([32767, -32768, 32767, -32768]);
    const output = resamplePcm16(input, 8000, 4000);
    for (const sample of output) {
      expect(sample).toBeGreaterThanOrEqual(-32768);
      expect(sample).toBeLessThanOrEqual(32767);
    }
  });

  it("handles empty input", () => {
    expect(resample24kTo16k(new Int16Array(0)).length).toBe(0);
  });
});

describe("Exotel chunking rules", () => {
  it("default target chunk equals the documented minimum (3.2KB)", () => {
    expect(EXOTEL_MIN_CHUNK_BYTES).toBe(3200);
  });

  it("splits audio into chunks that are multiples of 320 bytes", () => {
    const buf = Buffer.alloc(10_000, 1);
    const chunks = chunkPcm16ForExotel(buf);
    for (const chunk of chunks.slice(0, -1)) {
      expect(chunk.length % EXOTEL_CHUNK_ALIGNMENT_BYTES).toBe(0);
      expect(chunk.length).toBeGreaterThanOrEqual(EXOTEL_MIN_CHUNK_BYTES);
    }
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    expect(total).toBe(buf.length);
  });

  it("rejects a target chunk size not aligned to 320 bytes", () => {
    const buf = Buffer.alloc(1000);
    expect(() => chunkPcm16ForExotel(buf, 321)).toThrow(/multiple of 320/);
  });

  it("rejects a target chunk size above the documented max", () => {
    const buf = Buffer.alloc(1000);
    // Smallest 320-byte-aligned size above EXOTEL_MAX_CHUNK_BYTES (100000).
    const alignedAboveMax = Math.ceil(EXOTEL_MAX_CHUNK_BYTES / EXOTEL_CHUNK_ALIGNMENT_BYTES + 1) * EXOTEL_CHUNK_ALIGNMENT_BYTES;
    expect(alignedAboveMax).toBeGreaterThan(EXOTEL_MAX_CHUNK_BYTES);
    expect(() => chunkPcm16ForExotel(buf, alignedAboveMax)).toThrow(/exceeds max/);
  });

  it("handles a buffer shorter than one chunk", () => {
    const buf = Buffer.alloc(320, 7);
    const chunks = chunkPcm16ForExotel(buf);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.length).toBe(320);
  });
});

describe("Exotel event parsing", () => {
  it("parses a start event", () => {
    const raw = JSON.stringify({
      event: "start",
      stream_sid: "abc123",
      start: { call_sid: "call1", from: "+919876543210" },
    });
    const parsed = parseExotelEvent(raw);
    expect(parsed.event).toBe("start");
  });

  it("throws on malformed JSON", () => {
    expect(() => parseExotelEvent("{not json")).toThrow(/not valid JSON/);
  });

  it("throws when 'event' field is missing", () => {
    expect(() => parseExotelEvent(JSON.stringify({ foo: "bar" }))).toThrow(/missing 'event'/);
  });
});

describe("Exotel event building", () => {
  it("builds a media event with the documented shape", () => {
    const evt = buildMediaEvent("sid1", "QUJD");
    expect(evt).toEqual({ event: "media", stream_sid: "sid1", media: { payload: "QUJD" } });
  });

  it("builds a clear event", () => {
    expect(buildClearEvent("sid1")).toEqual({ event: "clear", stream_sid: "sid1" });
  });

  it("builds a mark event", () => {
    expect(buildMarkEvent("sid1", "turn-1")).toEqual({
      event: "mark",
      stream_sid: "sid1",
      mark: { name: "turn-1" },
    });
  });
});

describe("env validation smoke test", () => {
  it("accepts a minimal valid env with defaults applied", () => {
    const result = envSchemaForTest.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(3000);
      expect(result.data.AWS_REGION).toBe("ap-northeast-1");
      expect(result.data.NOVA_MODEL_ID).toBe("amazon.nova-2-sonic-v1:0");
    }
  });

  it("rejects an invalid PUBLIC_BASE_URL", () => {
    const result = envSchemaForTest.safeParse({ PUBLIC_BASE_URL: "not-a-url" });
    expect(result.success).toBe(false);
  });
});
