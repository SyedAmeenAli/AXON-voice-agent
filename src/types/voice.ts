/** Call lifecycle states — typed, not arbitrary strings, per architecture spec. */
export enum CallState {
  QUEUED = "QUEUED",
  DIALING = "DIALING",
  RINGING = "RINGING",
  ANSWERED = "ANSWERED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  NO_ANSWER = "NO_ANSWER",
  BUSY = "BUSY",
  FAILED = "FAILED",
  CANCELLED = "CANCELLED",
  TRANSFERRED = "TRANSFERRED",
}

/** Exotel AgentStream WebSocket event names (documented). */
export type ExotelEventType = "connected" | "start" | "media" | "dtmf" | "stop" | "mark" | "clear";

export interface ExotelStartEvent {
  event: "start";
  sequence_number?: string;
  stream_sid: string;
  start: {
    call_sid?: string;
    account_sid?: string;
    from?: string;
    to?: string;
    custom_parameters?: Record<string, string>;
    media_format?: {
      encoding: string;
      sample_rate: string | number;
      bit_rate?: string | number;
    };
  };
}

export interface ExotelMediaEvent {
  event: "media";
  stream_sid: string;
  media: {
    chunk?: string;
    timestamp?: string;
    payload: string; // base64 PCM
  };
}

export interface ExotelStopEvent {
  event: "stop";
  stream_sid: string;
  stop?: {
    call_sid?: string;
    reason?: string;
  };
}

export interface ExotelConnectedEvent {
  event: "connected";
}

export interface ExotelDtmfEvent {
  event: "dtmf";
  stream_sid: string;
  dtmf: { digit: string };
}

export interface ExotelMarkEvent {
  event: "mark";
  stream_sid: string;
  mark: { name: string };
}

export type ExotelInboundEvent =
  | ExotelConnectedEvent
  | ExotelStartEvent
  | ExotelMediaEvent
  | ExotelStopEvent
  | ExotelDtmfEvent
  | ExotelMarkEvent;

/** Outbound media event we send back to Exotel. */
export interface ExotelOutboundMediaEvent {
  event: "media";
  stream_sid: string;
  media: {
    payload: string; // base64 PCM
  };
}

export interface ExotelOutboundClearEvent {
  event: "clear";
  stream_sid: string;
}

export interface ExotelOutboundMarkEvent {
  event: "mark";
  stream_sid: string;
  mark: { name: string };
}
