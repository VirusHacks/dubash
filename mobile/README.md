# Dubash mobile — WhatsApp-style translated calls (Android first)

An Expo / React Native app. You sign in with your phone number, see which contacts
are on Dubash, and call them. Their phone rings like a normal call, even when the
app is closed. Each of you hears the other in your own language, with captions,
dubbed by the same translator agent as the web app (`backend/translator`).

## How it fits together

```
mobile app ──(Firebase ID token)──► backend/api ──FCM push──► other phone rings
     │                                   │
     └──── LiveKit room call-<id> ◄──────┘  token + translator dispatch
                    ▲
          backend/translator joins and dubs both sides
```

| Piece | Library |
|---|---|
| Phone sign-in | `@react-native-firebase/auth` (free Spark plan, test phone numbers) |
| Ringing / system call UI | `expo-callkit-telecom` (Core-Telecom + full-screen intent, FCM data push) |
| Call media | `@livekit/react-native` + `@livekit/react-native-webrtc` |
| Contacts | `expo-contacts`. Numbers are normalised and SHA-256 hashed on the phone, never sent raw |
| Screens | Expo Router (`src/app`) |

## One-time setup (all free)

1. **Firebase:** follow the steps in [`backend/api/README.md`](../backend/api/README.md#firebase-setup-free-spark-plan).
   Put `google-services.json` in this folder. It's gitignored, and without it the app
   shows "Firebase not configured".
2. **Get the SHA-1 of your debug key into Firebase**, which phone auth on Android requires:
   after the first build, run `cd android && ./gradlew signingReport`. Add the SHA-1 under
   Firebase → Project settings → Your apps → Android app.
3. **Point the app at the API:** `cp .env.example .env`, then set `EXPO_PUBLIC_API_URL` to your
   Mac's LAN IP (`http://192.168.x.x:8787`). Your phone and Mac must be on the same Wi-Fi.
   A free tunnel such as `npx cloudflared tunnel --url http://localhost:8787` also works.
4. **Install the Android tooling:** [Android Studio](https://developer.android.com/studio)
   (free; it bundles the SDK and a compatible JDK). Then:
   ```bash
   export ANDROID_HOME="$HOME/Library/Android/sdk"
   export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
   ```
5. **Enable USB debugging on your phone** (Settings → About → tap Build number 7×, then
   Developer options → USB debugging) and plug it in.

## Run

```bash
npm install
npm run android        # builds the dev APK and installs it on the phone (first build ~10 min)
npm start              # later: just start Metro; JS changes reload instantly
```

You can't use Expo Go: ringing, WebRTC and Firebase are native code, so the app runs as a
development build.

To try a call you need **two phones** with the app installed. Both numbers must be in
Firebase test numbers and in each other's contacts. Run `backend/api` and
`backend/translator` against the same LiveKit project.

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run prebuild       # regenerates android/ from app.config.ts (gitignored)
```

## Where things are

```
index.ts                     entry: WebRTC globals + call handlers before any screen
app.config.ts                Expo config + native plugins (no google-services.json → Firebase off)
src/app/                     screens: index (gate), sign-in, profile, permissions, contacts, call/[id]
src/call/callController.ts   OS call UI ⇄ backend/api ⇄ call screen (incl. answer from killed app)
src/call/InCall.tsx          in-call UI: video, captions, mute/camera/speaker/language/end
src/call/useTranslationRouting.ts  native vs translated audio (ported from frontend/web)
src/lib/                     api client, Firebase guard, session, phone normalisation, languages
```
