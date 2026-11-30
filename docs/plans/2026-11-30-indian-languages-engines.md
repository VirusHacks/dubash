# Indian Languages + Pluggable Engines Implementation Plan

> Paths below predate the repo restructure: `translator/…` is now `backend/translator/…` and `src/…` is `frontend/web/src/…`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (user asked for no subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offer all 22 scheduled Indian languages and route each (speaker → target) pair to Gemini, Bhashini or Sarvam, with a room-wide engine switch.

**Architecture:** A shared language table drives both the picker and a pure `choose_engine()` in the agent. The router keeps its demand set but maps each key to an engine; Bhashini and Sarvam share one `CascadeSession` (energy-VAD utterances → `Provider.process()` → captions + 24 kHz audio) that publishes the same `tx:<speaker>:<lang>` track and `lk.translation` captions as `GeminiSession`.

**Tech Stack:** Python 3.11+, livekit-agents 1.5.11, aiohttp (bundled), numpy; Next.js 16 / React 19, livekit-client.

**Spec:** `docs/specs/2026-11-30-indian-languages-engines-design.md`

## Global Constraints

- Track name `tx:<speaker_identity>:<target_lang>` and caption topic `lk.translation` with attributes `target_lang`, `source_identity`, `final` are unchanged.
- Engine modes: `auto | bhashini | sarvam`. Auto order: gemini → bhashini → sarvam, filtered by keys present and language support.
- Participant attribute `dubash.engine` (user request); agent attributes `dubash.engine` (effective mode) and `dubash.missing_keys` (comma list of `gemini,bhashini,sarvam`).
- Env vars: `GEMINI_API_KEY`, `SARVAM_API_KEY`, `BHASHINI_USER_ID`, `BHASHINI_API_KEY`, `BHASHINI_PIPELINE_ID` (default `64392f96daac500b55c543cd`).
- Sarvam (verified live 2026-11-30): STT `POST https://api.sarvam.ai/speech-to-text` multipart `file`, `model=saaras:v4`, `mode=transcribe`, `language_code` → `transcript`; translate `POST https://api.sarvam.ai/translate` JSON `input`, `source_language_code`, `target_language_code`, `model=sarvam-translate:v1` → `translated_text`; TTS `POST https://api.sarvam.ai/text-to-speech` JSON `text`, `language_code`, `model=bulbul:v3`, `speech_sample_rate=24000` → `audios[0]` base64 WAV 24 kHz mono s16. Header `api-subscription-key`.
- Bhashini: config/compute per spec; TTS WAV 22050 Hz → resample to 24 kHz.
- Engine change tears the old session down immediately (no grace) before the new one starts.
- No call audio written to disk.
- Deviation from spec (builder's call, flagged to user): energy-based VAD instead of Silero, to avoid an ONNX model download in Docker.

## Review Focus

- Listener switches to a language no keyed engine supports → listeners hear native audio, no crash, no retry loop.
- Engine switched mid-utterance → old session closed, its queued audio never plays.
- Missing `GEMINI_API_KEY` → agent still starts; Sarvam/Bhashini pairs work.
- Provider HTTP error / timeout on one utterance → that utterance is dropped and logged; the session keeps going.
- Long monologue with no pause → force-cut at 8 s so captions still arrive.

---

### Task 1: Shared language table

**Files:**
- Create: `src/lib/languages.json`, `translator/src/languages.json` (identical), `translator/src/languages.py`
- Modify: `src/lib/languages.ts`
- Test: `translator/tests/test_languages.py`

**Interfaces — Produces:**
- JSON entry: `{code, name, nativeName, flag, group: "india"|"world", gemini: bool, bhashini: bool, bhashiniCode?: str, sarvam: {code, stt, tts} | null}`
- Python: `LANGUAGES: dict[str, Language]`, `get_language(code) -> Language | None` (dataclass with the same fields, snake_case).
- TS: `Language` gains `nativeName`, `group`; `INDIAN_LANGUAGES`, `WORLD_LANGUAGES` exported; `PICKER_LANGUAGES` unchanged shape.

- [ ] Test `test_json_copies_identical` (both files byte-equal), `test_gemini_gaps` (`or, as, kok, mai, ks, mni, brx, doi, sat, sa` have `gemini=False`; `ta, te, hi` `True`), `test_sarvam_tts_set` (tts true exactly for `en hi bn ta te kn ml mr gu pa or`).
- [ ] Implement; run `uv run pytest tests/test_languages.py -v` → PASS.

### Task 2: `choose_engine`

**Files:** Create `translator/src/engines/select.py`; Test `translator/tests/test_select.py`

**Interfaces — Produces:** `choose_engine(mode: str, speaker_lang: str, target_lang: str, available: frozenset[str]) -> str | None`

- [ ] Tests: auto ta→en with all keys → `gemini`; auto or→en → `bhashini`; auto or→en without bhashini → `sarvam`; mode `sarvam` ta→en → `sarvam`; mode `sarvam` doi→ta (no Sarvam TTS for target but STT ok) → `sarvam` (captions-only allowed); mode `bhashini` with no bhashini key → falls back to auto → `gemini`; unknown lang `xx` → `None` unless gemini supports? (`None`); no keys → `None`.
- [ ] Eligibility: gemini needs both langs `gemini`; bhashini needs both `bhashini`; sarvam needs source `stt` and target in sarvam table.

### Task 3: Audio + caption helpers

**Files:** Create `translator/src/captions.py`, extend `translator/src/audio.py`; Test `translator/tests/test_audio.py`

**Interfaces — Produces:**
- `async publish_caption(room, speaker_identity: str, target_lang: str, text: str, *, final: bool) -> None` (moved from `GeminiSession._publish_transcript`).
- `pcm16_to_wav(pcm: bytes, rate: int) -> bytes`; `wav_to_pcm24k(wav: bytes) -> bytes` (resample via numpy linear interpolation if rate ≠ 24000, mono-mix if stereo); `async push_pcm_chunked(source, pcm24k: bytes, chunk_ms=20, is_closed: Callable[[], bool])`.
- `class UtteranceSegmenter(rate=16000)`: `feed(pcm: bytes) -> list[bytes]` returns completed utterances; constants: 20 ms windows, speech when RMS > max(400, 3×noise floor), start after 3 voiced windows, end after 600 ms silence, min 300 ms, force-cut 8 s, 200 ms pre-roll.

- [ ] Tests: wav roundtrip at 16 kHz; 22050 Hz 1 s WAV → 24000 samples ±1; segmenter on `silence 0.5s + tone 1s + silence 1s` → exactly one utterance of 1.1–1.5 s; 10 s tone → first utterance cut at 8 s; pure silence → none.

### Task 4: Providers

**Files:** Create `translator/src/engines/base.py`, `engines/sarvam.py`, `engines/bhashini.py`; Test `translator/tests/test_providers.py` (fixtures inline)

**Interfaces — Produces:**
- `@dataclass CascadeResult(source_text: str, target_text: str, pcm24k: bytes | None, timings_ms: dict[str, int])`
- `class Provider(Protocol): async def process(self, pcm16k: bytes, src: str, tgt: str) -> CascadeResult`
- `SarvamProvider(api_key, http: aiohttp.ClientSession)`; skips TTS (pcm None) when target lacks Sarvam TTS; skips translate when src == tgt never happens.
- `BhashiniProvider(user_id, api_key, pipeline_id, http)`; `build_config_payload(src, tgt) -> dict`, `parse_config(resp, src, tgt) -> BhashiniConfig(callback_url, auth_name, auth_value, asr_id, nmt_id, tts_id | None)`, `build_compute_payload(cfg, pcm16k, src, tgt) -> dict`, `parse_compute(resp) -> (source, target, wav_b64 | None)`; config cached per (src, tgt), dropped on 401/403.

- [ ] Tests: Bhashini payload builders/parsers against doc-shaped fixtures (incl. config with no TTS service → `tts_id None`); Sarvam with a fake aiohttp server or monkeypatched `_post` returning verified shapes → result fields + `timings_ms` keys `stt, translate, tts, total`.

### Task 5: Sessions + router wiring

**Files:** Create `translator/src/engines/cascade.py`; move `session.py` → keep file, use `publish_caption`; Modify `router.py`, `agent.py`, `config.py`, `.env.example`, `pyproject.toml` (no new deps); Test `translator/tests/test_router.py` (extend)

**Interfaces — Produces:**
- `CascadeSession(room, speaker_identity, speaker_track, speaker_lang, target_lang, provider, engine_name)` with `start()`/`aclose()` like `GeminiSession`; one worker task, queue maxsize 3 (drop oldest, log).
- `TranslationRouter(room, keys: EngineKeys)` where `EngineKeys(gemini: str|None, sarvam: str|None, bhashini_user: str|None, bhashini_key: str|None, bhashini_pipeline: str)`; `_desired_engines() -> dict[SessionKey, str]`; `engine_mode` property; `_sessions` value is `(engine, session)`.
- Agent publishes `dubash.engine` + `dubash.missing_keys` on start and on mode change.

- [ ] Tests: existing tests still pass with new constructor; `_desired_engines` gives `gemini` for ta↔en and `sarvam` for or→en when only sarvam+gemini keys; mode change via fake `dubash.engine` attribute changes the mapping.
- [ ] Manual: `uv run python src/agent.py dev` boots with only `SARVAM_API_KEY`.

### Task 6: Frontend

**Files:** Modify `src/app/session/[id]/page.tsx`, `room/LanguagePill.tsx`, `room/ControlBar.tsx`, `room/InCall.tsx`, `src/lib/config.ts`, `globals.css`; Create `room/useDubashEngine.ts`, `room/EnginePill.tsx`

**Interfaces:**
- `useDubashEngine(): { mode: "auto"|"bhashini"|"sarvam", setMode(m), missingKeys: string[] }` — reads the agent participant's attributes; `setMode` sets local `dubash.engine`.
- Pickers render `<optgroup label="Indian languages">` then `"Other languages"` then None; option text `"{name} · {nativeName}"`.
- `EnginePill` in the room header next to `LanguagePill`; options disabled for missing keys; header shows "Sarvam key not set"-style note when relevant.

- [ ] Verify: `pnpm lint` and `pnpm exec tsc --noEmit` clean; `pnpm build` succeeds.
