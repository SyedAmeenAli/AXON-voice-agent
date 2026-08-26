/** Explicit VoiceSession states — no arbitrary strings. */
export enum SessionState {
  IDLE = "IDLE",
  CONNECTING = "CONNECTING",
  LISTENING = "LISTENING",
  THINKING = "THINKING",
  SPEAKING = "SPEAKING",
  INTERRUPTED = "INTERRUPTED",
  ENDING = "ENDING",
  ENDED = "ENDED",
  ERROR = "ERROR",
}

const TRANSITIONS: Record<SessionState, ReadonlySet<SessionState>> = {
  [SessionState.IDLE]: new Set([SessionState.CONNECTING, SessionState.ERROR]),
  [SessionState.CONNECTING]: new Set([SessionState.LISTENING, SessionState.ENDING, SessionState.ERROR]),
  [SessionState.LISTENING]: new Set([SessionState.THINKING, SessionState.SPEAKING, SessionState.ENDING, SessionState.ERROR]),
  [SessionState.THINKING]: new Set([SessionState.SPEAKING, SessionState.LISTENING, SessionState.ENDING, SessionState.ERROR]),
  [SessionState.SPEAKING]: new Set([SessionState.LISTENING, SessionState.INTERRUPTED, SessionState.ENDING, SessionState.ERROR]),
  [SessionState.INTERRUPTED]: new Set([SessionState.LISTENING, SessionState.ENDING, SessionState.ERROR]),
  [SessionState.ENDING]: new Set([SessionState.ENDED]),
  [SessionState.ENDED]: new Set([]), // terminal
  [SessionState.ERROR]: new Set([SessionState.ENDING, SessionState.ENDED]),
};

/** Any non-terminal state can jump to ERROR directly — failures don't wait for a "valid" path. */
const ALWAYS_ALLOWED_TARGET = new Set([SessionState.ERROR]);

export interface TransitionResult {
  ok: boolean;
  from: SessionState;
  to: SessionState;
}

/** Explicit, fail-safe state machine: an invalid transition is rejected (returns false), never throws. */
export class CallStateMachine {
  private current: SessionState = SessionState.IDLE;
  private readonly history: SessionState[] = [SessionState.IDLE];

  getState(): SessionState {
    return this.current;
  }

  getHistory(): readonly SessionState[] {
    return this.history;
  }

  canTransition(to: SessionState): boolean {
    if (this.current === SessionState.ENDED) return false;
    if (ALWAYS_ALLOWED_TARGET.has(to)) return true;
    return TRANSITIONS[this.current].has(to);
  }

  /** Attempt a transition. Returns { ok:false } on an invalid move instead of throwing — caller decides how to log it. */
  transition(to: SessionState): TransitionResult {
    const from = this.current;
    if (!this.canTransition(to)) {
      return { ok: false, from, to };
    }
    this.current = to;
    this.history.push(to);
    return { ok: true, from, to };
  }
}
