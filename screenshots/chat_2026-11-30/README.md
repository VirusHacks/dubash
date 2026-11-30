# In-call chat screenshots (30 Nov 2026)

See `docs/specs/2026-11-30-in-call-chat.md`.

- `web/`: a real two-browser call (desktop Aarav, phone-width Meenakshi) on a local LiveKit
  server, with the translator agent translating through Sarvam and Gemini. `results.json` holds
  the 24 end-to-end checks from that run.
- `android/412dp`, `android/360dp`: the Android chat screens rendered from the app's own code
  through React Native Web, with LiveKit stubbed and sample messages (not an Android build).
