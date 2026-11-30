# Redesign screenshots (30 Nov 2026)

Every screen after the UI/UX redesign (see `docs/specs/2026-11-30-ui-redesign.md`).
The folders one level up (`web/`, `mobile_app/`, `Dubash_Screens.pdf`) are the
pre-redesign set, kept for comparison.

| Folder | What | How it was captured |
|---|---|---|
| `web-call-desktop`, `web-call-phone`, `web-call-small`, `web-call-tablet` | Join, connecting, couldn't join, waiting room, in call, captions, language sheet, call settings, self view moved, invite toast, their camera off, they left, after leaving. 1440, 390, 320 and 820 px | Production build, real two-browser call on a local LiveKit server; fake camera feeds from the generated character images |
| `web-call-agent-states` | Translator joined ("Live translation on"), engine settings with missing keys, language changed mid-call | Same, with the translator agent running locally without engine keys |
| `landing-desktop`, `landing-phone` | Landing page at scroll positions | Production build, 1440 and 390 px |
| `landing-small`, `landing-tablet`, `landing-wide`, `landing-reduced` | Landing at 320, 820 and 1920 px, and with reduced motion | Dev server (the small "N" badge in a corner is the Next.js dev indicator) |
| `mobile` | Every Android screen and state (sign-in, onboarding, home, calls, voice and video calls, summary, profile, interpreter, error states, small phone) | The app's own screen code through React Native Web with native services stubbed (Firebase, LiveKit, CallKit, contacts); not an Android build |
| `generated-originals` | Full-resolution images from the ChatGPT image MCP used on the website (optimised WebP copies live in `frontend/web/public/images`) and as fake camera feeds | |

Contacts, call history, captions and summaries in the mobile shots are sample data.
