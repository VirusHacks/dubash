<!-- Slide number: 1 -->
![Two smartphones on a Dubash call, linked by a translated audio waveform (proposed UI)](Image 0)
WISPR FLOW × SCALER HACKATHON
Dubash
Your voice.
Their language.
A FaceTime-inspired video call with simultaneous speech-to-speech translation, built for multilingual India.
TEAM NAME
TEAM LEADER
THEME
Hustlrs
Vinay Vora
India Runs on Voice
Phone screens are proposed UI mockups

### Notes:
Dubash: "Your voice. Their language." A FaceTime-inspired video call for multilingual India, powered by simultaneous speech-to-speech translation.
Name: in old Madras, a dubash was the interpreter between traders and local people; the word means "two languages".
Team details are carried over from the team's previous hackathon submission. Confirm before submitting.
Theme reference: "India Runs on Voice" (as recorded in the team's ideation document; not official problem-statement wording).
Cover visual: proposed UI mockup generated for this presentation, not a shipped product screen.

<!-- Slide number: 2 -->
02   BRIEF ABOUT THE IDEA
Language should never end a conversation.
![3D diorama: a student and a Chennai landlord on a video call, linked by a translation layer](Image 0)
The moment
A landlord explains rent, deposit and move-in dates in Tamil. The student follows half of it. Nodding along is how people lose money.
Dubash translation layer
Speaks English · hears Tamil
What Dubash does
A FaceTime-style video call where each person speaks naturally and hears the other in their own language.
Built for
Speaks Tamil · hears English
Migrants & students
Small businesses
Clinics & offices
Families
First release: one-to-one browser video calls in English, Hindi and Tamil. The guest joins from a link, with no install.
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
02 / 11

### Notes:
Origin: one of the team was on a video call with a Tamil-speaking landlord in Chennai explaining rent, deposit and move-in date, and could only follow half of it.
Flow: the caller creates a room and shares a link. Both choose a language, grant mic and camera permission and consent to translation. Each sees the other live and hears translated speech in their own language.
Scope: the first release is one-to-one browser video calls, English to Hindi and Tamil, with no receiver installation. Native mobile apps, voice notes and phone-number calling are later extensions, not part of the first release.
Context (team ideation doc): India has 22 scheduled languages; Census 2011 counted roughly 450 million internal migrants.

<!-- Slide number: 3 -->
03   OPPORTUNITY — HOW IT DIFFERS · HOW IT SOLVES THE PROBLEM · USP
The problem isn't distance. It's understanding.
![WITHOUT DUBASH](Image 0)
![WITH DUBASH](Image 1)
WITHOUT DUBASH
WITH DUBASH
Half-understood terms
Juggling translators
Natural conversation
Live translated voice
Misheard numbers
Stop-start calls
Details confirmed
No install for guests
PROPOSED DIFFERENTIATORS
Indian-language first
Code-mixed speech
No receiver install
Locked numbers
Bilingual summaries
Consented voice
01
02
03
04
05
06
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
03 / 11

### Notes:
Today: people get by on half-understanding or by asking a friend to sit in. Live call translation exists on specific phones (Pixel, Galaxy, iPhone) and in meeting apps (Meet, Teams, Zoom), and several startups translate calls via links. In the team's November 2026 review, Tamil support and an India-specific design were the recurring gaps.
The differentiators are proposed, not verified market-exclusive claims: Indian-language-first design, code-mixed speech (Hinglish/Tanglish), guest joins from a browser link with no install, shared confirmation of amounts and dates, bilingual summaries, and consent-based voice characteristic preservation (exact vocal identity is not guaranteed).
Scenes are illustrative photography generated for this deck.

<!-- Slide number: 4 -->
04   FEATURES OFFERED BY THE SOLUTION
One conversation. Two languages. No barriers.
![Proposed Dubash live call interface on a smartphone](Image 0)
01
04
![Live translation](Image 1)
![Code-mixed speech](Image 4)
Live translation
Code-mixed speech
Simultaneous voice: hear them as they speak.
Designed for Hinglish and Tanglish.
02
05
![Critical details](Image 5)
![Two-way calling](Image 2)
Two-way calling
Critical details
Bidirectional: one session per direction.
Amounts and dates confirmed on both screens.
03
06
![Bilingual summary](Image 6)
![Speech polishing](Image 3)
Speech polishing
Bilingual summary
Wispr Flow-inspired: fillers go, intent stays.
Optional recap in each person's language.
PROPOSED UI MOCKUP
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
04 / 11

### Notes:
1 Simultaneous translation: translated speech begins while the speaker is still talking, where meaning permits.
2 Bidirectional: A to B and B to A are independent translation sessions running concurrently; mics are never mixed into one session.
3 Speech polishing (Wispr Flow-inspired): the controlled Sarvam path removes fillers and repetitions while preserving intent. It must not change commitments, negation or numbers. No Wispr API dependency is assumed.
4 Code-mixed speech: Hinglish and Tanglish are design targets to be validated in testing.
5 Critical-detail confirmation: amounts and dates detected in a parallel path appear on both screens for confirmation. They are post-playback checks and cannot retroactively prevent incorrect audio.
6 Bilingual summary: optional and opt-in, in each participant's language.
The phone screen is a proposed UI mockup.

<!-- Slide number: 5 -->
05   PROCESS FLOW DIAGRAM — ONE TRANSLATED CALL
From spoken words to shared understanding.
![Isometric scene: two callers, a media hub and a translation worker](Image 0)
English › Tamil
Original speech
Translated speech
05
07
01
02
03
06
08
04
Tamil › English
Create & share
Guest joins
Permissions & consent
Independent tracks
01
02
03
04
Room created, link shared
Opens link, picks a language
Mic, camera and AI consent
Separate track per person
Continuous streaming
Translation
Selective playback
Shared clarity
05
06
07
08
Mic audio streams to worker
Gemini or Sarvam, both ways
Only the listener hears it
Alerts and bilingual recap
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
05 / 11

### Notes:
End-to-end flow for one call:
01 Caller creates a room and shares an invite link.
02 Guest opens the link in a mobile browser and selects a language; no account or install.
03 Both grant mic and camera permission and consent to AI translation (disclosed before capture).
04 LiveKit establishes independent media tracks per participant; video is forwarded directly.
05 Each participant's original mic audio is streamed continuously to the translation worker.
06 Gemini Live Translate or the Sarvam pipeline translates that speech (one engine per session).
07 Translated audio is published as a separate track that only the intended listener subscribes to.
08 Optional: critical-detail alerts during the call and a bilingual summary after it.
Both directions run independently and at the same time. Translated output is never routed back into its own input (no worker loopback); browser echo cancellation applies; original audio is an explicit fallback.

<!-- Slide number: 6 -->
06   WIREFRAMES / MOCK DIAGRAMS — PROPOSED UI MOCKUPS
Translation should feel invisible.
JOIN IN THREE STEPS
IN THE CALL
CLARITY & RECORD
![Proposed UI mockup: Translated call](Image 3)
![Proposed UI mockup: Create or join](Image 0)
![Proposed UI mockup: Language](Image 1)
![Proposed UI mockup: Consent check](Image 2)
![Proposed UI mockup: Confirm amounts](Image 4)
![Proposed UI mockup: Call summary](Image 5)
01
02
03
04
05
06
Create or join
Language
Consent check
Translated call
Confirm amounts
Call summary
Start a call or open
an invite link
Pick what you speak
and hear
AI disclosure, mic
and camera preview
Full-screen video, live
translated voice
Shared check on
numbers and dates
Opt-in recap in
both languages
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
Concept screens generated for this proposal, not a shipped product
06 / 11

### Notes:
Proposed UI mockups, generated for this presentation; not screenshots of a working product.
Design reference: the team-supplied FaceTime-style calling concept, plus Apple's translucent glass control language.
Screens: 1 create or join a call; 2 language selection; 3 guest consent and device preview; 4 full-screen translated call with floating self-view, language pill, live waveform, original/translated audio toggle and discreet captions; 5 critical amount confirmation shown to both parties; 6 optional post-call bilingual summary.
Trust: translation disclosure before capture, optional captions, readable controls, confirmation cards for sensitive details.

<!-- Slide number: 7 -->
07   ARCHITECTURE DIAGRAM OF THE PROPOSED SOLUTION
Keep video live. Translate audio independently.
Video (no AI)
Original mic audio
Translated audio
Parallel intelligence
![Participant A phone](Image 0)
Python translation worker
ALTERNATIVE ENGINES · ONE PER SESSION
Session manager · provider layer
A›B and B›A sessions, isolated
Queues · echo · reconnect
![Gemini engine](Image 4)
Gemini Live Translate
Continuous audio in ›
native simultaneous
translated audio out
![LiveKit SFU](Image 2)
![Python translation worker](Image 3)
Participant A
mic tracks
OR
English · Next.js web app
Microphone + camera
Sarvam Flow
translated
![Sarvam pipeline](Image 5)
Saaras streaming STT ›
stable prefix › READ/WRITE ›
Sarvam Translate ›
Bulbul streaming TTS
![Participant B phone in a browser](Image 1)
LiveKit SFU · WebRTC
Forwards video directly
Isolates each mic track
Selective subscriptions
transcripts
Participant B
![Parallel intelligence](Image 6)
Parallel intelligence · off the audio path
![Trust](Image 7)
Infrastructure & trust
![Monitoring](Image 8)
Hindi or Tamil
Guest browser, no install
Amount & date extraction · validation
Confirmations to both screens · summary
Alerts cannot un-play audio already heard
Scoped tokens · consent
Server-side API keys
Metrics · minimal retention
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
07 / 11

### Notes:
Foundation: fork of the LiveKit "Gemini Live Translate" example (MIT licence), subject to setup, licence and hackathon reuse checks. Next.js is the application layer; a Python LiveKit Agents worker does translation.
Media: LiveKit SFU over WebRTC forwards video directly between participants, independent of AI. Each participant's original mic track is isolated and subscribed by the worker. Per-participant identities, track metadata, scoped room tokens and server-enforced subscription permissions where supported.
Orchestration: one translation session per direction (A to B, B to A) with bounded queues, playback management, reconnect handling and explicit original-audio fallback. Engines can be switched only at safe segment boundaries.
Provider contract: start(source, target, consent), pushAudio(frame), translatedAudio events, transcript events, status/error events, close().
Gemini path: the dedicated Gemini 3.5 Live Translate preview (model ID gemini-3.5-live-translate-preview, preview launch stage; Hindi and Tamil listed in Google's docs). Continuous audio in, translated audio out.
Sarvam path: Saaras streaming STT (realtime WebSocket, partial transcripts) > stable-prefix detection > adaptive READ/WRITE controller > Sarvam Translate (request/response per committed segment) > Bulbul streaming TTS (WebSocket). Sarvam does not provide a native continuous audio-to-audio API; this incremental pipeline is Dubash's own controller.
Gemini and Sarvam are alternatives per session, never sequential stages.
Translated audio is published only to the intended listener. Parallel intelligence (amounts, dates, summaries) runs off the latency-critical path and cannot undo audio already played.
Trust: server-side API credentials, consent management, minimal retention (no stored call audio by default), latency metrics per stage.

<!-- Slide number: 8 -->
08   TECHNOLOGIES TO BE USED IN THE SOLUTION
Two intelligence engines. One seamless experience.
![Exploded six-layer technology stack](Image 0)
Experience
01
![nextdotjs logo](Image 1)
![react logo](Image 2)
![typescript logo](Image 3)
![tailwindcss logo](Image 4)
Next.js · React · TypeScript · Tailwind CSS
Real-time communication
02
![livekit logo](Image 5)
![webrtc logo](Image 6)
LiveKit SFU · WebRTC media transport
Native speech translation
03
![googlegemini logo](Image 7)
Gemini Live Translate · gemini-3.5-live-translate-preview
Adaptive Indian-language intelligence
04
![sarvam logo](Image 8)
Saaras streaming STT · Sarvam Translate · Bulbul streaming TTS
Orchestration
05
![python logo](Image 9)
Python workers · persistent streaming connections · provider routing
Trust, deployment & observability
06
Scoped guest tokens · secrets · consent · latency monitoring · regional deployment
Only Gemini and Sarvam act as AI model providers. Built on the MIT-licensed LiveKit Gemini Live Translate example (fork, subject to reuse checks).
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
08 / 11

### Notes:
Experience: Next.js, React, TypeScript, Tailwind CSS (mobile web first).
Real-time: LiveKit SFU and WebRTC.
Gemini: Gemini 3.5 Live Translate preview (gemini-3.5-live-translate-preview). Confirm model ID, region and access before integrating.
Sarvam: Saaras realtime STT (saaras:v3-realtime / v4 candidates), Sarvam Translate (sarvam-translate:v1, request/response), Bulbul streaming TTS (bulbul:v3 / v4-flash candidates). Verify exact IDs and streaming contracts against current docs.
Orchestration: Python LiveKit Agents worker, persistent streaming connections, provider routing.
Managed APIs are the initial deployment choice. Self-hosting is considered only if profiling shows a measurable advantage.
Only Gemini and Sarvam act as AI model providers in Dubash. ChatGPT was used only to generate presentation imagery and is not part of the runtime.
Logos: Simple Icons (CC0) glyphs and Sarvam's brand asset, rendered monochrome.

<!-- Slide number: 9 -->
09   SIMULTANEOUS TRANSLATION & LOW-LATENCY INNOVATION
Translate meaning, not arbitrary word counts.
Traditional translation
Gemini Instant
A
Speak › finish › process › then hear
speaker finishes
Continuous mic audio
Native translation
Translated audio
![Source speech, 0 to 5 seconds](Image 0)
Source
![Translated speech](Image 1)
Translated
processing
Sarvam Flow
Dubash simultaneous translation
B
01
Streaming STT
Saaras partial transcripts
Speak › translate stable meaning › stream
02
Stable-prefix analysis
compare revisions
![Source speech, 0 to 5 seconds](Image 2)
Source
03
Adaptive READ/WRITE
commit stable meaning
![Translated speech](Image 3)
Translated
04
Incremental translation
translate with context
begins mid-sentence
05
Streaming TTS
Bulbul streaming audio
0s
1s
2s
3s
4s
5s
6s
7s
8s
Commits a segment once grammar and meaning are stable, not every two or three words.
Illustrative timing only: 5 s of speech, 1.5 s hypothetical processing. Not measured.
< 1 s
< 1.5 s
< 2.5 s
ENGINEERING TARGETS
PENDING BENCHMARK VALIDATION
first audio,
where possible
median
semantic lag
P95
semantic lag
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
09 / 11

### Notes:
Full-statement baseline: listen, wait for the statement to finish, translate, then play. The listener hears nothing until the speaker stops.
Simultaneous streaming: listen continuously, commit stable meaning, and play while speech continues.
Sarvam controller: consume partial transcript revisions; find a stable source prefix; translate with prior context; compare successive target hypotheses; commit only a stable, meaningful target segment; stream it to TTS. Never replay committed content.
Starting experiments: 20 ms media frames; 100-200 ms context evaluation comparing 2-3 transcript updates; 2-3 stable words minimum candidate, typically 3-7 words or a clause; hold incomplete amounts, dates, negation and commitments; small adaptive jitter buffer.
Benchmark plan: replay identical consented speech into each engine; capture receiver playback; measure first audio and semantic lag separately; compare full-statement, Wait-2, Wait-3, Wait-5 and adaptive Sarvam against native Gemini on Wi-Fi and Indian mobile networks.
No end-to-end performance has been measured for Dubash. All figures are engineering acceptance targets, not provider guarantees. The timeline is illustrative.

<!-- Slide number: 10 -->
10   IMPACT, COMMERCIAL MODEL & ESTIMATED IMPLEMENTATION COST
A more connected multilingual India.
![Migrants & students](Image 0)
![Small businesses](Image 1)
![Exporters & suppliers](Image 2)
![Clinics & offices](Image 3)
![Families](Image 4)
Migrants & students
Small businesses
Exporters & suppliers
Clinics & offices
Families
Landlords, local services
and employers
Prices, quantities and
delivery dates
Buyers and suppliers
across states
Access across languages,
confirmed details
Everyday calls across
regional languages
Commercial direction
PROJECTIONS · PLANNING ASSUMPTIONS, NOT TRACTION
YEAR-ONE EXIT
YEAR-TWO EXIT
Free entry point for individual users
Paid plans for traders, exporters, clinics
Usage or subscription model, to validate
10,000
100,000
users
users
Cost drivers: managed API minutes · media transport · worker compute. Self-hosting only if profiling proves an advantage.
~500K
~5M
translated min / month
translated min / month
DUBASH  ·  WISPR FLOW × SCALER HACKATHON
10 / 11

### Notes:
Who benefits: migrants and students (landlords, local services, employers); small businesses and traders (prices, quantities, delivery dates); exporters and suppliers; clinics and offices (with human confirmation of critical details); families and everyday users.
Commercial direction (hypothesis): free access for individuals as the entry point; paid plans for traders, exporters, brokers and organisations; usage-based or subscription pricing to be validated. No pricing, revenue or ROI is claimed.
Projections are planning assumptions from the ideation document, not traction: about 10,000 users and 500,000 translated minutes per month at the end of year one; about 100,000 users and 5 million minutes per month at the end of year two.
Implementation cost is qualitative for now: managed API usage (speech recognition, translation, synthesis, Gemini Live), media transport (LiveKit), worker compute, and future infrastructure only if profiling justifies self-hosting. The team plans to measure the real cost of a 10-minute call early.
Photography is illustrative and generated for this presentation.

<!-- Slide number: 11 -->
![Aarav and Meenakshi smiling on the same translated video call](Image 0)
11   HACKATHON ALIGNMENT
Why Dubash fits Wispr Flow
The world speaks differently.
We can still understand each other.
Wispr Flow turns natural, imperfect speech into clean, useful output. Dubash extends that voice-first principle across languages, and its controlled Sarvam path polishes speech while preserving intent. No Wispr API integration is assumed.
Dubash
Your voice. Their language.

### Notes:
Wispr Flow turns natural, imperfect speech into clean, useful text. Dubash applies the same voice-first idea to conversations between two languages: messy speech in, clear and respectful speech out in the listener's language.
The controlled Sarvam pathway allows explicit polishing (removing fillers and repetitions) while preserving intent, numbers, negation and commitments.
No official Wispr Flow API integration is assumed or implied.
Trust: AI translation is disclosed before capture, voice preservation needs explicit consent, no call audio is stored by default, and summaries are opt-in. Translations are not authoritative for medical or financial decisions.
