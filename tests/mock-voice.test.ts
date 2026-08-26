import { describe, expect, it } from "vitest";
import { MockVoiceProvider } from "../src/voice/mock-voice";

function once<T = void>(provider: MockVoiceProvider, event: string): Promise<T> {
  return new Promise((resolve) => provider.once(event, resolve as any));
}

describe("MockVoiceProvider (LOCAL MOCK — NOT NOVA)", () => {
  it("start() resolves without any network activity", async () => {
    const p = new MockVoiceProvider();
    await expect(p.start()).resolves.toBeUndefined();
  });

  it("emits deterministic audio then turnComplete after endAudioTurn()", async () => {
    const p = new MockVoiceProvider({ thinkingDelayMs: 5, responseDurationMs: 5 });
    await p.start();
    p.sendAudio(Buffer.alloc(320, 1));
    const audioPromise = once<Buffer>(p, "audio");
    p.endAudioTurn();
    const audio = await audioPromise;
    expect(audio.length).toBeGreaterThan(0);
    await once(p, "turnComplete");
  });

  it("produces byte-identical output for identical calls (deterministic)", async () => {
    const pA = new MockVoiceProvider({ thinkingDelayMs: 1, responseDurationMs: 5 });
    const pB = new MockVoiceProvider({ thinkingDelayMs: 1, responseDurationMs: 5 });
    pA.sendAudio(Buffer.alloc(320));
    pB.sendAudio(Buffer.alloc(320));
    const outA = once<Buffer>(pA, "audio");
    const outB = once<Buffer>(pB, "audio");
    pA.endAudioTurn();
    pB.endAudioTurn();
    const [bufA, bufB] = await Promise.all([outA, outB]);
    expect(Buffer.compare(bufA, bufB)).toBe(0);
  });

  it("does not respond if endAudioTurn() is called with no audio sent", async () => {
    const p = new MockVoiceProvider({ thinkingDelayMs: 5 });
    let gotAudio = false;
    p.on("audio", () => (gotAudio = true));
    p.endAudioTurn();
    await new Promise((r) => setTimeout(r, 20));
    expect(gotAudio).toBe(false);
  });

  it("failOnTurn mode emits 'error' instead of 'audio'", async () => {
    const p = new MockVoiceProvider({ thinkingDelayMs: 5, failOnTurn: true });
    p.sendAudio(Buffer.alloc(320));
    const errPromise = once<Error>(p, "error");
    p.endAudioTurn();
    const err = await errPromise;
    expect(err.message).toMatch(/simulated provider failure/);
  });

  it("close() is idempotent and stops further emissions", async () => {
    const p = new MockVoiceProvider({ thinkingDelayMs: 5 });
    p.sendAudio(Buffer.alloc(320));
    p.endAudioTurn();
    await p.close();
    await p.close(); // second close must not throw
    let gotAudio = false;
    p.on("audio", () => (gotAudio = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(gotAudio).toBe(false);
  });
});
