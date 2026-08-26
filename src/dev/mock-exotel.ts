import WebSocket from "ws";
import { randomUUID } from "node:crypto";
import { chunkPcm16ForExotel } from "../voice/audio";

/**
 * Local Exotel AgentStream simulator — a real WebSocket *client* that speaks
 * the same event shapes the real Exotel adapter expects, connecting only to
 * our own localhost server. Never touches the real Exotel service.
 */
export interface MockExotelClientOptions {
  url: string; // e.g. ws://localhost:3999/voice/stream
  streamSid?: string;
}

export interface ReceivedFrame {
  event: string;
  raw: any;
}

export class MockExotelClient {
  readonly streamSid: string;
  private ws: WebSocket | null = null;
  readonly received: ReceivedFrame[] = [];

  constructor(private readonly opts: MockExotelClientOptions) {
    this.streamSid = opts.streamSid ?? `mock-stream-${randomUUID()}`;
  }

  async connect(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.opts.url);
      this.ws = ws;
      ws.once("open", () => resolve());
      ws.once("error", (err) => reject(err));
      ws.on("message", (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          this.received.push({ event: parsed.event, raw: parsed });
        } catch {
          this.received.push({ event: "unparseable", raw: data.toString() });
        }
      });
    });
  }

  sendConnected(): void {
    this.send({ event: "connected" });
  }

  sendStart(fromPhone = "+919999999999"): void {
    this.send({
      event: "start",
      stream_sid: this.streamSid,
      start: {
        call_sid: `mock-call-${randomUUID()}`,
        account_sid: "mock-account",
        from: fromPhone,
        to: "+910000000000",
        media_format: { encoding: "audio/x-l16", sample_rate: "16000" },
      },
    });
  }

  /** Send a deterministic PCM16 tone as one or more Exotel-chunk-sized media events. */
  sendToneFrames(durationMs = 200, freqHz = 300): void {
    const sampleRate = 16000;
    const sampleCount = Math.round((durationMs / 1000) * sampleRate);
    const buf = Buffer.alloc(sampleCount * 2);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleRate;
      buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freqHz * t) * 6000), i * 2);
    }
    for (const chunk of chunkPcm16ForExotel(buf)) {
      this.send({
        event: "media",
        stream_sid: this.streamSid,
        media: { payload: chunk.toString("base64") },
      });
    }
  }

  /** Malformed audio, for error-path testing: odd byte length / garbage base64. */
  sendMalformedAudio(): void {
    this.send({
      event: "media",
      stream_sid: this.streamSid,
      media: { payload: "not-valid-base64-pcm!!" },
    });
  }

  /** Dev-only convention (see docs/LOCAL_TESTING.md): signals "caller finished this turn". */
  sendTurnEnd(): void {
    this.send({ event: "mark", stream_sid: this.streamSid, mark: { name: "caller-turn-end" } });
  }

  sendStop(): void {
    this.send({ event: "stop", stream_sid: this.streamSid, stop: { reason: "mock-test-complete" } });
  }

  sendRawInvalidFrame(): void {
    this.ws?.send("{not valid json");
  }

  waitForFrame(eventName: string, timeoutMs = 2000): Promise<ReceivedFrame> {
    const existing = this.received.find((f) => f.event === eventName);
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve, reject) => {
      const start = Date.now();
      const interval = setInterval(() => {
        const found = this.received.find((f) => f.event === eventName);
        if (found) {
          clearInterval(interval);
          resolve(found);
        } else if (Date.now() - start > timeoutMs) {
          clearInterval(interval);
          reject(new Error(`Timed out waiting for '${eventName}' frame`));
        }
      }, 10);
    });
  }

  close(): void {
    this.ws?.close();
  }

  private send(obj: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("MockExotelClient: not connected");
    }
    this.ws.send(JSON.stringify(obj));
  }
}
