// Speaker notes: technical depth, caveats and sources that do not belong on the slide face.
module.exports = {
  s01: `Dubash: "Your voice. Their language." A FaceTime-inspired video call for multilingual India, powered by simultaneous speech-to-speech translation.
Name: in old Madras, a dubash was the interpreter between traders and local people; the word means "two languages".
Team details are carried over from the team's previous hackathon submission. Confirm before submitting.
Theme reference: "India Runs on Voice" (as recorded in the team's ideation document; not official problem-statement wording).
Cover visual: proposed UI mockup generated for this presentation, not a shipped product screen.`,

  s02: `Origin: one of the team was on a video call with a Tamil-speaking landlord in Chennai explaining rent, deposit and move-in date, and could only follow half of it.
Flow: the caller creates a room and shares a link. Both choose a language, grant mic and camera permission and consent to translation. Each sees the other live and hears translated speech in their own language.
Scope: the first release is one-to-one browser video calls, English to Hindi and Tamil, with no receiver installation. Native mobile apps, voice notes and phone-number calling are later extensions, not part of the first release.
Context (team ideation doc): India has 22 scheduled languages; Census 2011 counted roughly 450 million internal migrants.`,

  s03: `Today: people get by on half-understanding or by asking a friend to sit in. Live call translation exists on specific phones (Pixel, Galaxy, iPhone) and in meeting apps (Meet, Teams, Zoom), and several startups translate calls via links. In the team's November 2026 review, Tamil support and an India-specific design were the recurring gaps.
The differentiators are proposed, not verified market-exclusive claims: Indian-language-first design, code-mixed speech (Hinglish/Tanglish), guest joins from a browser link with no install, shared confirmation of amounts and dates, bilingual summaries, and consent-based voice characteristic preservation (exact vocal identity is not guaranteed).
Scenes are illustrative photography generated for this deck.`,

  s04: `1 Simultaneous translation: translated speech begins while the speaker is still talking, where meaning permits.
2 Bidirectional: A to B and B to A are independent translation sessions running concurrently; mics are never mixed into one session.
3 Speech polishing (Wispr Flow-inspired): the controlled Sarvam path removes fillers and repetitions while preserving intent. It must not change commitments, negation or numbers. No Wispr API dependency is assumed.
4 Code-mixed speech: Hinglish and Tanglish are design targets to be validated in testing.
5 Critical-detail confirmation: amounts and dates detected in a parallel path appear on both screens for confirmation. They are post-playback checks and cannot retroactively prevent incorrect audio.
6 Bilingual summary: optional and opt-in, in each participant's language.
The phone screen is a proposed UI mockup.`,

  s05: `End-to-end flow for one call:
01 Caller creates a room and shares an invite link.
02 Guest opens the link in a mobile browser and selects a language; no account or install.
03 Both grant mic and camera permission and consent to AI translation (disclosed before capture).
04 LiveKit establishes independent media tracks per participant; video is forwarded directly.
05 Each participant's original mic audio is streamed continuously to the translation worker.
06 Gemini Live Translate or the Sarvam pipeline translates that speech (one engine per session).
07 Translated audio is published as a separate track that only the intended listener subscribes to.
08 Optional: critical-detail alerts during the call and a bilingual summary after it.
Both directions run independently and at the same time. Translated output is never routed back into its own input (no worker loopback); browser echo cancellation applies; original audio is an explicit fallback.`,

  s06: `Proposed UI mockups, generated for this presentation; not screenshots of a working product.
Design reference: the team-supplied FaceTime-style calling concept, plus Apple's translucent glass control language.
Screens: 1 create or join a call; 2 language selection; 3 guest consent and device preview; 4 full-screen translated call with floating self-view, language pill, live waveform, original/translated audio toggle and discreet captions; 5 critical amount confirmation shown to both parties; 6 optional post-call bilingual summary.
Trust: translation disclosure before capture, optional captions, readable controls, confirmation cards for sensitive details.`,

  s07: `Foundation: fork of the LiveKit "Gemini Live Translate" example (MIT licence), subject to setup, licence and hackathon reuse checks. Next.js is the application layer; a Python LiveKit Agents worker does translation.
Media: LiveKit SFU over WebRTC forwards video directly between participants, independent of AI. Each participant's original mic track is isolated and subscribed by the worker. Per-participant identities, track metadata, scoped room tokens and server-enforced subscription permissions where supported.
Orchestration: one translation session per direction (A to B, B to A) with bounded queues, playback management, reconnect handling and explicit original-audio fallback. Engines can be switched only at safe segment boundaries.
Provider contract: start(source, target, consent), pushAudio(frame), translatedAudio events, transcript events, status/error events, close().
Gemini path: the dedicated Gemini 3.5 Live Translate preview (model ID gemini-3.5-live-translate-preview, preview launch stage; Hindi and Tamil listed in Google's docs). Continuous audio in, translated audio out.
Sarvam path: Saaras streaming STT (realtime WebSocket, partial transcripts) > stable-prefix detection > adaptive READ/WRITE controller > Sarvam Translate (request/response per committed segment) > Bulbul streaming TTS (WebSocket). Sarvam does not provide a native continuous audio-to-audio API; this incremental pipeline is Dubash's own controller.
Gemini and Sarvam are alternatives per session, never sequential stages.
Translated audio is published only to the intended listener. Parallel intelligence (amounts, dates, summaries) runs off the latency-critical path and cannot undo audio already played.
Trust: server-side API credentials, consent management, minimal retention (no stored call audio by default), latency metrics per stage.`,

  s08: `Experience: Next.js, React, TypeScript, Tailwind CSS (mobile web first).
Real-time: LiveKit SFU and WebRTC.
Gemini: Gemini 3.5 Live Translate preview (gemini-3.5-live-translate-preview). Confirm model ID, region and access before integrating.
Sarvam: Saaras realtime STT (saaras:v3-realtime / v4 candidates), Sarvam Translate (sarvam-translate:v1, request/response), Bulbul streaming TTS (bulbul:v3 / v4-flash candidates). Verify exact IDs and streaming contracts against current docs.
Orchestration: Python LiveKit Agents worker, persistent streaming connections, provider routing.
Managed APIs are the initial deployment choice. Self-hosting is considered only if profiling shows a measurable advantage.
Only Gemini and Sarvam act as AI model providers in Dubash. ChatGPT was used only to generate presentation imagery and is not part of the runtime.
Logos: Simple Icons (CC0) glyphs and Sarvam's brand asset, rendered monochrome.`,

  s09: `Full-statement baseline: listen, wait for the statement to finish, translate, then play. The listener hears nothing until the speaker stops.
Simultaneous streaming: listen continuously, commit stable meaning, and play while speech continues.
Sarvam controller: consume partial transcript revisions; find a stable source prefix; translate with prior context; compare successive target hypotheses; commit only a stable, meaningful target segment; stream it to TTS. Never replay committed content.
Starting experiments: 20 ms media frames; 100-200 ms context evaluation comparing 2-3 transcript updates; 2-3 stable words minimum candidate, typically 3-7 words or a clause; hold incomplete amounts, dates, negation and commitments; small adaptive jitter buffer.
Benchmark plan: replay identical consented speech into each engine; capture receiver playback; measure first audio and semantic lag separately; compare full-statement, Wait-2, Wait-3, Wait-5 and adaptive Sarvam against native Gemini on Wi-Fi and Indian mobile networks.
No end-to-end performance has been measured for Dubash. All figures are engineering acceptance targets, not provider guarantees. The timeline is illustrative.`,

  s10: `Who benefits: migrants and students (landlords, local services, employers); small businesses and traders (prices, quantities, delivery dates); exporters and suppliers; clinics and offices (with human confirmation of critical details); families and everyday users.
Commercial direction (hypothesis): free access for individuals as the entry point; paid plans for traders, exporters, brokers and organisations; usage-based or subscription pricing to be validated. No pricing, revenue or ROI is claimed.
Projections are planning assumptions from the ideation document, not traction: about 10,000 users and 500,000 translated minutes per month at the end of year one; about 100,000 users and 5 million minutes per month at the end of year two.
Implementation cost is qualitative for now: managed API usage (speech recognition, translation, synthesis, Gemini Live), media transport (LiveKit), worker compute, and future infrastructure only if profiling justifies self-hosting. The team plans to measure the real cost of a 10-minute call early.
Photography is illustrative and generated for this presentation.`,

  s11: `Wispr Flow turns natural, imperfect speech into clean, useful text. Dubash applies the same voice-first idea to conversations between two languages: messy speech in, clear and respectful speech out in the listener's language.
The controlled Sarvam pathway allows explicit polishing (removing fillers and repetitions) while preserving intent, numbers, negation and commitments.
No official Wispr Flow API integration is assumed or implied.
Trust: AI translation is disclosed before capture, voice preservation needs explicit consent, no call audio is stored by default, and summaries are opt-in. Translations are not authoritative for medical or financial decisions.`,
};
