# Dubash API (backend)

The call service behind the mobile app. It handles:
- **Accounts:** Firebase phone sign-in, then a profile with name and language
- **Contact matching:** the phone sends SHA-256 hashes of contact numbers, never the raw numbers
- **Ringing:** an FCM data message in the `expo-callkit-telecom` format
- **Call rooms:** LiveKit tokens that also dispatch the translator (`../translator`)

Node 24+ runs the TypeScript directly, so there's no build step. Storage is the built-in
`node:sqlite`. Everything here runs on free tiers.

## Run

```bash
pnpm install
cp .env.example .env.local   # Firebase service-account path + LiveKit keys
pnpm dev                     # http://0.0.0.0:8787
pnpm test                    # route tests, no network needed
```

The server starts without any config. `/health` shows what's missing, and the routes
that need Firebase or LiveKit return `503 … not configured`. For local testing without
Firebase, set `DEV_AUTH=1` and send `X-Dev-Uid` / `X-Dev-Phone` headers.

## Routes

| Route | Does |
|---|---|
| `GET /health` | `{ok, firebase, livekit}` |
| `GET /me`, `PUT /me {name, lang}` | read / save your profile |
| `PUT /me/push {token}` | register this phone's FCM token |
| `POST /contacts/match {hashes[]}` | which hashed contacts are on Dubash |
| `POST /calls {calleeUid, video}` | ring the callee, return your room token |
| `GET /calls/:id` | call status (`ringing`, `accepted`, `declined`, `missed`, `ended`) |
| `POST /calls/:id/accept`, `/decline`, `/end` | answer, reject or hang up |

A call that isn't answered within 30 s becomes `missed`. Declining, missing or ending a
call deletes the LiveKit room, so the other phone drops out right away. Hanging up while
the other phone is still ringing sends a `callEnded` push to stop the ring.

## Firebase setup (free Spark plan)

1. Create a project at console.firebase.google.com. No billing needed.
2. **Authentication → Sign-in method → Phone: enable.** Under *Phone numbers for
   testing*, add each tester's real number with a fixed 6-digit code. Free-plan
   projects can't send real SMS.
3. **Project settings → Service accounts → Generate new private key.** Save it as
   `backend/api/firebase-service-account.json` (gitignored).
4. Add an Android app with package `in.dubash.app` and download `google-services.json`
   into `mobile/`. That file is gitignored too.
