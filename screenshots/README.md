# Dubash: screenshots of every screen

87 screenshots, captured 30 Nov 2026. Files are numbered in the order a user meets them.

## `web/`: the website (live site, d1vw26x9q7xvj1.cloudfront.net)

Captured from the deployed site in Chrome, at two sizes:

* `desktop/`: 1440 × 900, at 2× resolution
* `phone/`: 390 × 844 (iPhone width), at 3× resolution

| Folder | What's in it |
|---|---|
| `01_landing/` | `landing_01` … `landing_NN`: the landing page one screen at a time, top to bottom. `landing_full_page.png` is the whole page in one image |
| `02_call/` | The whole call flow: join screen (empty, filled, invite link copied), connecting, waiting alone, camera on, two people in a call (Aarav's view and Meenakshi's view), captions panel, invite copied, mic and camera on, other person left, back home, and the "Couldn't join the call" error |

The call screens are a **real call** on the live site between two browsers. The camera feeds are the two characters from the presentation (Aarav and Meenakshi). Mics stayed off, so the captions panel shows its empty state. The error screen was produced by failing the token request on purpose.

**Note:** at phone width (390 px), the live call room's header pills overlap the "Waiting for others" title. The captions panel also covers the call and its Close button sits off-screen. That is how the site renders today, not a capture problem.

## `mobile_app/`: the Android app (`code/dubash/mobile`)

Phone size 412 × 915 (Pixel-class), at 3× resolution.

| Folder | Screens |
|---|---|
| `01_sign_in/` | Google sign-in, tester phone number (empty and filled), verify code |
| `02_onboarding/` | "About you" (empty and filled), "Before your first call" permissions (not yet / allowed) |
| `03_home/` | Home, scrolled top to bottom |
| `04_calls/` | Calls list (recents, on Dubash, invite), search, new voice call picker, new video call picker, recents after calls |
| `05_voice_call/` | Ringing, connected, live captions, muted, "Hear Meenakshi in" language picker (and scrolled) |
| `06_video_call/` | FaceTime-style video with captions, self preview moved, their camera off, video ringing, video connected |
| `07_call_ended/` | "Writing a summary" overlay, "What you agreed" summary, call declined |
| `08_profile/` | Your profile (edit), language list scrolled |
| `09_interpreter/` | Interpreter setup, "They speak" picker, face-to-face mode (ready, captions, their turn) |
| `10_other_states/` | "Can't reach Dubash" error, contacts permission needed |

**How these were made:** there is no Android SDK or emulator on this Mac, so the app's own screen code runs through React Native Web in a phone-sized Chrome window. Every layout, font (Mukta), colour and string comes from the real source. Only the native services are replaced with sample data:
* Firebase sign-in
* LiveKit call media
* OS ringing
* phone contacts

The contacts, call history, captions and summary are sample data. Expect small differences from a real Android build:
* There's no Android status bar.
* The bottom tab labels sit slightly low.
* The incoming-call ringing screen comes from the Android system, not the app, so it isn't included.

## One PDF

`Dubash_Screens.pdf` holds all screens in one file: 41 A4 landscape pages with a cover, a header per section and a caption under each screenshot. Desktop shots are one per page, phone shots four per page. The `landing_full_page.png` images are left out because the numbered slices already cover them. Rebuild it with `python _capture_scripts/make_pdf.py` (needs reportlab and Pillow).

## Re-capturing

`_capture_scripts/` holds `web.js` and `mobile.js` (Playwright), the native-module stand-ins (`mobile-web-stubs/`) and the Metro config used for the mobile web build.
