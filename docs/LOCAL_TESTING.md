# Local Testing (Milestone 2)

Everything below runs with `VOICE_PROVIDER=mock` and `TELEPHONY_PROVIDER=mock`
— no AWS, no Exotel, no phone calls, no cost. These are the `.env.example`
defaults, so no `.env` is even required to run any of this.

## 1. Unit tests

```bash
npm test
```

Covers: PCM16/base64 round trip, resampling, Exotel chunking, event
parse/build, the `CallStateMachine` transition table, `OutboundAudioBuffer`
staleness/clear semantics, `CallMetrics`, `MockVoiceProvider` determinism,
`MockTelephonyProvider`, full `VoiceSession` lifecycle (barge-in, malformed
input, duplicate stop, provider failure, 10-way concurrency with no
cross-session leakage), and the `/api/dev/test-call` HTTP endpoint.

## 2. Local voice-pipeline simulation

```bash
npm run test:voice
```

Boots the real Express + WebSocket server on an ephemeral local port with
mock providers forced on, connects a real `ws` client
(`src/dev/mock-exotel.ts` — `MockExotelClient`) that speaks the same event
shapes the real Exotel adapter expects, and drives three checks: a basic
call gets a response, a barge-in triggers a `clear` event, and a stopped
call cleans up without error. Exits non-zero if any check fails. Never
touches Exotel or AWS — the WebSocket connection is `ws://localhost:<port>`
only.

## 3. `/api/dev/test-call` — scenario endpoint

Drives a `VoiceSession` entirely in-process (no real socket at all — see
`src/dev/fake-ws.ts` and `src/voice/test-scenarios.ts`), regardless of how
the server's own `VOICE_PROVIDER`/`TELEPHONY_PROVIDER` are configured. This
endpoint can never reach Exotel or AWS, even on a server otherwise wired for
real providers — it always uses `MockVoiceProvider` directly.

```bash
curl -X POST http://localhost:3000/api/dev/test-call \
  -H "Content-Type: application/json" \
  -d '{"scenario": "interruption"}'
```

Supported `scenario` values: `basic`, `interruption`, `disconnect`,
`malformed-audio`, `slow-response`, `multiple-turns`. Response includes
`finalState`, `mediaFramesSent`, `interruptionCount`, and the full
`CallMetrics` summary for that simulated call.

## 4. The `MockVoiceProvider` contract

`src/voice/mock-voice.ts` — LOCAL MOCK, NOT NOVA. It does not understand
speech. On `endAudioTurn()` (after at least one `sendAudio()` call), it
waits `thinkingDelayMs`, emits one deterministic 440Hz PCM16 tone
(`responseDurationMs` long, 24kHz to match Nova's real output contract), then
emits `turnComplete` after another `responseDurationMs`. `failOnTurn: true`
makes it emit `error` instead — used to test the provider-failure path.

## 5. The dev-only "turn end" signal

Real Exotel/Nova never need an explicit "caller stopped talking" signal —
Nova's own model handles end-of-speech detection server-side. Since
`MockVoiceProvider` has no such intelligence, the local simulator and test
harness use a **non-standard, dev-only convention**: sending an Exotel
`mark` event with `mark.name === "caller-turn-end"` calls
`VoiceSession.commitTurn()`, which calls the active provider's
`endAudioTurn()`. This is not part of the documented Exotel protocol — don't
rely on it against a real Exotel connection.

## 6. Switching a specific run to real providers

Real providers are never a silent fallback. Set explicitly:

```
VOICE_PROVIDER=nova
TELEPHONY_PROVIDER=exotel
```

with full AWS/Exotel config in `.env` — `createVoiceProvider`/
`createTelephonyProvider` (`src/voice/provider-factory.ts`) then construct
the real `NovaSonicClient`/`ExotelProvider`, unchanged from Milestone 1. If
Exotel config is incomplete, `POST /api/calls` fails clearly
(`MissingProviderCredentialsError`) instead of quietly using a mock.
