# Architecture Decision Records

## ADR-1: Nova 2 Sonic instead of separate STT + LLM + TTS

**Decision:** Amazon Nova 2 Sonic (via Bedrock bidirectional streaming) is
the entire conversational engine.

**Reasoning:** Real-time speech-to-speech in one model — fewer external
services, one fewer network hop per turn, native conversational audio
behavior (turn-taking, tone) instead of stitching three separately-tuned
systems together.

**Rejected alternatives (not bad, not this project's choice):**
- **Sarvam STT + Gemini + Cartesia** — strong India-specific option, but adds
  three providers and two extra network hops on the critical audio path
  versus one speech-to-speech model. Worth benchmarking later if Nova 2
  Sonic can't meet an Indian-language-quality bar.
- **Pipecat** — a solid orchestration framework, but adds a layer this
  project doesn't need yet with only one voice provider and one telephony
  provider.

## ADR-2: Exotel instead of Plivo/Twilio (this project)

**Decision:** Exotel AgentStream is the initial telephony provider.

**Reasoning:** User-directed pivot for this project; Exotel AgentStream
supports bidirectional WebSocket audio streaming at 16kHz, which matches
Nova 2 Sonic's input format with zero resampling needed on the inbound leg.

**Rejected alternatives:**
- **Plivo** — evaluated first (see prior Milestone 1 planning conversation);
  works, but this project standardized on Exotel for AgentStream's direct
  16kHz support and existing account context.
- **Twilio** — not evaluated in depth; global default choice for many
  projects, no concrete reason pulling it in here.

## ADR-3: TelephonyProvider interface, Exotel as sole implementation

**Decision:** `src/telephony/interface.ts` defines the provider contract;
`ExotelProvider` implements it. No second provider is built now.

**Reasoning:** Keeps the option open (Plivo/Twilio later) without paying for
an abstraction nothing uses yet — only `createOutboundCall()` is behind the
interface; webhook/media-stream handling stays Exotel-specific in `voice/`
until a second provider is real.

## ADR-4: 16 kHz Exotel streaming

**Decision:** Request 16000 Hz PCM16 mono from Exotel (`sample_rate=16000`
on the stream URL), not 8000 or 24000.

**Reasoning:** Nova 2 Sonic's audio input contract is 16 kHz PCM16 mono —
matching Exotel's stream rate to it eliminates inbound resampling entirely.
Exotel's docs list 16kHz as the recommended rate for voicebot integrations
generally, independent of this project's specific choice.

## ADR-5: 24 kHz Nova output downsampled to 16 kHz

**Decision:** Nova 2 Sonic's fixed 24kHz LPCM output is downsampled to 16kHz
before sending to Exotel.

**Reasoning:** Nova's output rate isn't configurable to 16kHz directly (24kHz
is the documented output contract); Exotel needs a single consistent rate
for the call, chosen as 16kHz to match the inbound leg. A lightweight
in-process linear-interpolation resampler is used instead of ffmpeg to avoid
a runtime dependency and native binary — acceptable quality for telephony
voice.

## ADR-6: No database in Milestone 1

**Decision:** No Supabase/Postgres/any persistence layer yet.

**Reasoning:** M1's only goal is proving the real-time audio loop end to
end. Call logging/transcripts/outcomes are Milestone 5 per the project's
staged plan — adding a DB now would be scope creep against a target that
doesn't need it to be tested.

## ADR-7: No frontend in Milestone 1

**Decision:** No dashboard, no auth, no campaign UI.

**Reasoning:** Same staging logic as ADR-6 — Milestone 8 territory. M1 is
provable entirely via `curl` and a phone call.
