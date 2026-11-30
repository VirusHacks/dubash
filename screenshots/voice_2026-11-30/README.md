# Voice-note screenshots (30 Nov 2026)

See `docs/specs/2026-11-30-voice-notes.md`.

- `web/`: a real two-browser call (desktop Aarav in English, phone-width Meenakshi in Tamil) on a
  local LiveKit server, with the translator agent calling the real Sarvam APIs. Each browser's
  microphone played a real speech recording. `results.json` holds the 39 end-to-end checks from
  that run (39 passed).
- `android/412dp`, `android/360dp`: the Android voice-note screens rendered from the app's own
  code through React Native Web, with LiveKit stubbed and sample messages (not an Android build).
  The recording screens use the real expo-audio web recorder; the live level bars there come from
  a harness stand-in, because the browser recorder reports no metering.
