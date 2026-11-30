"""Audio frame plumbing for the translation agent."""

from __future__ import annotations

import io
import logging
import wave
from collections import deque
from collections.abc import AsyncIterator, Callable

import numpy as np
from livekit import rtc

from config import AUDIO_CHANNELS, GEMINI_INPUT_SAMPLE_RATE, GEMINI_OUTPUT_SAMPLE_RATE

logger = logging.getLogger("translator.audio")


async def iter_pcm_for_gemini(
    track: rtc.RemoteAudioTrack,
) -> AsyncIterator[bytes]:
    """Read PCM frames from a LiveKit track, downsample to 16 kHz mono,
    yield raw little-endian int16 bytes ready for Gemini Live input."""

    stream = rtc.AudioStream(
        track,
        sample_rate=GEMINI_INPUT_SAMPLE_RATE,
        num_channels=AUDIO_CHANNELS,
    )
    try:
        async for ev in stream:
            # ev.frame.data is array.array("h") of int16 samples
            yield bytes(ev.frame.data)
    finally:
        await stream.aclose()


def make_audio_source() -> rtc.AudioSource:
    """An AudioSource sized for Gemini's 24 kHz mono output."""
    return rtc.AudioSource(GEMINI_OUTPUT_SAMPLE_RATE, AUDIO_CHANNELS)


async def push_pcm_to_source(
    source: rtc.AudioSource,
    pcm_bytes: bytes,
) -> None:
    """Wrap a raw 24 kHz mono int16 PCM chunk in an AudioFrame and capture it."""
    import array

    samples = array.array("h")
    samples.frombytes(pcm_bytes)
    frame = rtc.AudioFrame(
        data=samples.tobytes(),
        sample_rate=GEMINI_OUTPUT_SAMPLE_RATE,
        num_channels=AUDIO_CHANNELS,
        samples_per_channel=len(samples),
    )
    try:
        await source.capture_frame(frame)
    except Exception as exc:
        # The source can be closed concurrently when the session tears down.
        if "closed" in str(exc).lower() or "invalidstate" in str(exc).lower():
            logger.debug("AudioSource closed mid-capture; dropping frame")
        else:
            raise


# --- Cascade-engine helpers (Bhashini / Sarvam) -------------------------------

CASCADE_OUTPUT_SAMPLE_RATE = GEMINI_OUTPUT_SAMPLE_RATE  # one AudioSource rate for all engines


def pcm16_to_wav(pcm: bytes, rate: int) -> bytes:
    """Wrap mono little-endian int16 PCM in a WAV container (in memory only)."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


def wav_to_pcm24k(wav: bytes) -> bytes:
    """Decode a 16-bit WAV, mix to mono and resample to the 24 kHz output rate."""
    with wave.open(io.BytesIO(wav)) as w:
        rate, channels, width = w.getframerate(), w.getnchannels(), w.getsampwidth()
        frames = w.readframes(w.getnframes())
    if width != 2:
        raise ValueError(f"unsupported WAV sample width {width}")
    samples = np.frombuffer(frames, dtype="<i2")
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1).astype("<i2")
    if rate == CASCADE_OUTPUT_SAMPLE_RATE:
        return samples.tobytes()
    n_out = round(len(samples) * CASCADE_OUTPUT_SAMPLE_RATE / rate)
    x_old = np.arange(len(samples))
    x_new = np.linspace(0, len(samples) - 1, n_out)
    return np.interp(x_new, x_old, samples).astype("<i2").tobytes()


async def push_pcm_chunked(
    source: rtc.AudioSource,
    pcm24k: bytes,
    *,
    is_closed: Callable[[], bool],
    chunk_ms: int = 20,
) -> None:
    """Feed a long 24 kHz utterance into the AudioSource in small frames so the
    source's internal queue paces playback instead of rejecting a huge frame."""
    step = CASCADE_OUTPUT_SAMPLE_RATE * chunk_ms // 1000 * 2
    for i in range(0, len(pcm24k), step):
        if is_closed():
            return
        await push_pcm_to_source(source, pcm24k[i : i + step])


class UtteranceSegmenter:
    """Energy-based voice activity segmentation for cascade engines.

    Feed 16-bit mono PCM of any chunk size; get back completed utterances.
    Speech starts after 3 voiced 20 ms windows (with 200 ms pre-roll) and ends
    after 600 ms of silence (trailing silence trimmed). Utterances shorter than
    300 ms are dropped as clicks; anything reaching 8 s is force-cut so captions
    keep flowing during long monologues.
    """

    WINDOW_MS = 20
    START_WINDOWS = 3
    END_SILENCE_MS = 600
    MIN_MS = 300
    MAX_MS = 8000
    PREROLL_MS = 200
    MIN_THRESHOLD = 400.0

    def __init__(self, rate: int = GEMINI_INPUT_SAMPLE_RATE) -> None:
        self._win_bytes = rate * self.WINDOW_MS // 1000 * 2
        self._pending = b""
        self._noise_floor = 100.0
        self._preroll: deque[bytes] = deque(maxlen=self.PREROLL_MS // self.WINDOW_MS)
        self._voiced_run = 0
        self._speaking = False
        self._utt: list[bytes] = []
        self._utt_voiced_len = 0  # windows up to and including the last voiced one
        self._silent_run = 0

    def feed(self, pcm: bytes) -> list[bytes]:
        self._pending += pcm
        out: list[bytes] = []
        while len(self._pending) >= self._win_bytes:
            win = self._pending[: self._win_bytes]
            self._pending = self._pending[self._win_bytes :]
            done = self._step(win)
            if done is not None:
                out.append(done)
        return out

    def _step(self, win: bytes) -> bytes | None:
        samples = np.frombuffer(win, dtype="<i2").astype(np.float64)
        rms = float(np.sqrt(np.mean(samples * samples))) if samples.size else 0.0
        voiced = rms > max(self.MIN_THRESHOLD, 3.0 * self._noise_floor)
        if not voiced:
            self._noise_floor = 0.95 * self._noise_floor + 0.05 * rms

        if not self._speaking:
            self._preroll.append(win)
            self._voiced_run = self._voiced_run + 1 if voiced else 0
            if self._voiced_run >= self.START_WINDOWS:
                self._speaking = True
                self._utt = list(self._preroll)
                self._utt_voiced_len = len(self._utt)
                self._silent_run = 0
                self._preroll.clear()
            return None

        self._utt.append(win)
        if voiced:
            self._silent_run = 0
            self._utt_voiced_len = len(self._utt)
        else:
            self._silent_run += 1

        if len(self._utt) * self.WINDOW_MS >= self.MAX_MS:
            utt = b"".join(self._utt)
            self._utt, self._utt_voiced_len, self._silent_run = [], 0, 0
            return utt  # stay in speaking state

        if self._silent_run * self.WINDOW_MS >= self.END_SILENCE_MS:
            kept = self._utt[: self._utt_voiced_len]
            self._speaking, self._voiced_run = False, 0
            self._utt, self._utt_voiced_len, self._silent_run = [], 0, 0
            if len(kept) * self.WINDOW_MS >= self.MIN_MS:
                return b"".join(kept)
        return None
