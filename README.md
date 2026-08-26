# voice-agent-platform

Real-time AI voice-agent engine for outbound Indian phone calls (Milestone 1).

## 1. What this is

A minimal, real (no mocks) streaming bridge:

```
PHONE <-> EXOTEL AGENTSTREAM <-> OUR VOICE GATEWAY <-> AMAZON NOVA 2 SONIC (via AWS Bedrock)
```

Exotel handles the phone network. Nova 2 Sonic is the entire conversational
engine — speech understanding, reasoning, and speech generation in one
real-time bidirectional model. There is no separate STT, LLM, or TTS
provider by design.

## 2. Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full data flow and
[docs/DECISIONS.md](docs/DECISIONS.md) for why Nova 2 Sonic / Exotel were
chosen over alternatives.

## 3. How Exotel connects to the WebSocket

`POST /api/calls` calls Exotel's Connect Voice AI API
(`POST {EXOTEL_API_BASE}/v1/accounts/{sid}/calls/connect`) with
`streamurl` pointing at `wss://<PUBLIC_BASE_URL>/voice/stream?sample_rate=16000`
and `streamtype=bidirectional`. Exotel then opens a WebSocket to that URL for
the duration of the call and exchanges `connected` / `start` / `media` /
`stop` / `dtmf` / `mark` events (see
[docs.exotel.com/exotel-agentstream](https://docs.exotel.com/exotel-agentstream/connect-voice-ai-api)).

## 4. How Nova 2 Sonic connects through Bedrock

`src/voice/nova-sonic.ts` opens one `InvokeModelWithBidirectionalStreamCommand`
per call via `@aws-sdk/client-bedrock-runtime`, sends `sessionStart` →
`promptStart` → system-prompt content block, then streams caller audio in as
`audioInput` events and receives `audioOutput`/`textOutput` events back.

## 5. Audio formats

| Leg | Format |
|---|---|
| Exotel <-> us | raw/slin PCM16, little-endian, mono, 16000 Hz, base64 |
| Nova input | LPCM, 16 kHz, mono, 16-bit |
| Nova output | LPCM, 24 kHz, mono, 16-bit |

Nova's 24 kHz output is downsampled to 16 kHz for Exotel in
`src/voice/audio.ts` (linear interpolation — swap for a polyphase resampler
later if quality demands it). Inbound audio needs no resample: Exotel and
Nova input already agree on 16 kHz PCM16 mono.

## 6. Environment variables

See [.env.example](.env.example). `AWS_ACCESS_KEY_ID` /
`AWS_SECRET_ACCESS_KEY` are optional — the AWS SDK's standard credential
chain (env vars, shared profile, instance role) is used if they're absent.

## 7. Local development

```bash
npm install
npm run dev
```

Runs on `http://localhost:3000` with the WebSocket endpoint at
`ws://localhost:3000/voice/stream`. Boots fine with no `PUBLIC_BASE_URL` set
— `POST /api/calls` will just refuse to place a call until Exotel + AWS
config is complete.

## 8. ngrok (dev only)

Not a project dependency. For local testing, run your own tunnel
(`ngrok http 3000`) and set `PUBLIC_BASE_URL` to the resulting HTTPS URL in
your `.env`. Production must run behind a real public HTTPS/WSS host — no
ngrok, no dependency on your laptop being online.

## 9. Making a manual test call

Only after: Exotel KYC approved, an Exophone assigned, `.env` fully
populated, AWS Bedrock model access enabled for Nova 2 Sonic, and
`PUBLIC_BASE_URL` reachable from the internet (or via ngrok in dev):

```bash
curl -X POST http://localhost:3000/api/calls \
  -H "Content-Type: application/json" \
  -d '{"phone": "+91XXXXXXXXXX"}'
```

This spends real Exotel/AWS credits — do this deliberately, not as part of
automated testing.

## 10. Known limitations (honest, M1 scope)

- **Barge-in is not fully implemented.** `VoiceSession.clearOutboundAudio()`
  and the Exotel `clear` event wiring exist, but there is no caller-speech
  detection to trigger it yet — that's Milestone 2.
- Linear-interpolation resampler, not a proper polyphase/sinc resampler —
  adequate for telephony voice, not audiophile-grade.
- No DB, no call logging/persistence, no campaigns, no auth, no frontend —
  out of scope for Milestone 1 by design.
- Nova Sonic event field names are transcribed from AWS docs prose, not a
  machine-readable schema (AWS hasn't published one for this event-stream
  API) — see the comment at the top of `src/voice/nova-sonic.ts`.
