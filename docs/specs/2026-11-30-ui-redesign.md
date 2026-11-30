# UI/UX redesign: website, browser call, Android app

Presentation-layer redesign of every screen on one shared design system
(`design/README.md`, tokens in `design/tokens.json`). Backend, APIs, media
infrastructure, routes and deploy config are unchanged.

## Screen inventory

**Website (`frontend/web`)**

| Route | Screens and states |
|---|---|
| `/` | Nine-scene landing: hero, language barrier (before/after), translation moment, how it works (6 pinned steps), product showcase, multilingual India + language explorer, real-world impact, trust and privacy, closing; nav (clear / light / dark glass, phone menu); static layout for reduced motion |
| `/call?room=` | Join: name (validation), language sheet with search, copy invite link + toast, joining |
| `/call/room?room=` | Connecting; couldn't join (retry / home); waiting room (camera off / own camera full screen, copy and share invite); in call (1 person edge to edge, grid for more); remote camera off; speaking ring; captions panel (side column on desktop, compact on tablets, sheet on phones); language sheet; call settings (engine, missing keys, translator starting); draggable self view; reconnecting banner; joined / left toasts; tap-to-enable-audio prompt |

**Android app (`mobile`)**

Sign-in (Google, tester number, verify code); About you (onboarding + edit, language search);
permissions; Home; Calls (recents, On Dubash, invite, search, no matches, permission needed,
new-call sheets); voice call (ringing, connected, captions, muted, reconnecting, language sheet);
video call (captions, draggable self view, their camera off, ringing with own camera); writing
summary; call ended / declined / no answer with summary card; Interpreter setup and
face-to-face; can't reach server; Firebase not configured. App icon, adaptive icon and splash.

## Non-UI changes (and why)

- Web: `gsap`, `lenis`, `lucide-react` (landing motion, icons). GSAP and Lenis load on `/` only;
  the call routes do not reference them.
- Mobile: `react-native-svg` + `lucide-react-native` (icons; **native module, needs a new dev
  build**), `@expo-google-fonts/manrope`; removed `@expo/vector-icons`, `@expo-google-fonts/mukta`.
- `scripts/sync-tokens.mjs` and `mobile/test/tokens.test.ts` keep the two token copies identical.
- Web call: mic and camera controls stay disabled until the room is connected. Before, a tap in
  the first moment after joining did nothing (pre-existing race).
- Web: the `@livekit/components-styles` import was dropped; only LiveKit hooks are used.
- Mobile Home's call tiles open `/calls?new=voice|video`, which opens the contact picker.

## Verification (30 Nov 2026)

- Web: lint, `tsc`, `next build` (standalone) and `DUBASH_STATIC=1` export all pass.
- Mobile: `tsc`, `expo lint`, `npm test` (4/4, including the new token test) pass.
- Translator: `pytest` 66 passed (unchanged code).
- Real two-browser calls on a local LiveKit server with fake camera feeds, at 320, 390, 820
  and 1440 px: join, validation, language sheet, waiting, camera on/off, mic, captions, settings,
  invite copy, self-view move, remote camera off, leave. With the translator agent running locally
  (no engine keys): "Live translation on", engines without keys disabled with a warning, and a
  mid-call language change reaching the other participant.
- Landing at 320, 390, 820, 1440 and 1920 px and with reduced motion: no horizontal overflow.
- Android screens rendered through React Native Web with native services stubbed
  (Firebase, LiveKit, CallKit, contacts): 51 screenshots, no page errors.

## Not verified

- No Android SDK or emulator was available: no Android build, no on-device run, no real
  ringing / CallKit / audio routing check. Run `npx expo run:android` (new native module).
- No real translated audio or captions in the browser calls (engine keys were not used).
  Caption UI was exercised with harness data on mobile and in its empty state on web.
- No Google sign-in or Firebase against real services.

## Known pre-existing behaviour, unchanged

- Mobile: a call that never connects closes itself after 2 s, so "Call declined" is brief
  (a "Closing in a moment…" note was added).
- Mobile face-to-face: before the translator connects only "Connecting…" is shown.
