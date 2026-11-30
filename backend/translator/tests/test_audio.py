from __future__ import annotations

import io
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from audio import UtteranceSegmenter, pcm16_to_wav, wav_to_pcm24k

RATE = 16000


def _tone(sec: float, rate: int = RATE, amp: int = 6000) -> bytes:
    t = np.arange(int(sec * rate)) / rate
    return (np.sin(2 * np.pi * 220 * t) * amp).astype("<i2").tobytes()


def _silence(sec: float, rate: int = RATE) -> bytes:
    return np.zeros(int(sec * rate), dtype="<i2").tobytes()


def _feed_in_chunks(seg: UtteranceSegmenter, pcm: bytes, chunk: int = 320) -> list[bytes]:
    out: list[bytes] = []
    for i in range(0, len(pcm), chunk):
        out += seg.feed(pcm[i : i + chunk])
    return out


def test_wav_roundtrip_16k():
    pcm = _tone(0.5)
    wav = pcm16_to_wav(pcm, RATE)
    with wave.open(io.BytesIO(wav)) as w:
        assert w.getframerate() == RATE
        assert w.getnchannels() == 1
        assert w.readframes(w.getnframes()) == pcm


def test_wav_22050_resampled_to_24k():
    wav = pcm16_to_wav(_tone(1.0, rate=22050), 22050)
    out = wav_to_pcm24k(wav)
    assert abs(len(out) // 2 - 24000) <= 1


def test_wav_24k_passthrough():
    pcm = _tone(0.25, rate=24000)
    assert wav_to_pcm24k(pcm16_to_wav(pcm, 24000)) == pcm


def test_segmenter_one_utterance():
    seg = UtteranceSegmenter(RATE)
    utts = _feed_in_chunks(seg, _silence(0.5) + _tone(1.0) + _silence(1.0))
    assert len(utts) == 1
    dur = len(utts[0]) / 2 / RATE
    assert 1.1 <= dur <= 1.9, dur


def test_segmenter_force_cut_at_8s():
    seg = UtteranceSegmenter(RATE)
    utts = _feed_in_chunks(seg, _tone(10.0))
    assert len(utts) == 1
    assert abs(len(utts[0]) / 2 / RATE - 8.0) < 0.3


def test_segmenter_silence_only():
    seg = UtteranceSegmenter(RATE)
    assert _feed_in_chunks(seg, _silence(3.0)) == []


def test_segmenter_ignores_short_click():
    seg = UtteranceSegmenter(RATE)
    assert _feed_in_chunks(seg, _silence(0.5) + _tone(0.1) + _silence(1.0)) == []
