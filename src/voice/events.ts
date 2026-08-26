import type {
  ExotelInboundEvent,
  ExotelOutboundClearEvent,
  ExotelOutboundMarkEvent,
  ExotelOutboundMediaEvent,
} from "../types/voice";

/** Parse a raw WebSocket text frame from Exotel into a typed event. Throws on malformed JSON. */
export function parseExotelEvent(raw: string): ExotelInboundEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Malformed Exotel WS frame: not valid JSON (${(err as Error).message})`);
  }
  if (typeof parsed !== "object" || parsed === null || !("event" in parsed)) {
    throw new Error("Malformed Exotel WS frame: missing 'event' field");
  }
  return parsed as ExotelInboundEvent;
}

export function buildMediaEvent(streamSid: string, payloadBase64: string): ExotelOutboundMediaEvent {
  return {
    event: "media",
    stream_sid: streamSid,
    media: { payload: payloadBase64 },
  };
}

export function buildClearEvent(streamSid: string): ExotelOutboundClearEvent {
  return { event: "clear", stream_sid: streamSid };
}

export function buildMarkEvent(streamSid: string, name: string): ExotelOutboundMarkEvent {
  return { event: "mark", stream_sid: streamSid, mark: { name } };
}
