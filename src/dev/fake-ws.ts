import { EventEmitter } from "node:events";

/**
 * In-process fake WebSocket satisfying VoiceSession's WebSocketLike contract
 * — no real socket, no network, no port. Used by /api/dev/test-call to drive
 * a full VoiceSession synchronously inside the same process.
 */
export class FakeWebSocket extends EventEmitter {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = FakeWebSocket.CONNECTING;
  readonly OPEN = FakeWebSocket.OPEN;
  readonly CLOSING = FakeWebSocket.CLOSING;
  readonly CLOSED = FakeWebSocket.CLOSED;

  readyState: number = FakeWebSocket.OPEN;
  readonly outbox: string[] = [];

  send(data: string): void {
    if (this.readyState !== FakeWebSocket.OPEN) {
      throw new Error("FakeWebSocket: send() called on a non-open socket");
    }
    this.outbox.push(data);
  }

  close(): void {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
    this.emit("close");
  }

  /** Simulate an inbound frame from the "client" (Exotel) side. */
  simulateMessage(raw: string): void {
    if (this.readyState !== FakeWebSocket.OPEN) return;
    this.emit("message", Buffer.from(raw, "utf8"));
  }

  /** Pop every frame sent so far (server -> client), parsed as JSON. */
  drainOutboxJson(): unknown[] {
    const parsed = this.outbox.map((raw) => JSON.parse(raw));
    this.outbox.length = 0;
    return parsed;
  }
}
