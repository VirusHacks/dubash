# Dubash: Your voice. Their language.

**Live-dubbed voice and video calls for India.** Each person speaks their own language and hears the other person in theirs, as a natural voice with live captions, during a normal call.

> Built for the **Scaler × Wispr Flow "India Runs on Voice"** hackathon · Theme: **Everyday Access for All**

**Live site:** <https://d1vw26x9q7xvj1.cloudfront.net> · **Android app:** [download the APK](https://github.com/VirusHacks/dubash/releases/latest/download/Dubash.apk) · **Demo video (3 min):** [watch on YouTube](https://www.youtube.com/watch?v=9jKtAO2stdU) · **Pitch deck:** [`Dubash_Final_Presentation.pdf`](Dubash_Final_Presentation.pdf)

[![Dubash demo video: a live English ↔ Tamil call](https://img.youtube.com/vi/9jKtAO2stdU/hqdefault.jpg)](https://www.youtube.com/watch?v=9jKtAO2stdU)

## Dubash in 60 seconds

**The problem.** A student who has just moved to Chennai and a Tamil-speaking landlord need to agree on rent and a deposit. Today they type into a translator, show each other the screen and wait. The same thing happens with migrant workers and employers, patients at clinics, and traders with suppliers.

**What Dubash does.** Voice is the whole interface. You pick one language, call someone, and talk. Dubash listens to each speaker, translates for each listener and speaks the translation in their language, with captions. Video is never touched.

**What works today (shown in the demo video):**

| | Status |
|---|---|
| Two-way voice translation in a live call (English ↔ Tamil, recorded on the live site) | ✅ working: Gemini Live streams while you speak; Sarvam translates after each sentence (~2.3–2.9 s, measured) |
| Browser guest joins from a link, no app and no account | ✅ live site |
| Android app (signed release APK): Firebase phone sign-in, language choice, voice and video calls, interpreter mode | ✅ built and running on Android |
| Live captions, plus in-call chat translated for each reader | ✅ (chat is in this repo; the live site gets it on the next deploy) |
| 22 Indian languages in the picker. Engines: Sarvam and Bhashini for Indian languages, Gemini Live for foreign languages | ✅ in code; English ↔ Tamil verified end to end |
| `docker compose up` starts the app with no keys (it shows "key not set") | ✅ |

**A real call, recorded on the live site.** Aarav speaks English and Meenakshi speaks Tamil. Each one's live captions (and translated voice) arrive in their own language:

| Aarav hears English | Meenakshi hears Tamil |
|---|---|
| ![Aarav's screen: Meenakshi's Tamil, captioned and voiced in English](docs/images/call-aarav-english.png) | ![Meenakshi's screen: Aarav's English, captioned and voiced in Tamil](docs/images/call-meenakshi-tamil.png) |

**Try it in one minute:** open the live site, start a call, copy the invite link into a second browser or phone, pick two different languages and unmute.

## What it looks like

**Android app (signed release APK, recorded on Android):**

| Welcome | Pick your language | Home | Interpreter |
|---|---|---|---|
| <img src="docs/images/android-sign-in.png" width="200" alt="Welcome and sign-in"> | <img src="docs/images/android-language.png" width="200" alt="Verified phone number and language picker"> | <img src="docs/images/android-home.png" width="200" alt="Home: voice call, video call, interpreter"> | <img src="docs/images/android-interpreter.png" width="200" alt="Interpreter mode setup"> |

**In-call chat:** each message is translated for every reader, and Meenakshi reads Aarav's English in Tamil:

<img src="docs/images/chat-meenakshi.png" width="720" alt="Chat panel showing English messages translated into Tamil">

1. **Sign in** on Android with your phone number (Firebase), or open an invite link in any browser. The guest needs no app and no account.
2. **Pick one language.** You speak it, and you hear everyone else in it.
3. **Talk.** Dubash translates each speaker for each listener, as a natural voice with live captions. Typed chat is translated for every reader too.
4. **Interpreter mode** (Android): one phone between two people, face to face.

## Repository layout

```
.
├── frontend/
│   └── web/              Browser video call — Next.js 16 + React 19 (UI and /api/token)
├── mobile/               WhatsApp-style calling app — Expo / React Native, Android first
├── backend/
│   ├── api/              Call service — Node + Hono: accounts, contact matching, ringing, rooms
│   └── translator/       Translator agent — Python, LiveKit Agents (Gemini · Bhashini · Sarvam)
├── docs/
│   ├── research/         Ideation doc, final architecture blueprint, hackathon brief
│   ├── specs/            Design docs
│   └── plans/            Implementation plans
├── deploy/aws/           CDK app: S3 + CloudFront web, Lambda + DynamoDB API (Mumbai)
├── presentation/         Pitch deck (PDF / PPTX) and its build workspace
├── video-production/     How the demo video was captured: scripts, evidence, latency notes
├── scripts/setup.sh      One-time setup for web + translator
└── package.json          Repo-root shortcuts (setup / dev / build / test)
```

Everything runs on free tiers: Firebase Spark (sign-in with test numbers, push), the
LiveKit Cloud free tier, local Android builds, and the free Sarvam and Bhashini credits.

## How it works

![Dubash architecture: video goes straight through LiveKit; each mic track goes to the translation worker, which runs one isolated session per direction on Sarvam, Bhashini or Gemini](docs/images/architecture-diagram.png)

**Keep video live. Translate audio independently.**

1. **Sign-in and ringing: Firebase.** Phone-number and Google sign-in, plus push notifications that ring the other phone.
2. **Website and call API: AWS (Mumbai).** CloudFront + S3 serve the website. Lambda + DynamoDB run the call API (accounts, contact matching, ringing, LiveKit room tokens). SSM holds server secrets.
3. **The call: LiveKit (WebRTC).** Everyone joins one room. Video goes straight from person to person, and no AI touches it.
4. **The translator agent** (`backend/translator`, Python, LiveKit Agents) subscribes only to microphone audio. For each *(speaker → listener language)* pair it opens one isolated session and publishes a translated track `tx:<speaker>:<lang>` plus captions on `lk.translation`. Each app plays the track for its own language. People who share a language hear each other directly.
5. **Engines.** Sarvam and Bhashini handle Indian languages and Indian voices. Gemini Live handles foreign languages and streams the translation while the person is still speaking.

![The same system as a 3D walkthrough, from the demo video](docs/images/architecture-3d.png)

```mermaid
flowchart LR
    A(["Aarav · English<br/>Android app"]) -- mic --> L["LiveKit room<br/>(WebRTC SFU)"]
    B(["Meenakshi · Tamil<br/>any browser"]) -- mic --> L
    A <-.->|video, untouched| B
    L -- mic tracks --> T["Translator agent<br/>one session per direction"]
    T <--> E["Sarvam · Bhashini · Gemini Live"]
    T -- "tx:aarav:ta + captions" --> L
    T -- "tx:meenakshi:en + captions" --> L
    L --> A
    L --> B
    F["Firebase<br/>sign-in · ringing"] -.-> A
    W["AWS<br/>website · call API · tokens"] -.-> A
    W -.-> B
```

### Translation engines

The **Engine** pill in the call header sets the mode for everyone in the call:

| Mode | What happens |
|---|---|
| **Auto** (default) | Gemini Live Translate for the languages it supports (Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Urdu, Nepali, Sindhi and world languages). **Bhashini** handles the ones Gemini doesn't (Odia, Assamese, Konkani, Maithili, Kashmiri, Manipuri, Bodo, Dogri, Santali, Sanskrit). Sarvam steps in if Bhashini has no key |
| **Bhashini** | Government of India ULCA pipeline: ASR → NMT → TTS in one call |
| **Sarvam** | Saaras v4 STT → sarvam-translate → Bulbul v3 TTS; strongest on Hinglish and Tanglish |

Bhashini and Sarvam translate one utterance at a time, after a ~0.6 s pause. If an
engine has no voice for a language, listeners get captions only. Any subset of
keys works, and missing ones show "… key not set" in the call header.

### In-call chat

Both people can also type during a call, each in their own language. The translator agent accepts
the message, acknowledges it at once and translates it for the other person (Sarvam text
translation, Gemini as fallback), with view-original, typing, delivery and read states. Chat runs
on LiveKit RPC and text streams inside the call, so there is no extra service, and messages are kept
in memory for the call only. Details: [`docs/specs/2026-11-30-in-call-chat.md`](docs/specs/2026-11-30-in-call-chat.md).

### Voice notes

The chat also takes voice notes. Tap the mic, speak in your language, and the other person hears
it in theirs: Sarvam transcribes it, translates the words and reads them out in a neutral voice
that is labelled "AI voice", with the transcript underneath. Your own recording and words are one
tap away. Your call mic pauses while a note records or plays, so notes never leak into live
dubbing. Recordings travel on LiveKit byte streams to the translator agent and stay in memory for
the call only. Details: [`docs/specs/2026-11-30-voice-notes.md`](docs/specs/2026-11-30-voice-notes.md).

## Run everything with Docker

```bash
docker compose up --build
```

No `.env` needed. This starts a local LiveKit server (dev keys), the web app on
<http://localhost:3000>, the call API on <http://localhost:8787/health> and the
translator. Without engine keys, calls still connect and the UI shows "key not
set". To translate, copy `.env.example` to `.env` and add `GEMINI_API_KEY`
and/or `SARVAM_API_KEY` (and optionally LiveKit Cloud or Firebase values).

Production (one server with HTTPS via Caddy) uses the overlay:
`docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`.

## Quick start (without Docker)

You need Node.js 20+ with [pnpm](https://pnpm.io/), Python 3.11+ with
[uv](https://docs.astral.sh/uv/), and a [LiveKit Cloud](https://cloud.livekit.io)
project (the free tier works).

```bash
pnpm run setup     # installs both halves, seeds the .env.local files
# fill in:
#   frontend/web/.env.local         LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET
#   backend/translator/.env.local   the same LiveKit values + any of
#                                   GEMINI_API_KEY, SARVAM_API_KEY,
#                                   BHASHINI_USER_ID, BHASHINI_API_KEY
pnpm run dev       # web on http://localhost:3000 + translator agent
pnpm test          # translator unit tests
```

Open <http://localhost:3000>, create a session, open the link in a second
browser, pick different languages and unmute.

Where to get keys:
- **Gemini:** [aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- **Sarvam:** [sarvam.ai/developers](https://sarvam.ai/developers)
- **Bhashini:** register at bhashini.gov.in/ulca, then My Profile → Generate

## Install the Android app

1. On an Android phone (Android 8 or newer), download **[Dubash.apk](https://github.com/VirusHacks/dubash/releases/latest/download/Dubash.apk)** from the [latest release](https://github.com/VirusHacks/dubash/releases/latest), or tap **Get the Android app** on the website.
2. Open the file. If Android asks, allow your browser to *install unknown apps*, then tap **Install**.
3. Sign in with Google, or with your phone number. Pick the language you speak, and call any contact who also has Dubash. Anyone without the app can join a call from an invite link in their browser.

The APK is a signed release build that talks to the live backend (AWS + LiveKit Cloud), so it works on any network.

## Mobile app

See [`mobile/README.md`](mobile/README.md) for the full setup: Firebase (free), Android
Studio, and running on your phone. The app talks to [`backend/api`](backend/api/README.md),
which you start with `cd backend/api && pnpm install && pnpm dev`.

## Deploy (live)

**Website:** <https://d1vw26x9q7xvj1.cloudfront.net>

Everything runs on always-free tiers:

| Part | Where | Free tier |
|---|---|---|
| Web (static export) | S3 + CloudFront | CloudFront 1 TB/month (S3 holds ~2 MB) |
| Call API | AWS Lambda (Function URL, Node 22, ARM) + DynamoDB | 1M requests/month; 25 GB + 25 RCU/WCU |
| Firebase key | SSM Parameter Store (SecureString) | Standard parameters |
| Translator agent | LiveKit Cloud agent hosting, `ap-south` (Mumbai) | 1,000 agent minutes/month (hard cap) |

Re-deploy:

```bash
bash deploy/aws/deploy.sh                  # web + API (CDK app in deploy/aws, Mumbai)
cd backend/translator && lk agent deploy   # translator on LiveKit Cloud
```

`deploy.sh` reads the LiveKit keys from `backend/translator/.env.local`, stores the
Firebase service account in SSM, builds the Lambda bundle and the static site,
then runs `cdk deploy`. Set `BUDGET_EMAIL=you@example.com` to add a $1/month cost
alert. Tear down with `cd deploy/aws && npx cdk destroy Dubash`.

For a single server instead, `docker-compose.prod.yml` + `deploy/Caddyfile` run the
same stack with automatic HTTPS.

## Credits

The browser call and the Gemini session started from LiveKit's MIT-licensed
[gemini-live-translate](https://github.com/livekit-examples/gemini-live-translate)
example (see [LICENSE](LICENSE)). Dubash adds the 22 Indian languages, the
Bhashini and Sarvam engines, engine switching and the Dubash product work.
