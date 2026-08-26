import { describe, expect, it } from "vitest";
import { CallStateMachine, SessionState } from "../src/voice/call-state";

describe("CallStateMachine", () => {
  it("starts IDLE", () => {
    expect(new CallStateMachine().getState()).toBe(SessionState.IDLE);
  });

  it("allows the happy path IDLE -> CONNECTING -> LISTENING -> SPEAKING -> LISTENING -> ENDING -> ENDED", () => {
    const sm = new CallStateMachine();
    for (const to of [
      SessionState.CONNECTING,
      SessionState.LISTENING,
      SessionState.SPEAKING,
      SessionState.LISTENING,
      SessionState.ENDING,
      SessionState.ENDED,
    ]) {
      const r = sm.transition(to);
      expect(r.ok).toBe(true);
    }
    expect(sm.getState()).toBe(SessionState.ENDED);
  });

  it("allows SPEAKING -> INTERRUPTED -> LISTENING (barge-in)", () => {
    const sm = new CallStateMachine();
    sm.transition(SessionState.CONNECTING);
    sm.transition(SessionState.LISTENING);
    sm.transition(SessionState.SPEAKING);
    expect(sm.transition(SessionState.INTERRUPTED).ok).toBe(true);
    expect(sm.transition(SessionState.LISTENING).ok).toBe(true);
  });

  it("rejects an invalid transition instead of throwing", () => {
    const sm = new CallStateMachine();
    // IDLE -> SPEAKING is not a valid direct transition.
    const r = sm.transition(SessionState.SPEAKING);
    expect(r.ok).toBe(false);
    expect(sm.getState()).toBe(SessionState.IDLE); // unchanged
  });

  it("allows any live state to jump straight to ERROR", () => {
    const sm = new CallStateMachine();
    sm.transition(SessionState.CONNECTING);
    sm.transition(SessionState.LISTENING);
    expect(sm.transition(SessionState.ERROR).ok).toBe(true);
  });

  it("ENDED is terminal — nothing transitions out, not even to ERROR", () => {
    const sm = new CallStateMachine();
    sm.transition(SessionState.CONNECTING);
    sm.transition(SessionState.ENDING);
    sm.transition(SessionState.ENDED);
    expect(sm.transition(SessionState.ERROR).ok).toBe(false);
    expect(sm.transition(SessionState.LISTENING).ok).toBe(false);
    expect(sm.getState()).toBe(SessionState.ENDED);
  });

  it("records history", () => {
    const sm = new CallStateMachine();
    sm.transition(SessionState.CONNECTING);
    sm.transition(SessionState.LISTENING);
    expect(sm.getHistory()).toEqual([SessionState.IDLE, SessionState.CONNECTING, SessionState.LISTENING]);
  });
});
