# Demo evidence inventory

| Feature in film | Code | Evidence captured | Status | Limits |
|---|---|---|---|---|
| Two-way voice translation EN↔TA (web) | `backend/translator/src/{agent,router,session}.py`, `frontend/web/src/app/call/room/*` | take 5: both screens (`captures/web/take5/*_screen.mp4`) + room audio (`captures/multilingual-audio/take5/`) + captions log `captions.json` | **Real, production** (live site + LiveKit Cloud agent) | Speaker voices are Sarvam TTS stand-ins fed as fake mics; camera feeds are stand-in images. Translation quality is imperfect (B1, B2 wording) and is shown as-is. |
| Join by link, pick language, no install | `frontend/web/src/app/call/PreFlight.tsx` | same take (Aarav copies invite; Meenakshi opens link, searches "Ta", picks தமிழ்) | Real | Guest needs no account on web. |
| Live captions | `captions.py`, `CaptionsSidebar.tsx` | visible in both screens | Real | |
| Android app screens | `mobile/src/**` | `screenshots/redesign_2026-11-30/mobile/*` | **App code rendered via React Native Web with native services stubbed; sample data**. Labelled in film | Not filmed on a device. APK `Dubash-0.1.0.apk` exists, untested on a phone. |
| Interpreter (face-to-face) | `F2F_LANG_ATTR`, mobile interpreter screens | screenshots only | Implemented (commit 267aca9); not exercised in this capture | |
| Bilingual summary | `backend/translator/src/summary.py` (RPC `dubash.summary`) | screenshot only (sample data). Recorder's RPC call timed out ("Connection timeout") | Implemented; **not verified live tonight** | Film shows "machine-made summary, double-check". |
| In-call typed chat (messaging slot) | `chat.py`, `chat_translate.py`, `lib/chat/*`, `SidePanel.tsx` | screenshots from friend's verification (`screenshots/chat_2026-11-30`) | Real feature; web screenshot from a real two-browser test; **CloudFront site not redeployed with chat** (user chose: film locally) | Voice messages: **no code found on any branch at 22:01 IST**; slot is provisional. |
| Group call (3+ people) | router supports N listeners, room cap 8 | not captured | Not demonstrated in film | |

## Revision 2 (22:35–22:55 IST)
| Feature | Evidence | Notes |
|---|---|---|
| **Real APK on Android** | `captures/mobile/apk_emulator.mp4`: signed `Dubash-0.1.0.apk` installed on the Android emulator (API 37); Firebase test-number sign-in → Verified → language → permissions → home → interpreter started | Navigation sped up in the film (labelled). The Calls tab (shows a real contact) is cut. Interpreter didn't receive audio: the emulator had no host mic, so no Android translation is claimed |
| **Web call on Sarvam** | take 6 (`captures/web/take6`, `captures/multilingual-audio/take6`) | Engine set to Sarvam on camera. Accurate translations |
| **Live in-call chat** | `captures/web/chat1`: two browsers on the local build (`next dev`, port 3100) with the production translator; English → Tamil and Tamil → English with read receipts | The website on CloudFront doesn't have chat yet (not redeployed, at the user's request). Film plays chat at 2× (labelled) |
| Bhashini | Call settings on the live agent: "Bhashini key not set" | Shown in the architecture as integrated, with that label |
| Voice messages | none on any branch at 22:35 | not in film |
