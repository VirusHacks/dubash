# Architecture as filmed (follows the code, not the blueprint PDF)

Participants (Android app or browser) → LiveKit room (WebRTC SFU, LiveKit Cloud ap-south) → translator agent (Python, LiveKit Agents; `AutoSubscribe.AUDIO_ONLY`, so video never reaches it) → per (speaker, target language) session on Gemini Live, Sarvam or Bhashini → the agent publishes `tx:<speaker>:<lang>` audio and `lk.translation` captions → each client plays the track for its own language. Same-language pairs hear each other directly. Sessions are torn down after a 10 s grace period. The web and call API run on AWS (S3 + CloudFront, Lambda + DynamoDB, SSM); the agent runs on LiveKit Cloud.

Not shown, because it isn't implemented or wasn't verified: the blueprint's semantic segmentation, adaptive buffering and latency targets.
