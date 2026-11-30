"""Constants for the translation agent."""

from __future__ import annotations

# --- Gemini Live ---

GEMINI_MODEL = "gemini-3.5-live-translate-preview"

# Gemini Live API audio formats.
GEMINI_INPUT_SAMPLE_RATE = 16000  # Gemini expects 16kHz mono PCM in
GEMINI_OUTPUT_SAMPLE_RATE = 24000  # Gemini emits 24kHz mono PCM out
AUDIO_CHANNELS = 1

# --- LiveKit ---

# Track attribute keys for translator-published tracks.
TRACK_ATTR_KIND = "kind"
TRACK_ATTR_SOURCE_IDENTITY = "source_identity"
TRACK_ATTR_TARGET_LANG = "target_lang"

# Marker value for the `kind` attribute on translator tracks.
TRANSLATION_TRACK_KIND = "translation"

# Participant attribute carrying each participant's chosen language.
PARTICIPANT_LANG_ATTR = "lang"

# Sentinel meaning "no translation, native passthrough."
NATIVE_LANG = "none"

# --- Router behavior ---

# Debounce window for room state changes before reconciling sessions.
RECONCILE_DEBOUNCE_SEC = 0.25

# How long to keep a session warm after its last demand disappears
# (speaker mutes, or the last listener for a target language leaves).
SESSION_GRACE_SEC = 10.0

# --- Gemini connection ---

# Exponential backoff schedule for reconnecting a failed Gemini session.
GEMINI_RECONNECT_BACKOFF_SEC = [0.5, 1.0, 2.0, 4.0, 8.0, 16.0, 30.0]
GEMINI_MAX_FAILURES_BEFORE_LONG_BACKOFF = 5

# --- Dubash engines ---

# Participant attribute a user sets to switch the room's engine mode
# ("auto" | "bhashini" | "sarvam"); the agent republishes the effective mode
# under the same key on itself, plus the list of engines missing API keys.
ENGINE_ATTR = "dubash.engine"
MISSING_KEYS_ATTR = "dubash.missing_keys"

# Face-to-face mode: one phone, two people. The phone's participant sets this to
# the language of the person across the table, so the router treats it as an
# extra listener and translates the phone's own speech into it.
F2F_LANG_ATTR = "dubash.f2f_lang"

# Pending utterances per cascade session before the oldest is dropped.
CASCADE_QUEUE_MAX = 3

# --- End-of-call summary ---

# Gemini text models for the bilingual summary, tried in order: the free tier
# often answers 503 "high demand" for one model while another is fine.
SUMMARY_MODELS = ("gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.5-flash-lite")
# LiveKit RPC method the app calls on the agent when someone hangs up, and the
# text-stream topic the agent uses to send the summary to everyone in the call.
SUMMARY_RPC = "dubash.summary"
SUMMARY_TOPIC = "dubash.summary"

# --- In-call chat ---------------------------------------------------------------
# Clients call these RPC methods on the agent; the agent pushes events to clients
# on the CHAT_TOPIC text stream (message, translation, receipt, sync). Typing
# indicators go peer to peer on CHAT_TYPING_TOPIC and never reach the agent.
# Mirrors frontend/web/src/lib/chat/protocol.ts.
CHAT_SEND_RPC = "dubash.chat.send"
CHAT_SYNC_RPC = "dubash.chat.sync"
CHAT_RECEIPT_RPC = "dubash.chat.receipt"
CHAT_TRANSLATE_RPC = "dubash.chat.translate"
CHAT_TOPIC = "dubash.chat"
CHAT_TYPING_TOPIC = "dubash.chat.typing"

CHAT_MAX_CHARS = 2000  # sarvam-translate:v1's limit; also keeps RPC payloads small
CHAT_MAX_MESSAGES = 500  # per call, kept in memory only for the call's lifetime
CHAT_RATE_LIMIT = (20, 30.0)  # messages per sender per window (seconds)
CHAT_MAX_PENDING_TRANSLATIONS = 64  # per call; beyond this, translations fail fast with "busy"
# Gemini text models for chat, fastest first. gemini-2.5-flash is retired on 1 Dec 2026.
CHAT_GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest")

# --- Voice notes (in-call chat) --------------------------------------------------
# Recordings go client -> agent on a byte stream (CHAT_UPLOAD_TOPIC), then the
# client sends the message over CHAT_SEND_RPC with kind "voice". Audio is fetched
# on demand: CHAT_AUDIO_RPC checks the caller may hear it and streams it back to
# them alone on CHAT_AUDIO_TOPIC. Mirrors frontend/web/src/lib/chat/client.ts.
CHAT_AUDIO_RPC = "dubash.chat.audio"
CHAT_UPLOAD_TOPIC = "dubash.chat.voice"
CHAT_AUDIO_TOPIC = "dubash.chat.audio"

VOICE_MIN_MS = 500
VOICE_MAX_MS = 120_000  # two minutes, like a long WhatsApp note; split for STT
VOICE_MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # 2 min of Opus/AAC is ~1-2 MB
VOICE_UPLOAD_TTL_SEC = 120.0  # an upload whose message never arrives is dropped
VOICE_UPLOAD_WAIT_SEC = 10.0  # send may arrive a moment before its upload finishes
VOICE_MAX_PENDING_UPLOADS = 3  # per sender
VOICE_RATE_LIMIT = (8, 60.0)  # voice notes per sender per window (seconds)
VOICE_MAX_STORE_BYTES = 96 * 1024 * 1024  # per call; oldest audio is released beyond this
VOICE_WAVEFORM_BARS = 48
# Neutral Bulbul v3 voice for translated speech (no voice cloning). Configurable.
import os as _os  # noqa: E402

VOICE_TTS_SPEAKER = _os.environ.get("CHAT_VOICE_SPEAKER", "shubh")
