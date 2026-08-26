# Architecture — Milestone 1

## Data flow

```
Phone (caller, +91)
   |
   v
Exotel (PSTN termination, Exophone)
   |  wss:// bidirectional AgentStream, PCM16 16kHz mono, base64
   v
Our WebSocket gateway  (src/voice/websocket.ts -> VoiceSession)
   |  raw PCM16 16kHz mono
   v
NovaSonicClient (src/voice/nova-sonic.ts)
   |  InvokeModelWithBidirectionalStreamCommand (HTTP/2 event stream)
   v
Amazon Bedrock -> Nova 2 Sonic (amazon.nova-2-sonic-v1:0)
   |  audioOutput events, PCM16 24kHz mono base64
   v
NovaSonicClient  --emit('audio')-->  VoiceSession
   |  resample 24k -> 16k, chunk per Exotel rules (320B multiples, 3.2-100KB)
   v
Exotel WebSocket (media events)
   |
   v
Phone (caller hears Nova's response)
```

## Call setup path (separate from the audio path)

```
Client -> POST /api/calls {phone}
   -> ExotelProvider.createOutboundCall()
   -> POST {EXOTEL_API_BASE}/v1/accounts/{sid}/calls/connect
      (from=<callee>, callerid=<our Exophone>, streamurl=wss://.../voice/stream,
       streamtype=bidirectional, statuscallback=.../api/exotel/status)
   -> Exotel dials the phone
   -> on answer, Exotel opens the AgentStream WebSocket to us
   -> VoiceSession created, Nova session started
```

## Session lifecycle (VoiceSession)

```
ws connect
  -> "connected" event (no-op)
  -> "start" event -> create NovaSonicClient, call .start()
  -> "media" events* -> decode base64 -> NovaSonicClient.sendAudio()
  -> Nova "audio" events -> resample+chunk -> Exotel "media" events
  -> "stop" event -> NovaSonicClient.close(), ws.close()

On unexpected ws close/error, or unexpected Nova close/error:
  -> the other side is torn down too (VoiceSession.closeAll)
  -> no leaked Bedrock streams, no unhandled promise rejections
```

## Nova Sonic session/event ordering (per AWS docs)

```
sessionStart
promptStart (defines 24kHz LPCM output + voiceId)
contentStart (type=TEXT, role=SYSTEM) -> textInput -> contentEnd   [system prompt]
--- per caller utterance ---
contentStart (type=AUDIO, role=USER) -> audioInput* -> contentEnd
--- Nova responds asynchronously with ---
completionStart -> contentStart -> textOutput/audioOutput* -> contentEnd -> completionEnd
--- on call end ---
promptEnd
sessionEnd
```

## Provider abstraction

`src/telephony/interface.ts` defines `TelephonyProvider` so a future Plivo or
Twilio implementation can replace `ExotelProvider` without touching
`VoiceSession`, routes, or the Nova client. Only `createOutboundCall()` is
implemented in M1 (webhook/media-stream parsing is Exotel-specific and lives
directly in `voice/` for now — pull it behind the interface once a second
telephony provider is actually needed, not preemptively).

## What is NOT in Milestone 1

- No database / call persistence
- No campaign queue
- No full barge-in (VAD-driven interruption)
- No frontend
- No AWS deployment automation
