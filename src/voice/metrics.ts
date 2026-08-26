/**
 * Per-call timing metrics, local only (no external telemetry in M2).
 * audioInDuration/audioOutDuration are first-to-last-event spans, not exact
 * speech duration — an honest proxy, not a claim of precise VAD timing.
 */
export class CallMetrics {
  readonly callId: string;
  readonly startedAt: number = Date.now();
  connectedAt: number | null = null;
  firstAudioInAt: number | null = null;
  firstAudioOutAt: number | null = null;
  lastAudioInAt: number | null = null;
  lastAudioOutAt: number | null = null;
  endedAt: number | null = null;

  constructor(callId: string) {
    this.callId = callId;
  }

  markConnected(): void {
    if (this.connectedAt === null) this.connectedAt = Date.now();
  }

  markAudioIn(): void {
    const now = Date.now();
    if (this.firstAudioInAt === null) this.firstAudioInAt = now;
    this.lastAudioInAt = now;
  }

  markAudioOut(): void {
    const now = Date.now();
    if (this.firstAudioOutAt === null) this.firstAudioOutAt = now;
    this.lastAudioOutAt = now;
  }

  markEnded(): void {
    if (this.endedAt === null) this.endedAt = Date.now();
  }

  summary() {
    const connectionLatencyMs =
      this.connectedAt !== null ? this.connectedAt - this.startedAt : null;
    const timeToFirstResponseAudioMs =
      this.firstAudioOutAt !== null && this.connectedAt !== null
        ? this.firstAudioOutAt - this.connectedAt
        : null;
    const sessionDurationMs = (this.endedAt ?? Date.now()) - this.startedAt;
    const audioInDurationMs =
      this.firstAudioInAt !== null && this.lastAudioInAt !== null
        ? this.lastAudioInAt - this.firstAudioInAt
        : null;
    const audioOutDurationMs =
      this.firstAudioOutAt !== null && this.lastAudioOutAt !== null
        ? this.lastAudioOutAt - this.firstAudioOutAt
        : null;

    return {
      callId: this.callId,
      startedAt: this.startedAt,
      connectedAt: this.connectedAt,
      firstAudioInAt: this.firstAudioInAt,
      firstAudioOutAt: this.firstAudioOutAt,
      lastAudioInAt: this.lastAudioInAt,
      lastAudioOutAt: this.lastAudioOutAt,
      endedAt: this.endedAt,
      connectionLatencyMs,
      timeToFirstResponseAudioMs,
      sessionDurationMs,
      audioInDurationMs,
      audioOutDurationMs,
    };
  }
}
