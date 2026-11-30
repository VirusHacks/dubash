# Claims in the film and their sources

| Claim | Source |
|---|---|
| India has 22 scheduled languages | Eighth Schedule, Constitution of India |
| Real call on the live website; audio unedited in timing | captures/*/take5, scripts/drive_call.js, scripts/recorder.py, scripts/mix.py |
| 2.4–4.1 s to first translated audio | LATENCY_EVIDENCE.md (n = 4, one call) |
| Gemini Live default; Sarvam and Bhashini as alternate engines | backend/translator/src/engines/select.py, router.py, README |
| Video never sent to the translator | agent.py `AutoSubscribe.AUDIO_ONLY` |
| Up to 8 people per call | frontend token route `MAX_PARTICIPANTS = 8` |
| Interpreter mode, bilingual summary | commits 267aca9, 66af4bc; mobile screens (sample data, labelled) |
| Chat keeps ₹, dates and links | docs/specs/2026-11-30-in-call-chat.md verification list |
| AWS: CloudFront + S3, Lambda + DynamoDB, SSM; LiveKit Cloud agent in Mumbai | README "Deploy (live)", deploy/aws |
| Free tiers today, LiveKit 1,000 agent min/month | README |
| Speaker voices are synthesized stand-ins; cameras are stand-in images | disclosed on screen during the exchange |
