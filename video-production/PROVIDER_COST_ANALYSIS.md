# Provider cost analysis (status: drivers only, no per-minute figure)

No current provider prices were researched or verified tonight (deadline), so the film shows **no per-minute number**.

Cost drivers, from the code's call pattern:
- **Gemini Live:** one streaming session per (speaker → listener language) pair, billed on audio in and out. With N people in K distinct languages, sessions ≈ N × (K − 1).
- **Sarvam / Bhashini:** per-utterance STT + translate + TTS calls (character- and second-based).
- **Chat:** text translation per message per recipient language (Sarvam first, Gemini fallback), cached.
- **LiveKit Cloud:** participant minutes plus agent minutes (free tier: 1,000 agent minutes/month, hard cap per README).
- **AWS:** CloudFront, S3, Lambda and DynamoDB on always-free tiers at prototype scale.

Risks: provider rate limits and preview-model availability (Gemini Live Translate is a preview model); the free-tier agent-minute cap. Mitigations in code: engine switching, per-pair routing, and a captions-only fallback when an engine has no voice.
