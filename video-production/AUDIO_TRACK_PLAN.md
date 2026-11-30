# Audio

Three stems in `hyperframes-project/assets/`, built by `scripts/mix.py` (48 kHz stereo):
- **narration.wav:** TTS lines at fixed times (each normalized to −19 dBFS RMS).
- **call.wav:** the real room audio for 64.5–112.5 s. Speaker mics are at −21 dB and panned to their own side (Aarav left, Meenakshi right); the Dubash translated tracks are at −18 dB on the listener's side. A source voice is lowered by 55 % only while its translation overlaps it. Timing is untouched.
- **music.wav:** a synthesized ambient pad, ducked by 62 % under narration, kept at 12 % during the real call, and swelling at the end.
