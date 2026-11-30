# Mobile Calling App Implementation Plan

> Executed inline (user asked for no subagents). Spec: `docs/specs/2026-11-30-mobile-calling-app-design.md`.

**Goal:** Phone-number accounts, contact matching, ringing and translated calls on Android.

**Architecture:** `backend/api` (Node 26 + Hono + node:sqlite + firebase-admin + livekit-server-sdk) owns users, calls and pushes; `mobile/` (Expo SDK 58 dev build) signs in with Firebase Auth, rings via `expo-callkit-telecom`, and joins the same LiveKit rooms as `frontend/web`.

## Global Constraints

- Free only: Firebase Spark (Auth with test numbers, FCM), no Cloud Functions, local or EAS-free builds.
- Push wire format (expo-callkit-telecom 1.0.1, Android): FCM data `{messageType: "incomingCall", incomingCall: JSON(IncomingCallEvent)}` and `{messageType: "callEnded", callEnded: JSON({eventId, serverCallId, reason?})}`; every push has a unique `eventId`.
- Room name `call-<callId>`; participant identity = Firebase uid; attribute `lang`; translator agent name `gemini-translator`.
- Phone hash = SHA-256 hex of the E.164 number (default region IN).
- Ring timeout 30 s.

## Review Focus

- Callee declines or never answers → caller's screen leaves "Calling…" within ~1 s of the room being deleted.
- Caller hangs up while callee is still ringing → callee's ringing stops (callEnded push).
- Callee has no push token yet → `POST /calls` returns 409 `callee unreachable`, no dangling room.
- Contacts with odd formats (`098400 12345`, `+91 98400-12345`, `9840012345`) all hash the same.
- Backend started with no Firebase/LiveKit config → `/health` works; other routes 503, no crash.

## Tasks

1. **backend/api core** — `phone.ts` (normalize + hash), `db.ts` (users, calls), `auth.ts` (Firebase / DEV_AUTH), tests for phone + db.
2. **backend/api routes** — `app.ts` with injected `PushSender` + `RoomControl` + token minter; tests via `app.request()` for every route incl. Review Focus cases; `server.ts` wiring, `.env.example`, README.
3. **mobile scaffold** — Expo app, app.json plugins (expo-callkit-telecom, react-native-firebase app/auth, LiveKit expo plugin, webrtc, expo-contacts, expo-build-properties), languages.json copy (+ translator equality test), `lib/phone.ts` with node:test tests.
4. **mobile flows** — sign-in, profile, permissions, contacts (match + invite), API client.
5. **mobile calling** — outgoing/incoming via callkit, call screen with LiveKit (routing + captions + controls).
6. **Repo** — root README layout, CI job for backend/api tests, commit per task.
