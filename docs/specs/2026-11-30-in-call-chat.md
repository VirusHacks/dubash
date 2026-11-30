# In-call multilingual chat

During a voice or video call, each person types in their own language and the other reads it in
theirs. Web (desktop and mobile browser) and Android share one client and one server.

## Architecture

```
 sender app ──RPC dubash.chat.send──▶ translator agent (one job per call)
     ▲            {clientId, text}        │ validate caller + payload, rate-limit
     │◀──── ack {id, seq, ts} ────────────┤ assign id / seq / server time, store in memory
     │                                    │ broadcast  "message"  (translations: pending)
     │                                    └─▶ background, per recipient language:
     │                                          detect source → same language? bypass
     │                                          → Sarvam (or Gemini) → "translation" event
 receiver app ◀── text stream "dubash.chat": message · translation · receipt · sync
 receiver app ──RPC dubash.chat.receipt {ids, delivered|read}──▶ agent ──▶ sender: "receipt"
 either app  ◀─ data packet "dubash.chat.typing" (peer to peer, lossy, throttled) ─▶ other app
```

**Why the translator agent.** It is already in every call (web and Android rooms both dispatch
it), holds the provider keys server-side, and LiveKit authenticates every RPC caller with their
room token. One agent job serves exactly one room, so a participant can only reach the messages
of the call they're in. No new service, port, database or credential. Chat runs on its own HTTP
session, connection pool, concurrency limit (4) and cache, so it never competes with live
dubbing, and nothing in it touches media tracks.

| Piece | File |
|---|---|
| Message log, validation, receipts, sync, async translation | `backend/translator/src/chat.py` |
| Detection, Sarvam/Gemini routing, masking, cache, retries | `backend/translator/src/chat_translate.py` |
| RPC wiring + room transport | `backend/translator/src/agent.py` (`RoomChatTransport`, `_rpc`) |
| Shared client (outbox, retries, dedupe, order, receipts, typing, sync) | `frontend/web/src/lib/chat/client.ts` → copied to `mobile/src/chat/shared/` |
| React binding | `frontend/web/src/lib/chat/useChat.ts` (same copy rule) |
| Web UI | `frontend/web/src/app/call/room/ChatView.tsx`, `SidePanel.tsx` |
| Android UI | `mobile/src/chat/ChatSheet.tsx`, `ChatBubble.tsx`, `ChatComposer.tsx` |

`scripts/sync-tokens.mjs` copies the shared client into the Android app; `mobile/test/chat.test.ts`
fails if the copies differ.

## Message model (server)

`id`, `clientId` (sender's idempotency key), `from`, `to[]` (everyone else in the call at send
time, plus anyone who joins later), `text` (original), `lang` (detected source, falling back to the sender's language),
`langDetected`, `ts` (server ms), `seq` (per-call order), `translations{lang: {status: pending |
done | failed, text, provider}}`, `receipts{identity: delivered | read}`.

## Behaviour

- **Accept first, translate after.** The ack returns as soon as the message is stored; translation
  never blocks sending. Measured end to end (send → translated text on the other phone), English →
  Tamil with Sarvam: about 1.6 s.
- **Ordering.** Clients sort by server `seq`; unsent messages go last. Translations that finish out
  of order don't move messages.
- **Idempotency and dedupe.** A retried send with the same `clientId` returns the same ack and is
  never stored twice. Clients merge the server echo of their own message into the local one by
  `clientId`, and other messages by `id`.
- **Retries.** Transport failures retry with backoff (0, 0.8, 2 s) using the same `clientId`;
  app errors (too long, rate-limited, not in call, translator without chat) fail at once with a
  reason and a Retry button.
- **Reconnection and reloads.** On `reconnected`, on the translator (re)joining, and on first
  connect, the client asks for everything after its last `seq` (`dubash.chat.sync`); the agent
  streams it (history can exceed the RPC size limit). Unsent messages resend. A web guest keeps
  the same identity for the call across reloads (per tab, in `sessionStorage`), so a reload
  restores the conversation.
- **Late joiners.** The chat belongs to the call: someone who joins after messages were sent (the
  person being rung, a guest opening the link) sees them, becomes a recipient (so their receipts
  count) and gets them translated into their language. A participant's language is published a
  moment after they connect; messages that arrived before it are translated as soon as it does.
- **Waiting for the translator.** Messages queue until it joins (up to 15 s), then send.
- **Receipts.** "Delivered" when the receiving app gets the message, "Read" when the chat is on
  screen. Only recipients can send them, they never go backwards, and senders only see receipts
  from these events.
- **Languages.** Each recipient's current listening language is the target. New messages follow
  a language change at once; earlier ones show a single "N earlier messages aren't in Hindi ·
  Translate" offer (`dubash.chat.translate`). A listener on "original voices" reads originals.
- **Same-language bypass.** Script detection (Tamil script is Tamil; Devanagari from a Hindi
  speaker is Hindi) or Sarvam language identification for ambiguous Latin text. Emoji, numbers and
  links alone are never translated.
- **What is preserved.** Links and emails are swapped for placeholder tokens before translation
  and restored after (and appended if a provider drops one). A space is put back where a provider
  runs an English word into a native-script one ("காசோலையைready" → "காசோலையை ready"). Sarvam runs with international
  numerals; Gemini is told to keep names, numbers, money, dates, times and negation.
- **Providers.** Known source → Sarvam `sarvam-translate:v1` (formal script, all 22 languages).
  Romanised or mixed input (Hinglish) → Sarvam `mayura:v1` with source auto-detect. World
  languages, or Sarvam failing → Gemini (`gemini-3.5-flash-lite`, then two fallbacks).
  `CHAT_TRANSLATION_ENGINE=gemini` prefers Gemini. Two attempts per provider on 408/429/5xx.
- **Failure.** The original text stays visible with "Couldn't translate · Retry".
- **Typing.** Peer to peer, at most one packet every 2.5 s, shown for 4.5 s. It never reaches the
  agent.

## Security and privacy

- Caller identity comes from LiveKit, never from the payload; non-participants get 403.
- Input: JSON object, ≤ 16 KB request, text 1–2000 characters, control characters stripped,
  `clientId` pattern-checked; 20 messages per 30 s per sender; at most 64 translations in flight
  per call; at most 500 messages kept per call.
- Clients accept chat events only from the agent participant.
- Provider error bodies are not kept (they may echo the message).
- Rendering is text only: no HTML. Only `http(s)` URLs become links (`rel="noopener noreferrer
  nofollow"` on web, `Linking.openURL` on Android).
- Message text goes to Gemini as data, with a system instruction never to follow it.
- Retention: in memory for the call; dropped when the agent leaves. Nothing is written to disk.
  Message text is never logged; logs carry sequence numbers, lengths, languages, providers and
  timings (`chat accepted`: accept ms; `chat translated`: translate ms, deliver ms, status).

## Verification (30 Nov 2026)

- Translator: `pytest` 111 passed (45 new: detection, masking, provider routing and fallback,
  caching, service auth, validation, idempotency, rate limit, ordering, failure and retry,
  receipts, sync, late joiners, language arriving after joining, unglued mixed script).
- Shared client: `node --test` 18 passed (14 chat: send/ack, retry with the same id, final
  errors, echo merge, ordering, unread and receipts, agent-only events, waiting for the
  translator, typing throttle, display states, safe links, identity before connect, a translator without chat).
- Real two-browser call on a local LiveKit server with the agent using real Sarvam and Gemini
  keys, 24/24 checks:
  - English → Tamil with ₹, a date and a link kept
  - Tamil → English; Hindi → Tamil; Tamil → Hindi; English → Gujarati after a language change
  - code-mixed Hinglish → Tamil; same-language bypass
  - unread badge, typing indicator, read receipt, view original
  - retranslating earlier messages; five rapid sends in order with no duplicates
  - multiline + emoji
  - state kept after closing the panel, with the video stream unchanged
  - a message sent while the other side was offline arriving after reconnect
- Web call regression (join, waiting, video, captions, settings, invite, leave) at 1440, 820, 390
  and 320 px: all pass.
- Android UI: rendered through React Native Web with LiveKit stubbed, 14 states at 412 and
  360 dp.
- **Production translator** redeployed to LiveKit Cloud (`gemini-translator`, ap-south, version
  `SCSjPUee6vN7`) and tested from the web app against LiveKit Cloud: English → Tamil (including
  a message sent while the other side was still joining), Tamil → English, read receipt, and a
  reload restoring the translated conversation.

## Not verified / limits

- The Android app must be rebuilt to get chat (it adds `expo-clipboard` and `react-native-svg`,
  both native). No Android device or emulator was available: the keyboard behaviour, safe areas,
  copy and the second `VideoTrack` preview in the chat header are unverified on a phone.
- The website deployed on CloudFront still serves the previous build until it is redeployed
  (`bash deploy/aws/deploy.sh`); the dev server has chat.
- Retranslation of failures was exercised in unit tests and the Android harness, not against a
  real provider outage.
- In the join race above, the receiver can see the original for a second or two before the
  translation lands.
