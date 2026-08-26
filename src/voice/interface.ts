/**
 * Provider-independent conversational voice engine contract.
 * NovaSonicClient (real, Bedrock) and MockVoiceProvider (local, deterministic)
 * both implement this so VoiceSession never depends on which one is active.
 */
export interface VoiceProviderTextEvent {
  role: string;
  content: string;
}

export interface VoiceProvider {
  /** Open the session / underlying stream. Real work happens here for network providers. */
  start(): Promise<void>;
  /** Push a 16kHz PCM16 mono little-endian audio frame from the caller. */
  sendAudio(pcm16leBytes: Buffer): void;
  /** Close the current caller audio turn without ending the whole session. */
  endAudioTurn(): void;
  /** Cleanly end the session and release resources. */
  close(): Promise<void>;

  on(event: "audio", listener: (pcmBytes: Buffer) => void): this;
  on(event: "text", listener: (evt: VoiceProviderTextEvent) => void): this;
  on(event: "turnComplete", listener: () => void): this;
  on(event: "error", listener: (err: Error) => void): this;
  on(event: "close", listener: () => void): this;
}

export type VoiceProviderKind = "nova" | "mock";
