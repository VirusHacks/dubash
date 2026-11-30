# Dubash — Your voice. Their language.

Live-dubbed video calls for India. Each person speaks their own language and
hears the other in theirs, with live captions. It replaces the "type into Google
Translate, show the screen, wait" loop that migrants, traders and clinics fall
back on today.

Built for the Scaler × Wispr Flow hackathon ("India Runs on Voice").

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
├── scripts/setup.sh      One-time setup for web + translator
└── package.json          Repo-root shortcuts (setup / dev / build / test)
```

Everything runs on free tiers: Firebase Spark (sign-in with test numbers, push), the
LiveKit Cloud free tier, local Android builds, and the free Sarvam and Bhashini credits.

## How it works

```mermaid
flowchart LR
    A(["Tenant<br/>English"]) -- mic --> T["<b>Translator agent</b><br/>backend/translator"]
    B(["Landlord<br/>Tamil"]) -- mic --> T
    T -- "tx:landlord:en + captions" --> A
    T -- "tx:tenant:ta + captions" --> B
```

Both people join the same LiveKit room from `frontend/web`, each tagged with their
language. The agent opens one translation session per (speaker → listener
language) pair and publishes a translated audio track `tx:<speaker>:<lang>` plus
captions on `lk.translation`. Each browser plays the track for its language.
Same-language pairs hear each other directly.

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
