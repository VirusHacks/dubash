# Dubash web (frontend)

The browser side of Dubash: the landing page, the pre-call screen (name and
language) and the in-call UI. It also has one small server route, `/api/token`,
which mints LiveKit tokens and dispatches the translator agent
(`../../backend/translator`) into the room.

For the project overview, see the [root README](../../README.md).

## Run

```bash
pnpm install
cp .env.example .env.local     # LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET
pnpm run dev                   # web + translator agent together
pnpm run dev:web               # web only
```

## Where things are

```
src/
├── app/
│   ├── page.tsx                      Landing
│   ├── api/token/route.ts            Mints token + dispatches the translator agent
│   └── session/[id]/
│       ├── page.tsx                  Pre-call screen (name + language)
│       └── room/
│           ├── RoomClient.tsx        Connects to the LiveKit room
│           ├── InCall.tsx            Call layout: header, video stage, controls
│           ├── LanguagePill.tsx      Listening-language switcher
│           ├── LanguageOptions.tsx   Grouped language <option>s (Indian first)
│           ├── EnginePill.tsx        Room-wide engine switch (Auto / Bhashini / Sarvam)
│           ├── useDubashEngine.ts    Reads/sets the engine via participant attributes
│           ├── useTranslationRouting.ts  Native vs translated audio per speaker
│           ├── CaptionsSidebar.tsx   Live captions in the listener's language
│           └── VideoGrid.tsx, ParticipantTile.tsx, SelfView.tsx, ControlBar.tsx
└── lib/
    ├── languages.json                Language table (identical copy in backend/translator/src)
    ├── languages.ts                  Typed access to the table
    └── config.ts                     Caps and attribute keys shared with the agent
```

## Configuration

| Setting | Default | Where |
|---|---|---|
| Max participants per room | 8 | `MAX_PARTICIPANTS` (`src/lib/config.ts` + token route) |
| Session TTL | 4h | token route `ttl` |
| Empty-room timeout | 60s | token route |

## Deploy

Any Next.js host (Vercel needs no extra config), or the included `Dockerfile`
(standalone output). Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.
