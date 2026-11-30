# Judging requirements and audit (Round 2 brief, docs/research/hackathon-round2-brief.txt)

| Requirement | Status |
|---|---|
| Voice-first core flow | ✅ The call itself is speech in, translated speech out (filmed live) |
| One end-to-end flow working | ✅ EN↔TA call on the live site, both directions, audio recorded |
| YouTube video ≤ 3:00 | Video is 180.0 s (at the limit). Upload as public or unlisted |
| Public GitHub repo | ❌ VirusHacks/dubash is PRIVATE (gh, 22:26 IST): make it public before submitting |
| `docker compose up` without keys | `docker compose config` parses; a full `up` was not run in this session |
| `.env.example`, no committed secrets | `.env.example` present at root and in translator; secrets kept in `.env.local` (gitignored). Not fully audited |
| Pitch deck PDF ≤ 30 pages / 10 MB | `Dubash_Final_Presentation.pdf` (2.5 MB) exists, untracked in git |
| Live link (bonus) | ✅ reachable; serves the build from before chat |
