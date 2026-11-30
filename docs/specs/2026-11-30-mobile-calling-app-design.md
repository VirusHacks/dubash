# Dubash Phase 2 — WhatsApp-style calling app (Android first)

Date: 2026-11-30 · Status: approved in conversation ("go on, start implementation")

## Intent

A Dubash user taps a contact and the other phone rings like a WhatsApp call — even
when the app is closed. Both join the same LiveKit room the browser uses, so the
existing translator (Gemini / Bhashini / Sarvam) dubs each side into the other's
language. Contacts without the app get a WhatsApp invite to the browser call.

## Goals

1. Phone-number sign-in (Firebase Auth), then profile: display name + "I speak and
   want to hear" language (the shared 22-Indian-language table).
2. In-app permission screen with a one-line reason each: contacts, microphone,
   camera, notifications, full-screen calls.
3. Contacts screen: "On Dubash" (matched by SHA-256 hash of E.164 numbers, never raw
   numbers) with voice/video call buttons, then "Invite" (WhatsApp share of a web
   call link).
4. Ringing: system incoming-call UI via `expo-callkit-telecom` (Core-Telecom +
   full-screen intent), delivered by FCM data message, works from a killed app.
   30 s unanswered → missed (caller sees "No answer").
5. In-call: remote video, self view, mute / camera / speaker / captions / end,
   language switch; translated audio routed exactly like `frontend/web`.

## Constraints

- **Free only.** Firebase Spark plan (Auth, FCM); no Cloud Functions, no Blaze, no paid
  SMS. Real sign-in on the free plan uses Firebase *test phone numbers* with fixed
  codes (add the team's real numbers there). Local Android builds (Android Studio,
  free) or EAS free tier. LiveKit Cloud free tier or self-hosted livekit-server.
- Separate top-level `mobile/` directory, not under `frontend/`.
- Android first; iOS later from the same code (no iOS work now).
- No raw contact numbers leave the phone; no call audio stored.

## Approaches (decided)

| | Option | Decision |
|---|---|---|
| App stack | React Native + Expo (dev build) vs native Kotlin vs Swift | **Expo** — user picked; Android first |
| Ringing | `expo-callkit-telecom` vs notifee + FCM vs callkeep | **expo-callkit-telecom** — maintained (Oct 2026), parses FCM natively from a killed app, built for LiveKit; notifee unmaintained since 2024 |
| Signalling/backend | Firebase Cloud Functions vs own service | **Own `backend/api`** — Cloud Functions need Blaze (card) |
| Storage | Firestore vs SQLite | **`node:sqlite`** (built into Node 26) — zero deps, works offline/in Docker |
| Decline/timeout to caller | extra push vs room deletion | **Server deletes the LiveKit room**; caller's app sees the disconnect reason |

## Design

### `backend/api` (Node 26, TypeScript run natively, Hono)

Auth: `Authorization: Bearer <Firebase ID token>` verified with firebase-admin.
`DEV_AUTH=1` additionally accepts `X-Dev-Uid` + `X-Dev-Phone` (tests / no Firebase).
Missing Firebase or LiveKit config → server still starts; affected routes return
503 `{error: "<thing> not configured"}`.

| Route | Does |
|---|---|
| `GET /health` | `{ok, firebase, livekit}` booleans |
| `PUT /me` `{name, lang}` | upsert user (uid, phone from token, phone_hash) |
| `PUT /me/push` `{token, type}` | store FCM token |
| `POST /contacts/match` `{hashes[]}` (≤ 2000) | users whose phone_hash is in the list (excluding self) → `{uid, name, lang, hash}` |
| `POST /calls` `{calleeUid, video}` | create call + room `call-<id>`; FCM `incomingCall` to callee; start 30 s timer → `{callId, room, url, token}` |
| `POST /calls/:id/accept` | callee only; status accepted → `{room, url, token}` |
| `POST /calls/:id/decline` | callee only; status declined; delete room |
| `POST /calls/:id/end` | either party; status ended; delete room; `callEnded` push to callee if still ringing |

Tokens: same grants and translator dispatch as `frontend/web/src/app/api/token`.
Participant identity = Firebase uid; name = profile name.

### `mobile/` (Expo SDK 58, expo-router, TypeScript)

- Screens: `sign-in` → `profile` → `permissions` → `(tabs)/contacts`; `call/[id]`.
- Incoming: `addCallAnsweredListener` → `POST accept` → connect → `fulfillIncomingCallConnected`; declined via system UI → `POST decline`.
- Outgoing: `POST /calls` → `startOutgoingCall` → connect room → when callee joins → `reportOutgoingCallConnected`; room deleted before join → "No answer"/"Declined".
- Language: participant attribute `lang` (same as web); routing hook ported from
  `useTranslationRouting.ts` (including native fallback); captions from
  `lk.translation`.
- Languages: third identical copy of `languages.json` (test enforces equality).

## Non-goals

Call history UI, group calls, chat, voice notes, iOS, PSTN calling, real SMS.

## Left to the builder

Visual styling, exact folder layout inside `mobile/src`, ringtone asset, error copy.
