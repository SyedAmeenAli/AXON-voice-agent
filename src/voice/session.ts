import type WebSocket from "ws";
import type { Env } from "../config/env";
import { chunkPcm16ForExotel, decodeBase64ToPcm16, encodePcm16ToBase64, resample24kTo16k } from "./audio";
import { buildClearEvent, buildMediaEvent, parseExotelEvent } from "./events";
import { NovaSonicClient } from "./nova-sonic";
import type { ExotelInboundEvent } from "../types/voice";

/**
 * One VoiceSession per Exotel WebSocket connection. Bridges Exotel AgentStream
 * audio to/from a NovaSonicClient. Guarantees deterministic cleanup: if either
 * side closes, the other is torn down too — no leaked Bedrock streams.
 */
export class VoiceSession {
  private streamSid: string | null = null;
  private nova: NovaSonicClient | null = null;
  private closed = false;

  constructor(
    private readonly ws: WebSocket,
    private readonly env: Env
  ) {
    this.ws.on("message", (data) => this.onWsMessage(data));
    this.ws.on("close", () => this.onWsClose());
    this.ws.on("error", (err) => this.onWsError(err));
  }

  private onWsMessage(data: WebSocket.RawData): void {
    let event: ExotelInboundEvent;
    try {
      event = parseExotelEvent(data.toString());
    } catch (err) {
      console.error("[VoiceSession] malformed Exotel frame:", (err as Error).message);
      return;
    }

    switch (event.event) {
      case "connected":
        break;
      case "start":
        this.onStart(event.stream_sid);
        break;
      case "media":
        this.onMedia(event.media.payload);
        break;
      case "stop":
        this.onStop();
        break;
      case "dtmf":
      case "mark":
        // No M1 behavior defined for these yet.
        break;
    }
  }

  private onStart(streamSid: string): void {
    this.streamSid = streamSid;
    this.nova = new NovaSonicClient({ env: this.env });

    this.nova.on("audio", (pcm24k: Buffer) => this.onNovaAudio(pcm24k));
    this.nova.on("error", (err: Error) => {
      console.error("[VoiceSession] Nova error:", err.message);
    });
    this.nova.on("close", () => {
      // If Nova ends the stream unexpectedly while the call is still up, close our side too.
      if (!this.closed) this.closeAll("nova-closed");
    });

    this.nova.start().catch((err) => {
      console.error("[VoiceSession] Nova start failed:", (err as Error).message);
      this.closeAll("nova-start-failed");
    });
  }

  private onMedia(payloadBase64: string): void {
    if (!this.nova) return;
    let samples;
    try {
      samples = decodeBase64ToPcm16(payloadBase64);
    } catch (err) {
      console.error("[VoiceSession] invalid media payload:", (err as Error).message);
      return;
    }
    const buf = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
    this.nova.sendAudio(buf);
  }

  private onNovaAudio(pcm24k: Buffer): void {
    if (!this.streamSid || this.ws.readyState !== this.ws.OPEN) return;

    const samples24k = new Int16Array(pcm24k.buffer, pcm24k.byteOffset, pcm24k.byteLength / 2);
    const samples16k = resample24kTo16k(samples24k);
    const outBuf = Buffer.from(samples16k.buffer, samples16k.byteOffset, samples16k.byteLength);

    for (const chunk of chunkPcm16ForExotel(outBuf)) {
      const payload = encodePcm16ToBase64(
        new Int16Array(chunk.buffer, chunk.byteOffset, chunk.byteLength / 2)
      );
      this.ws.send(JSON.stringify(buildMediaEvent(this.streamSid, payload)));
    }
  }

  /**
   * Interruption / barge-in foundation (M1 scope, per spec — not full M2 barge-in):
   * clears whatever Exotel has queued for playback. Full "caller started
   * speaking mid-response" detection (VAD-driven) is NOT implemented yet —
   * Nova Sonic's own turn-taking drives audioOutput today. This method exists
   * so the wiring is in place for M2.
   */
  clearOutboundAudio(): void {
    if (!this.streamSid || this.ws.readyState !== this.ws.OPEN) return;
    this.ws.send(JSON.stringify(buildClearEvent(this.streamSid)));
  }

  private onStop(): void {
    this.closeAll("exotel-stop");
  }

  private onWsClose(): void {
    this.closeAll("ws-closed");
  }

  private onWsError(err: Error): void {
    console.error("[VoiceSession] WebSocket error:", err.message);
    this.closeAll("ws-error");
  }

  private closeAll(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    this.nova?.close().catch((err) => console.error("[VoiceSession] Nova close error:", (err as Error).message));
    if (this.ws.readyState === this.ws.OPEN || this.ws.readyState === this.ws.CONNECTING) {
      this.ws.close();
    }
    console.log(`[VoiceSession] closed (${reason})`);
  }
}
