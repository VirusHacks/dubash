# Voice notes in in-call chat

During a call, either person can record a voice note in their own language. The other person
hears it as speech in their listening language, read by an AI voice that is labelled as one, with
the transcript underneath. The speaker's own recording and original words are one tap away. Voice
notes are part of the existing in-call chat ([`2026-11-30-in-call-chat.md`](2026-11-30-in-call-chat.md)):
same message log, ordering, receipts, retries and retention.

## Pipeline

```
sender app                         translator agent (one job per call)
  record (MediaRecorder / expo-audio)
  ── byte stream "dubash.chat.voice" ──▶ receive_upload: in the call? audio/*? ≤ 4 MB? ≤ 3 pending?
  ── RPC dubash.chat.send {kind:"voice"} ▶ decode + validate (PyAV: real format, 0.5 s–2 min)
  ◀─ ack {id, seq, ts} ─────────────────  normalise to MP3 + waveform from the samples, store, broadcast
                                          └▶ background:
                                               transcribe + detect language   Sarvam saaras:v4 (Gemini fallback)
                                               translate the transcript       ChatTranslator (Sarvam, Gemini fallback)
                                               "translation" event: text first, voice pending
                                               synthesise, sentence by sentence in parallel   Sarvam bulbul:v3
                                               "translation" event: voice ready (duration, waveform)
receiver app
  ── RPC dubash.chat.audio {id, variant, request} ▶ sender or recipient? → stream MP3 to them only
  ◀─ byte stream "dubash.chat.audio" ──────────────
```

**Transport.** Recordings and audio travel on LiveKit byte streams (chunked, reliable,
encrypted in transit, authenticated by the room token), never in data packets or the chat text
stream. The brief asked for signed URLs. The translator runs as a LiveKit Cloud agent with no
storage or HTTP endpoint of its own, so signed URLs would need a new storage service and its
deployment. Instead, audio is served by an authorised request to the agent (`dubash.chat.audio`),
which checks the caller is the note's sender or a recipient and streams the bytes to that one
participant. Audio is fetched only when someone presses play, then cached in the app (24 MB LRU);
parallel requests share one download.

| Piece | File |
|---|---|
| Decode/validate/normalise, waveform, pause-aware splitting, STT, TTS | `backend/translator/src/voice.py` |
| Upload intake, voice send, transcription, speech, audio access, memory budget | `backend/translator/src/chat.py` |
| Byte-stream handler, audio RPC, `send_bytes` | `backend/translator/src/agent.py` |
| Upload, send order, fetch/cache, `voiceDisplayFor` (shared web + Android) | `frontend/web/src/lib/chat/client.ts` |
| Web recorder, player, call-mic guard, bubble, recorder bar | `frontend/web/src/app/call/room/voice/` |
| Android recorder, player, call-mic guard, bubble, recorder bar | `mobile/src/chat/voice/` |

## Message model

Text messages are unchanged on the wire. A voice note adds:

- `kind: "voice"`.
- `voice: {durationMs, waveform[48], mime, size, transcriptStatus, expired?}`.
- `text`: the transcript, once known.
- `lang`: the detected spoken language.
- `translations[lang]`: as for text, plus `audioStatus` (`pending` | `done` | `failed` | `unavailable` | `none` | `expired`) and `audio: {durationMs, waveform, mime, size, synthetic: true}`.

`none` means same language: the listener hears the original. `unavailable` means there is no
Bulbul voice for that language: the listener gets the translated text and the original voice.

## Behaviour

- **Recording.** Tap the mic, which shows when the field is empty. It records hands-free, with a
  live level meter and a timer, up to 2 minutes. From there you can discard, stop and preview, or
  send directly. On web, Escape discards and Enter sends. Notes under 0.5 s aren't sent.
- **Your call mic and feedback loops.** While you record or play a voice note, your call
  microphone is paused, and a notice in the chat says so. It comes back afterwards only if Dubash
  paused it. The other person doesn't hear the note twice, and a note playing through a speaker
  can't be picked up and translated again by live dubbing. Muting never unpublishes or recreates
  the track. Recording uses a separate capture with echo cancellation (Android: the
  voice-communication source), so call audio coming out of the speaker isn't recorded.
- **Playback.** One note at a time. Play/pause, a seekable waveform (tap or drag, and arrow keys
  on web), elapsed time, and 1× / 1.5× / 2×. Readers hear the translated voice first, then
  "Play original". No autoplay. The waveform comes from the audio's measured loudness.
- **Transcripts.** Two lines by default; tap to expand. "Show original" switches between the
  translated and the spoken words.
- **Progress.** The reader sees the translated text as soon as it exists ("Making the translated
  voice…"), before the voice is ready.
- **Order.** One sender's messages go out one at a time, so a text typed right after a voice note
  can't overtake its upload. Ordering is by server `seq`, as for text.
- **Retries.** An upload that drops, or that the server never saw (`2410`), is uploaded again with
  the same `clientId`, and the server stores the note once. A failed transcription stays failed for
  every listener until someone taps Retry, so failures don't trigger one transcription per
  listener. Retry re-runs whatever failed. A failed voice reuses the transcript. A failed send can
  be retried or deleted.
- **Language changes and late joiners.** Earlier notes appear in the single
  "N earlier messages… · Translate" offer. Late joiners get them in their language. Translated
  speech is kept per message and language, so replays and reconnects don't reprocess.
- **Voices.** A neutral Bulbul v3 voice (`CHAT_VOICE_SPEAKER`, default `shubh`). There is no voice
  cloning, and the bubble says "AI voice".

## Latency (measured)

Local run with real Sarvam calls. These are single measurements, not a benchmark.

- **Two-browser end-to-end** (English → Tamil, 10 s note): the translated voice was playable
  4.8 s after Send on the first run and 5.3 s on the second, measured in the receiving browser.
- **Agent log, nine notes of about 10 s:**
  - accept → transcript: 0.3–0.7 s;
  - accept → translated voice ready: 2.4–5.5 s (typically 3.5–4 s).
- **Server pipeline alone, one run each:**
  - English → Tamil, 6 s note: prepare 37 ms, STT 0.9 s, translate 0.8 s, TTS 1.8 s, total 3.6 s;
  - Hindi → Gujarati, 4.5 s note: total 3.2 s.
- **Sentence-parallel synthesis** cut TTS from 2.0 s to 1.8 s and from 1.7 s to 1.2 s on those two
  inputs.

## Security and privacy

- The caller's identity comes from LiveKit. Uploads from anyone not in the call are drained and
  dropped, and audio is only streamed to the note's sender or recipients (403 otherwise).
- The real format is checked by decoding (not by the declared MIME type). Limits: 4 MB upload,
  0.5 s–2 min, 3 unsent uploads per person, 8 voice notes per minute, plus the text-message rate
  limit.
- Uploads that no message claims within 2 minutes are dropped, and accepted uploads are dropped at
  once.
- Storage is in memory only, for the call, under a 96 MB budget per call. The oldest audio is
  released first and shows as "no longer available".
- Android writes recordings and downloads to its cache only briefly: recordings are deleted as
  soon as they are read, and downloads when the call ends.
- Recordings and transcripts are never logged. Logs carry sequence numbers, durations, byte
  counts, languages, providers and timings.
- Provider error bodies are discarded. Transcripts go to Gemini as data, with an instruction never
  to follow them.
- Provider keys stay on the agent.

## Verification (30 Nov 2026)

- **Translator:** `pytest` 140 passed, 29 of them new. They cover:
  - decoding WebM/Opus, MP4/AAC and Ogg/Opus; rejecting non-audio; duration limits;
  - waveform, pause-aware splitting, sentence grouping;
  - ack before transcription; text before voice; shared transcription;
  - same-language bypass; no-voice languages; silence;
  - STT and TTS failure and retry; idempotency; uploads arriving late or never;
  - upload limits and expiry; audio authorization; late joiners;
  - voice/text ordering; rate limit; memory budget; text messages unchanged.
- **Shared client:** `node --test` 30 passed, 12 of them new. They cover upload and send, progress,
  upload retry, re-upload on 2410, rejected recordings and discard, fetch dedupe, cache and
  agent-only audio, refused fetches, transcript merge, `voiceDisplayFor` states, waveform helpers,
  and send order.
- **Live providers (Sarvam):** English → Tamil and Hindi → Gujarati through the whole server
  pipeline. Names, amounts, dates and negation were kept.
- **Two real Chrome browsers**, each with a fake microphone playing real speech, on a local LiveKit
  server with the agent on real Sarvam: 39/39 checks
  (`screenshots/voice_2026-11-30/web/results.json`). They cover:
  - recording and preview;
  - the call mic pausing and coming back (recording, playback, cancel);
  - video stream untouched;
  - English voice → Tamil AI voice, and Tamil voice → English;
  - amounts and dates kept; transcripts on both sides; read receipt;
  - playback, playhead, speed, seeking; original voice and text;
  - voice then text in order; cancel sends nothing;
  - same-language bypass;
  - switching to Gujarati, then translating earlier notes on demand;
  - a note sent while the other side was offline arriving once after reconnect;
  - a blocked microphone.
- **Web:** `tsc`, `eslint` and `next build` clean.
- **Android:** `tsc` and `expo lint` clean. The UI was rendered from the app's own code through
  React Native Web: 14 states at 412 and 360 dp.

## Not verified / limits

- **No Android device or emulator was available.** expo-audio recording during a live WebRTC call
  is unverified on a phone: Android's rules for two concurrent microphone captures in one app,
  audio focus and routing (earpiece/speaker/Bluetooth), and playback through expo-audio while
  WebRTC holds the audio session. The app also needs a new native build: `expo-audio` and
  `expo-file-system` are new native modules.
- **Gemini paths are untested live.** The Gemini key's prepaid credits were used up (HTTP 402 on
  every model, text and audio). The Gemini transcription fallback is covered by unit tests only.
  The same outage affects live Gemini translation, the Gemini chat fallback and call summaries
  until the credits are topped up.
- **Gemini's native speech-to-speech is not used.** Its Live translate model is a streaming
  session API, not a recorded-file API. Voice notes go STT → translate → TTS, with Sarvam for
  speech.
- **Not implemented:** streaming transcription while recording, progressive playback of
  translated speech, and hold-to-record. Recording is tap-to-start, hands-free.
- **Voices:** no voice cloning or speaker matching; one configurable neutral voice. Bulbul has
  voices for 11 languages. For the others, the listener gets translated text and the original
  voice.
- **Numbers:** spoken numbers come back from STT as digits or as words, and translation keeps
  whichever it got. Meaning is preserved, but "500" may read as "five hundred" in the target
  script.
- **Not covered by the browser test:**
  - a real provider outage (failure states were checked in unit tests and the Android render
    only);
  - Safari and Firefox recording formats (MP4/Ogg are decoded server-side and covered in unit
    tests).
- **Not deployed:** the deployed web build and the production agent on LiveKit Cloud still run the
  previous version.
