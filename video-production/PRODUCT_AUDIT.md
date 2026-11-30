# Product audit (30 Nov 2026, evening)

- **Live site:** https://d1vw26x9q7xvj1.cloudfront.net, reachable; a full two-person call ran on it tonight.
- **Translator:** LiveKit Cloud agent `gemini-translator` dispatched into the room and published `tx:` tracks plus captions within ~0.5 s of both people joining.
- **Engines (code):** Gemini Live (default, `gemini-3.5-live-translate-preview`), Sarvam (`saaras:v4` → `sarvam-translate:v1` → `bulbul:v3`), Bhashini (ULCA ASR→NMT→TTS). Auto routes Gemini-supported languages to Gemini, others to Bhashini, with Sarvam as fallback. Only the Gemini path was exercised tonight.
- **Languages verified end-to-end tonight:** English ↔ Tamil only. Other languages are offered in the picker (22 scheduled + world languages), not verified here.
- **Android:** signed APK built (see the previous session); not installed on a device. Film uses app-code screenshots, labelled.
- **iOS:** no native app. The web call works in mobile browsers (screenshots at 390 px exist); not filmed on iOS.
- **Group calls:** the router keeps per-(speaker, target-language) sessions and the room caps at 8. **Not tested in this session.**
- **Chat:** pulled at 22:00 (commits 826f98a…8f1ba3d). Typed chat only. CloudFront not yet redeployed with it.
- **Docker / repo publicity / secrets:** not re-verified in this session (see JUDGING_REQUIREMENTS.md).
