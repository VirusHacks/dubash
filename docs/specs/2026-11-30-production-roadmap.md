# Dubash — production roadmap (real users, Android first)

Date: 2026-11-30 · Status: approved in conversation ("go with google signin … add 2 and 3 … lets get working")

## Decisions from the user

- **Sign-in:** Google sign-in, then the user types their phone number (unverified,
  used only for contact matching). Free and unlimited, unlike SMS.
- **Gemini:** keep the current (free) key for now; a paid key is available if quality
  or rate limits hurt.
- **New features:** (2) bilingual call summary, (3) face-to-face mode.
- **Calls:** voice *and* video options; call UI as close to WhatsApp / FaceTime as possible.
- **Production polish:** app icon, home screen explaining the app, real-user readiness.
- **Hosting:** AWS (free plan only), so the APK can be handed to people.
- **Free tech only** (standing rule).

## Phases (in order)

| # | Phase | Why this order |
|---|---|---|
| 1 | **Mobile foundation:** Google sign-in + phone entry, new home screen, WhatsApp-style call screens (outgoing / incoming / in-call, voice & video), app icon + splash | Everything else lands in this shell; sign-in blocks real users |
| 2 | **Face-to-face mode:** one phone between two people, each side picks a language | Strong demo; reuses the translator with a small agent change |
| 3 | **Call summary:** after a call, both people get what was agreed in their own language, shareable on WhatsApp | Builds on phase 1's end-of-call screen |
| 4 | **Web:** landing page + FaceTime-style call UI | Independent of mobile; the browser link is the invite path |
| 5 | **Ship:** AWS deploy (API + HTTPS), translator on LiveKit Cloud agents or AWS, release-signed APK | Needs 1–3 stable first |

## Key design calls (made by Claude; correct if wrong)

- **Google sign-in:** `@react-native-google-signin/google-signin` → Firebase credential.
  The backend trusts the *profile* phone number (normalised to E.164) instead of a
  token phone claim. Two accounts can't claim the same number (409).
- **Face-to-face:** the phone joins a LiveKit room alone with attribute
  `dubash.f2f_lang=<other side's language>`. The translator treats that as a second
  listener, so whatever the phone hears in language A comes back as a translated
  track in language B (and vice-versa when the user flips sides). No new service.
- **Summary:** the translator keeps the call's captions (source + translation) in
  memory; when a participant hangs up, the app asks the agent over LiveKit RPC
  (`dubash.summary`) for a summary in its language, generated with the Gemini text
  API (free tier). Nothing is stored server-side.
- **Call UI:** voice call = WhatsApp layout (avatar, name, timer, 4 round buttons:
  speaker · video · mute · end; captions + language in a "more" row). Video call =
  FaceTime layout (full-bleed remote video, draggable self-view, frosted controls).
- **Navigation:** bottom tabs — Home · Calls · Face-to-face; profile from the header.
