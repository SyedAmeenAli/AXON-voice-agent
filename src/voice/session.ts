import { randomUUID } from "node:crypto";
import type { Env } from "../config/env";
import { decodeBase64ToPcm16, encodePcm16ToBase64, resample24kTo16k } from "./audio";
import { buildClearEvent, buildMediaEvent, parseExotelEvent } from "./events";
import { createVoiceProvider } from "./provider-factory";
import type { VoiceProvider } from "./interface";
import { CallStateMachine, SessionState } from "./call-state";
import { OutboundAudioBuffer } from "./audio-buffer";
import { CallMetrics } from "./metrics";
import { logEvent } from "./logger";
import type { ExotelInboundEvent } from "../types/voice";

/**
 * Minimal structural contract for the WebSocket connection VoiceSession
 * drives — satisfied by a real `ws` WebSocket AND by the in-process
 * FakeWebSocket used in tests/dev tooling (src/dev/fake-ws.ts).
 */
export interface WebSocketLike extends NodeJS.EventEmitter {
  send(data: string): void;
  close(): void;
  readonly readyState: number;
  readonly OPEN: number;
  readonly CONNECTING: number;
}

export interface VoiceSessionDeps {
  createProvider?: (env: Env) => VoiceProvider;
}

/**
 * One VoiceSession per Exotel WebSocket connection. Bridges Exotel
 * AgentStream audio to/from a VoiceProvider (real Nova 2 Sonic or the local
 * mock — chosen by provider-factory from env, or injected directly for
 * tests). Guarantees deterministic cleanup: if either side closes, the
 * other is torn down too.
 *
 * Barge-in (M2, honest scope): when caller audio arrives while SPEAKING, we
 * transition to INTERRUPTED, instantly clear whatever's queued locally, bump
 * the audio-buffer generation (so any audio the provider was still
 * producing for the old turn is dropped on arrival), and send Exotel a
 * `clear` event. What this does NOT do: real speech-activity detection —
 * every inbound media frame while SPEAKING is treated as an interruption.
 * Good enough for pipeline testing; a real VAD gate is future work.
 */
export class VoiceSession {
  readonly callId = randomUUID();
  readonly metrics = new CallMetrics(this.callId);
  private readonly state = new CallStateMachine();
  private readonly buffer = new OutboundAudioBuffer(16000);

  private streamSid: string | null = null;
  private provider: VoiceProvider | null = null;
  private turnGeneration = 0;
  private ended = false;
  private interruptionCount = 0;

  constructor(
    private readonly ws: WebSocketLike,
    private readonly env: Env,
    deps: VoiceSessionDeps = {}
  ) {
    const createProvider = deps.createProvider ?? createVoiceProvider;
    this.createProvider = () => createProvider(this.env);

    this.ws.on("message", (data: unknown) => this.onWsMessage(data));
    this.ws.on("close", () => this.onWsClose());
    this.ws.on("error", (err: Error) => this.onWsError(err));

    logEvent("voice.session.created", { callId: this.callId, provider: env.VOICE_PROVIDER });
  }

  private readonly createProvider: () => VoiceProvider;

  getState(): SessionState {
    return this.state.getState();
  }

  getMetrics() {
    return this.metrics.summary();
  }

  getInterruptionCount(): number {
    return this.interruptionCount;
  }

  /**
   * Dev/test-only convenience: explicitly end the caller's current audio
   * turn (real Exotel/Nova don't need this — Nova detects end-of-speech
   * itself). Used by the local simulator and /api/dev/test-call so mock
   * scenarios are deterministic instead of timing-dependent.
   */
  commitTurn(): void {
    this.provider?.endAudioTurn();
  }

  private onWsMessage(data: unknown): void {
    let event: ExotelInboundEvent;
    try {
      event = parseExotelEvent(String(data));
    } catch (err) {
      logEvent("voice.session.malformed_frame", { callId: this.callId, error: (err as Error).message });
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
      case "mark":
        if (event.mark?.name === "caller-turn-end") this.commitTurn();
        break;
      case "stop":
        this.onStop();
        break;
      case "dtmf":
        break;
    }
  }

  private onStart(streamSid: string): void {
    if (this.state.getState() !== SessionState.IDLE) return; // duplicate start, ignore
    this.streamSid = streamSid;

    const t1 = this.state.transition(SessionState.CONNECTING);
    if (!t1.ok) this.failTransition(t1.from, t1.to);

    let provider: VoiceProvider;
    try {
      provider = this.createProvider();
    } catch (err) {
      logEvent("voice.session.provider_construct_failed", { callId: this.callId, error: (err as Error).message });
      this.state.transition(SessionState.ERROR);
      this.closeAll("provider-construct-failed");
      return;
    }
    this.provider = provider;

    provider.on("audio", (pcm) => this.onProviderAudio(pcm));
    provider.on("turnComplete", () => this.onProviderTurnComplete());
    provider.on("error", (err) => this.onProviderError(err));
    provider.on("close", () => {
      if (!this.ended) this.closeAll("provider-closed");
    });

    provider
      .start()
      .then(() => {
        this.metrics.markConnected();
        const t2 = this.state.transition(SessionState.LISTENING);
        if (!t2.ok) this.failTransition(t2.from, t2.to);
        logEvent("voice.session.started", { callId: this.callId, provider: this.env.VOICE_PROVIDER });
      })
      .catch((err) => {
        logEvent("voice.session.provider_start_failed", { callId: this.callId, error: (err as Error).message });
        this.state.transition(SessionState.ERROR);
        this.closeAll("provider-start-failed");
      });
  }

  private onMedia(payloadBase64: string): void {
    if (!this.provider) return;

    let samples;
    try {
      samples = decodeBase64ToPcm16(payloadBase64);
    } catch (err) {
      logEvent("voice.session.invalid_media", { callId: this.callId, error: (err as Error).message });
      return;
    }

    this.metrics.markAudioIn();

    if (this.state.getState() === SessionState.SPEAKING) {
      this.handleBargeIn();
    }

    const buf = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
    this.provider.sendAudio(buf);
  }

  private handleBargeIn(): void {
    this.interruptionCount++;
    const t1 = this.state.transition(SessionState.INTERRUPTED);
    if (!t1.ok) return this.failTransition(t1.from, t1.to);

    this.buffer.clear(); // bumps generation — stale in-flight audio gets dropped on arrival
    this.turnGeneration = this.buffer.currentGeneration();

    if (this.streamSid && this.ws.readyState === this.ws.OPEN) {
      this.ws.send(JSON.stringify(buildClearEvent(this.streamSid)));
    }
    logEvent("voice.session.interrupted", { callId: this.callId });

    const t2 = this.state.transition(SessionState.LISTENING);
    if (!t2.ok) this.failTransition(t2.from, t2.to);
  }

  private onProviderAudio(pcm: Buffer): void {
    if (this.ended || !this.streamSid) return;

    const current = this.state.getState();
    if (current === SessionState.LISTENING || current === SessionState.THINKING) {
      const t = this.state.transition(SessionState.SPEAKING);
      if (!t.ok) return this.failTransition(t.from, t.to);
      this.turnGeneration = this.buffer.currentGeneration();
    } else if (current !== SessionState.SPEAKING) {
      // INTERRUPTED/ENDING/ERROR/ENDED — drop, this audio belongs to a dead turn.
      return;
    }

    this.metrics.markAudioOut();

    let samplesIn: Int16Array;
    try {
      samplesIn = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 2);
    } catch {
      return;
    }
    const samples16k = resample24kTo16k(samplesIn);
    const outBuf = Buffer.from(samples16k.buffer, samples16k.byteOffset, samples16k.byteLength);

    const accepted = this.buffer.push(outBuf, this.turnGeneration);
    if (!accepted) return; // stale turn, already interrupted

    if (this.ws.readyState !== this.ws.OPEN) return;
    for (const chunk of this.buffer.drainChunked()) {
      const payload = encodePcm16ToBase64(new Int16Array(chunk.buffer, chunk.byteOffset, chunk.byteLength / 2));
      this.ws.send(JSON.stringify(buildMediaEvent(this.streamSid, payload)));
    }
  }

  private onProviderTurnComplete(): void {
    if (this.state.getState() === SessionState.SPEAKING) {
      const t = this.state.transition(SessionState.LISTENING);
      if (!t.ok) this.failTransition(t.from, t.to);
    }
  }

  private onProviderError(err: Error): void {
    logEvent("voice.session.provider_error", { callId: this.callId, error: err.message });
    this.state.transition(SessionState.ERROR);
    this.closeAll("provider-error");
  }

  private onStop(): void {
    this.closeAll("exotel-stop");
  }

  private onWsClose(): void {
    this.closeAll("ws-closed");
  }

  private onWsError(err: Error): void {
    logEvent("voice.session.ws_error", { callId: this.callId, error: err.message });
    this.closeAll("ws-error");
  }

  private failTransition(from: SessionState, to: SessionState): void {
    logEvent("voice.session.invalid_transition", { callId: this.callId, from, to });
  }

  private closeAll(reason: string): void {
    if (this.ended) return; // duplicate stop / already closing — no-op, never throws
    this.ended = true;

    if (this.state.getState() !== SessionState.ENDED) {
      this.state.transition(SessionState.ENDING);
      this.state.transition(SessionState.ENDED);
    }

    this.buffer.end();
    this.metrics.markEnded();

    this.provider
      ?.close()
      .catch((err) => logEvent("voice.session.provider_close_error", { callId: this.callId, error: (err as Error).message }));

    if (this.ws.readyState === this.ws.OPEN || this.ws.readyState === this.ws.CONNECTING) {
      this.ws.close();
    }

    logEvent("voice.session.ended", { callId: this.callId, reason, metrics: this.metrics.summary() });
  }
}
