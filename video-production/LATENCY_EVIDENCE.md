# Latency evidence

**Source:** one real call, 30 Nov 2026, ~22:10 IST, on the live site (CloudFront) with the production translator on LiveKit Cloud (`gemini-translator`, Auto mode → Gemini Live `gemini-3.5-live-translate-preview`).
Room `dubash-film-*` (take 5). Files: `captures/multilingual-audio/take5/`.

**Method:** a hidden LiveKit participant (`scripts/recorder.py`) subscribed to every audio track in the room and wrote them on one clock: both microphones and the agent's `tx:<speaker>:<lang>` tracks. Speech onsets and offsets come from `ffmpeg silencedetect` (−38 dB, 1.2 s minimum gap). "Latency" here = speaker's speech onset → onset of the translated audio the listener receives. This includes the WebRTC hops both ways.

| Utterance | Speech (rec. clock) | Translated audio | Onset delay | End delay |
|---|---|---|---|---|
| A1 EN→TA | 21.26–25.86 | 25.01–29.62 | 3.75 s | 3.76 s |
| B1 TA→EN | 34.75–39.03 | 37.10–43.00 | 2.35 s | 3.97 s |
| A2 EN→TA | 46.30–49.95 | 50.41–53.14 | 4.11 s | 3.19 s |
| B2 TA→EN | 59.45–63.51 | 62.54–66.74 | 3.09 s | 3.23 s |

Range 2.35–4.11 s, mean 3.3 s. **n = 4 in one call:** a sample, not a benchmark. Translation often starts before the speaker finishes (A1, B1, B2), which is consistent with Gemini's streaming. Bhashini and Sarvam are pause-triggered (~0.6 s silence, per README) and were **not** measured.

The film shows these numbers and preserves real timing: the call audio is placed with one constant offset (comp time = recording time + 35.5 s) and is never re-timed. Only gains change: a source voice is lowered while its translation overlaps it.

## Take 6: Sarvam engine (the take used in the final film)

Same method and live site. Engine switched to **Sarvam** in Call settings during the call (Bhashini shows "key not set" on the live agent). Files: `captures/multilingual-audio/take6/`.

| Utterance | Speech (rec. clock) | Translated audio | After speech **ends** |
|---|---|---|---|
| A1 EN→TA | 22.34–26.95 | 29.85–34.79 | 2.90 s |
| B1 TA→EN | 37.96–42.27 | 45.01–49.60 | 2.73 s |
| A2 EN→TA | 52.44–56.13 | 58.61–61.70 | 2.48 s |
| B2 TA→EN | 67.83–71.78 | 74.05–76.20 | 2.27 s |

Sarvam is pause-triggered: it speaks 2.3–2.9 s after a sentence ends (n = 4). Captions (`captions.json`) are accurate translations of all four lines. In the film, comp time = screen time + 37.9 s; the audio is not re-timed.
