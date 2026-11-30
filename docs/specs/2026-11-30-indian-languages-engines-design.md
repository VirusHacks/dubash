# Dubash Phase 1 — Indian languages + pluggable translation engines (Gemini, Bhashini, Sarvam)

> Paths below predate the repo restructure: `translator/…` is now `backend/translator/…` and `src/…` is `frontend/web/src/…`.

Date: 2026-11-30 · Status: draft for approval

## Intent

Dubash is a live-dubbed video call for India: each person speaks their own language
and hears the other in theirs. Pitch framing: it replaces the "type into Google
Translate, show the screen, wait" loop. This phase makes the existing app (fork of
LiveKit's gemini-live-translate) actually serve Indian users: every Indian language
is pickable, and calls in languages Gemini can't handle still work through Bhashini.
Sarvam is added as a switchable engine tuned for Indian and code-mixed speech.

The native WhatsApp-style calling app is the next phase and is out of scope here.

## Goals

1. The language picker offers the 22 scheduled Indian languages (plus English and the
   existing foreign languages), with native-script names (e.g. "Tamil · தமிழ்").
2. Engine routing per (speaker → listener-language) pair:
   - **Auto (default):** Gemini if Gemini supports both the speaker's and the target
     language; otherwise Bhashini.
   - **Bhashini:** force Bhashini for every pair it supports.
   - **Sarvam:** force Sarvam for every pair it supports.
   - A pair no selected engine can serve falls back to Auto; if still unservable,
     listeners hear the native audio (current "none" behaviour).
3. Bhashini and Sarvam outputs are indistinguishable to the frontend from Gemini's:
   same `tx:<speaker>:<lang>` audio track, same `lk.translation` caption stream and
   attributes. Frontend routing (`useTranslationRouting.ts`) does not change.
4. Missing keys never crash anything: the agent starts with whichever keys exist and
   the UI shows "Bhashini key not set" / "Sarvam key not set" / "Gemini key not set".
5. Each cascade utterance logs per-stage timings (ASR / translate / TTS / total ms),
   feeding the latency report the blueprint promises.

## Non-goals

- Native mobile app, ringing, accounts (next phase).
- Streaming (word-by-word) Bhashini/Sarvam. This phase is utterance-by-utterance;
  streaming Sarvam (Saaras WS + Bulbul WS) is a later optimisation behind the same
  interface.
- Voice cloning, polishing/respect words, locked-numbers cards, summaries (Phase 4
  "Intelligence" in the blueprint).
- Docker Compose / no-keys boot (separate small task, tracked in the hackathon brief).

## Anti-goals

- Breaking the working Gemini path or its latency.
- Two engines speaking the same utterance (double playback when switching engines).
- Storing call audio anywhere (utterances live in memory only for the API call).

## Constraints and facts (verified 2026-11-30)

- **Gemini 3.5 Live Translate** (`gemini-3.5-live-translate-preview`): target code is
  bare BCP-47 (`ta`, `hi`). Indian languages listed: hi, bn, ta, te, kn, ml, mr, gu,
  pa, ur, ne, sd. **Not listed:** Odia, Assamese, Konkani, Maithili, Kashmiri,
  Manipuri, Bodo, Dogri, Santali, Sanskrit. No source-language parameter (auto).
- **Bhashini (ULCA / Dhruva):**
  - Config: `POST https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline`
    headers `userID`, `ulcaApiKey`; body `pipelineTasks` [asr, translation, tts] with
    `config.language` + `pipelineRequestConfig.pipelineId`. Response gives per-task
    `serviceId`s, supported `languages`, and `pipelineInferenceAPIEndPoint`
    (`callbackUrl` = `https://dhruva-api.bhashini.gov.in/services/inference/pipeline`,
    `inferenceApiKey.name/value` → auth header for compute).
  - Compute: one request runs ASR+translation+TTS. Input: base64 audio
    (`audioFormat`, `samplingRate` 16000). Output: `pipelineResponse[0].output[0].source`
    (transcript), `[1].output[0].target` (translation), `[2].audio[0].audioContent`
    (base64 WAV, 22050 Hz). TTS takes `gender`.
  - Supported languages/voices come back from the config call at runtime; exact TTS
    coverage of the rarer languages is not yet confirmed.
  - Keys: register at bhashini.gov.in/ulca/user/register → My Profile → Generate.
- **Sarvam:** STT (Saaras) covers 22 Indian languages; TTS (Bulbul v3) covers only
  10 Indian languages + English; translate endpoint covers 22. Auth header
  `api-subscription-key`. Codes use region form (`ta-IN`). ₹100 free credits.
  Exact endpoint/model IDs to be confirmed against docs.sarvam.ai when building.
- Router today: `SessionKey = (speaker_identity, target_lang)`, one `GeminiSession`
  per key, created in `router.py` `_reconcile`. Session needs only target lang.
  Cascade engines additionally need the **speaker's** language.

## Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Engine slot; Gemini default; Bhashini switchable **and** default for languages Gemini lacks; Sarvam switchable | More routing logic; gives side-by-side engine demo and full 22-language coverage | **Chosen** (user picked "second engine", plus Bhashini default for Gemini gaps, plus Sarvam) |
| B | Bhashini only for languages Gemini lacks, no toggle | Simplest; can't compare Tamil quality across engines | Rejected |
| C | Replace Gemini with Bhashini | Loses the smooth simultaneous path | Rejected |

## Design

### Languages (`src/lib/languages.ts`, mirrored in `translator/src/languages.py`)

Each language gets: `code` (Dubash canonical, = Gemini/Bhashini ISO code), `name`,
`nativeName`, `flag`, and engine support: `gemini: bool`, `bhashini: bool`,
`sarvam: { stt, tts }` plus a `sarvamCode` (e.g. `ta-IN`). The picker groups
"Indian languages" first, then "Other languages", then "None — Native".
Bhashini codes for the rarer languages (Konkani, Manipuri, Bodo, Dogri, Santali,
Kashmiri, Maithili) are confirmed against the Bhashini config response before being
hard-coded. *(Builder's call how to share the table between TS and Python — a JSON
file both read is fine.)*

### Engine selection

- Room-wide engine mode: `auto | bhashini | sarvam`.
- *My call:* any participant can change it from a small "Engine" control in the
  control bar; it's carried as participant attribute `dubash.engine`; the agent takes
  the most recent change (last writer wins) and republishes the effective mode on its
  own attribute `dubash.engine` so every UI shows the same thing. Fine for 1:1 calls.
- Pure function `choose_engine(mode, speaker_lang, target_lang, available_keys) ->
  "gemini" | "bhashini" | "sarvam" | None`, unit-tested. Speaker lang `none` →
  Gemini only (cascades need a source language). Sarvam requires TTS support for the
  target; if only STT exists → not eligible.
- The router's desired-session map becomes `key -> engine`; a key whose engine changes
  is torn down immediately (no grace) and recreated, so two engines never overlap.

### Session interface (`translator/src/engines/`)

Every engine session exposes what `GeminiSession` already does: `start()`,
`aclose()`, publishes track `tx:<speaker>:<target>` and `lk.translation` captions
with attributes `target_lang`, `source_identity`, `final`. Constructor receives
`room, speaker_identity, speaker_track, speaker_lang, target_lang, keys`.

- `GeminiSession` — existing code, moved, unchanged behaviour.
- `CascadeSession` — shared by Bhashini and Sarvam:
  1. Read speaker PCM at 16 kHz (reuse `iter_pcm_for_gemini`).
  2. Segment utterances with Silero VAD (`livekit-plugins-silero`): end on ~500 ms
     silence, force-cut at 8 s. *(Builder tunes thresholds.)*
  3. Hand each utterance to its `Provider.process(pcm16k, src, tgt) -> Result(
     source_text, target_text, pcm, sample_rate, timings)` through a bounded queue
     (drop oldest beyond 3 pending, log it).
  4. Publish the translated caption (final) as soon as text returns, then resample
     the audio to 24 kHz and push it to the track in order.
- `BhashiniProvider` — config call cached per (src, tgt) for the worker's lifetime
  (refetch on 401); one compute call per utterance (WAV, 16 kHz). If the config says
  the target has no TTS → **captions-only** for that pair (*my call*), with a one-time
  caption "Voice not available in <lang> — showing text".
- `SarvamProvider` — STT → translate → TTS as three REST calls (Sarvam
  `speech-to-text-translate` may collapse the first two when target is English;
  builder's call).

### Missing keys and status

Agent starts even without `GEMINI_API_KEY`. It publishes attribute
`dubash.missing_keys` (comma list). The UI shows a small banner listing missing keys,
and the engine control greys out unavailable engines. `.env.example` gains
`BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID` (default: the public
MeitY pipeline, confirmed via the search call), `SARVAM_API_KEY`.

### Testing

- Unit: `choose_engine` matrix; desired-session map with engine changes; Bhashini
  request building and response parsing from fixture JSON; WAV decode + resample;
  VAD segmenter on synthetic audio (tone + silence).
- Manual: two browsers — Tamil ↔ English on Auto (Gemini), same pair forced to
  Bhashini and to Sarvam, and Odia ↔ English (Auto → Bhashini). Record stage timings.

## Left to the builder

File layout inside `engines/`, exact VAD thresholds, HTTP client choice (`aiohttp`
ships with livekit-agents), Sarvam model IDs, retry/backoff on cascade calls (reuse
the Gemini backoff table), how the language table is shared between TS and Python.
