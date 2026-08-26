import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import {
  BedrockRuntimeClient,
  InvokeModelWithBidirectionalStreamCommand,
} from "@aws-sdk/client-bedrock-runtime";
import type { Env } from "../config/env";
import type { VoiceProvider } from "./interface";

/**
 * Real-time client for Amazon Nova 2 Sonic via Bedrock's bidirectional
 * streaming API (InvokeModelWithBidirectionalStreamCommand).
 *
 * Event-envelope shape ({"event": {<name>: {...}}}) and field names follow
 * the official AWS Nova docs:
 *   https://docs.aws.amazon.com/nova/latest/nova2-userguide/sonic-getting-started.html
 *   https://docs.aws.amazon.com/nova/latest/nova2-userguide/sonic-input-events.html
 *   https://docs.aws.amazon.com/nova/latest/nova2-userguide/sonic-output-events.html
 *
 * NOTE: AWS has not published a generated JSON-Schema/OpenAPI spec for these
 * events (they're HTTP/2 event-stream JSON, validated server-side). Field
 * names below are transcribed from the docs pages; if Bedrock rejects an
 * event, the ValidationException message (surfaced via the 'error' event)
 * will name the offending field — treat that as more authoritative than
 * this comment and fix here.
 *
 * No fake/placeholder responses: every audio/text chunk emitted here comes
 * from a real Bedrock response stream.
 */

export interface NovaSonicOptions {
  env: Env;
  systemPrompt?: string;
  /** Nova output audio format — fixed at 24kHz LPCM per model contract. */
  outputSampleRateHz?: number;
  voiceId?: string;
}

type OutboundChunk = Uint8Array;

const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful, natural-sounding voice assistant. Speak conversationally and concisely. " +
  "Do not give long monologues. Listen carefully and respond naturally.";

export class NovaSonicClient extends EventEmitter implements VoiceProvider {
  private readonly client: BedrockRuntimeClient;
  private readonly env: Env;
  private readonly systemPrompt: string;
  private readonly outputSampleRateHz: number;
  private readonly voiceId: string;

  private readonly promptName = randomUUID();
  private readonly systemContentName = randomUUID();
  private readonly audioContentName = randomUUID();

  private readonly outboundQueue: OutboundChunk[] = [];
  private outboundResolve: (() => void) | null = null;
  private closed = false;
  private audioContentStarted = false;

  constructor(opts: NovaSonicOptions) {
    super();
    this.env = opts.env;
    this.systemPrompt = opts.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
    this.outputSampleRateHz = opts.outputSampleRateHz ?? 24000;
    this.voiceId = opts.voiceId ?? "matthew";
    this.client = new BedrockRuntimeClient({ region: this.env.AWS_REGION });
  }

  /** Opens the bidirectional stream and starts consuming Nova's output events. */
  async start(): Promise<void> {
    const input = {
      modelId: this.env.NOVA_MODEL_ID,
      body: this.outboundGenerator(),
    };

    this.enqueueEvent({
      sessionStart: {
        inferenceConfiguration: {
          maxTokens: 1024,
          topP: 0.9,
          temperature: 0.7,
        },
        turnDetectionConfiguration: { endpointingSensitivity: "MEDIUM" },
      },
    });

    this.enqueueEvent({
      promptStart: {
        promptName: this.promptName,
        textOutputConfiguration: { mediaType: "text/plain" },
        audioOutputConfiguration: {
          mediaType: "audio/lpcm",
          sampleRateHertz: this.outputSampleRateHz,
          sampleSizeBits: 16,
          channelCount: 1,
          voiceId: this.voiceId,
          encoding: "base64",
          audioType: "SPEECH",
        },
      },
    });

    this.enqueueEvent({
      contentStart: {
        promptName: this.promptName,
        contentName: this.systemContentName,
        type: "TEXT",
        interactive: false,
        role: "SYSTEM",
        textInputConfiguration: { mediaType: "text/plain" },
      },
    });
    this.enqueueEvent({
      textInput: {
        promptName: this.promptName,
        contentName: this.systemContentName,
        content: this.systemPrompt,
      },
    });
    this.enqueueEvent({
      contentEnd: { promptName: this.promptName, contentName: this.systemContentName },
    });

    try {
      const command = new InvokeModelWithBidirectionalStreamCommand(input as any);
      const response = await this.client.send(command);
      this.consumeResponse(response).catch((err) => this.emit("error", err));
    } catch (err) {
      this.emit("error", err);
      throw err;
    }
  }

  /** Push a 16kHz PCM16 audio frame (raw bytes, little-endian) from the caller into Nova. */
  sendAudio(pcm16leBytes: Buffer): void {
    if (this.closed) return;

    if (!this.audioContentStarted) {
      this.audioContentStarted = true;
      this.enqueueEvent({
        contentStart: {
          promptName: this.promptName,
          contentName: this.audioContentName,
          type: "AUDIO",
          interactive: true,
          role: "USER",
          audioInputConfiguration: {
            mediaType: "audio/lpcm",
            sampleRateHertz: 16000,
            sampleSizeBits: 16,
            channelCount: 1,
            audioType: "SPEECH",
            encoding: "base64",
          },
        },
      });
    }

    this.enqueueEvent({
      audioInput: {
        promptName: this.promptName,
        contentName: this.audioContentName,
        content: pcm16leBytes.toString("base64"),
      },
    });
  }

  /** Close the current audio turn without closing the whole session (caller paused). */
  endAudioTurn(): void {
    if (!this.audioContentStarted || this.closed) return;
    this.audioContentStarted = false;
    this.enqueueEvent({
      contentEnd: { promptName: this.promptName, contentName: this.audioContentName },
    });
  }

  /** Cleanly end the Nova session and stop the outbound generator. */
  async close(): Promise<void> {
    if (this.closed) return;
    if (this.audioContentStarted) {
      this.endAudioTurn();
    }
    this.enqueueEvent({ promptEnd: { promptName: this.promptName } });
    this.enqueueEvent({ sessionEnd: {} });
    this.closed = true;
    this.wakeOutbound();
  }

  private enqueueEvent(event: Record<string, unknown>): void {
    const json = JSON.stringify({ event });
    this.outboundQueue.push(new TextEncoder().encode(json));
    this.wakeOutbound();
  }

  private wakeOutbound(): void {
    if (this.outboundResolve) {
      const r = this.outboundResolve;
      this.outboundResolve = null;
      r();
    }
  }

  /** Async generator feeding InvokeModelWithBidirectionalStreamCommand's input body. */
  private async *outboundGenerator(): AsyncGenerator<{ chunk: { bytes: Uint8Array } }> {
    while (true) {
      if (this.outboundQueue.length === 0) {
        if (this.closed) return;
        await new Promise<void>((resolve) => {
          this.outboundResolve = resolve;
        });
        continue;
      }
      const bytes = this.outboundQueue.shift()!;
      yield { chunk: { bytes } };
      if (this.closed && this.outboundQueue.length === 0) return;
    }
  }

  private async consumeResponse(response: { body?: AsyncIterable<any> }): Promise<void> {
    if (!response.body) {
      this.emit("error", new Error("Bedrock bidirectional response had no body stream"));
      return;
    }
    const decoder = new TextDecoder();
    try {
      for await (const part of response.body) {
        if (part.chunk?.bytes) {
          const text = decoder.decode(part.chunk.bytes);
          this.handleOutputEvent(text);
        } else if (part.internalServerException) {
          this.emit("error", new Error(`Nova internalServerException: ${part.internalServerException.message}`));
        } else if (part.modelStreamErrorException) {
          this.emit("error", new Error(`Nova modelStreamErrorException: ${part.modelStreamErrorException.message}`));
        } else if (part.validationException) {
          this.emit("error", new Error(`Nova validationException: ${part.validationException.message}`));
        } else if (part.throttlingException) {
          this.emit("error", new Error(`Nova throttlingException: ${part.throttlingException.message}`));
        } else if (part.modelTimeoutException) {
          this.emit("error", new Error(`Nova modelTimeoutException: ${part.modelTimeoutException.message}`));
        } else if (part.serviceUnavailableException) {
          this.emit("error", new Error(`Nova serviceUnavailableException: ${part.serviceUnavailableException.message}`));
        }
      }
    } finally {
      this.emit("close");
    }
  }

  private handleOutputEvent(rawJson: string): void {
    let parsed: any;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      this.emit("error", new Error(`Nova sent non-JSON output event: ${rawJson.slice(0, 200)}`));
      return;
    }
    const event = parsed?.event;
    if (!event) return;

    if (event.audioOutput?.content) {
      const buf = Buffer.from(event.audioOutput.content, "base64");
      this.emit("audio", buf);
    } else if (event.textOutput?.content) {
      this.emit("text", { role: event.textOutput.role, content: event.textOutput.content });
    } else if (event.completionEnd) {
      this.emit("turnComplete");
    }
    // completionStart / contentStart / contentEnd carry no payload we act on yet — ignored by design (M1).
  }
}
