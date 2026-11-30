"""Voice notes: audio handling (real encode/decode) and the chat flow with fake providers."""

from __future__ import annotations

import asyncio
import io
import json
import sys
from pathlib import Path

import av
import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import voice as voice_mod
from chat import ChatError, ChatService
from chat_translate import Detection, TranslationError, TranslationResult
from config import VOICE_MAX_UPLOAD_BYTES, VOICE_UPLOAD_TTL_SEC
from voice import (
    InvalidAudioError,
    Transcript,
    VoiceError,
    prepare,
    split_at_pauses,
    split_text,
    waveform,
)

RATE = 48000


def tone(seconds: float, rate: int = RATE, freq: float = 220.0, gaps: list[tuple[float, float]] | None = None) -> np.ndarray:
    t = np.arange(int(seconds * rate)) / rate
    x = 0.4 * np.sin(2 * np.pi * freq * t) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t))
    for a, b in gaps or []:
        x[int(a * rate) : int(b * rate)] = 0
    return (x * 32767).astype(np.int16)


def encode(pcm: np.ndarray, fmt: str, codec: str, rate: int = RATE) -> bytes:
    """Encode like a browser (WebM/Opus, MP4/AAC) or Android (MP4/AAC) recorder."""
    buf = io.BytesIO()
    with av.open(buf, "w", format=fmt) as out:
        stream = out.add_stream(codec, rate=rate, layout="mono")
        rs = av.AudioResampler(format="fltp" if codec == "aac" else "s16", layout="mono", rate=rate)
        frame = av.AudioFrame.from_ndarray(pcm.reshape(1, -1), format="s16", layout="mono")
        frame.sample_rate = rate
        for f in rs.resample(frame) + rs.resample(None):
            for p in stream.encode(f):
                out.mux(p)
        for p in stream.encode(None):
            out.mux(p)
    return buf.getvalue()


# --- audio handling ------------------------------------------------------------------


@pytest.mark.parametrize(("fmt", "codec"), [("webm", "libopus"), ("mp4", "aac"), ("ogg", "libopus")])
def test_prepare_decodes_what_browsers_and_android_record(fmt, codec):
    raw = encode(tone(3.0), fmt, codec)
    p = prepare(raw)
    assert 2900 <= p.clip.duration_ms <= 3100
    assert p.clip.mime == "audio/mpeg"
    assert p.clip.data[:3] == b"ID3" or p.clip.data[0] == 0xFF  # an MP3 stream
    assert len(p.clip.waveform) == 48 and max(p.clip.waveform) == 100
    assert p.pcm16k.dtype == np.int16 and abs(len(p.pcm16k) - 3 * 16000) < 1600
    # The normalised MP3 decodes back to the same length.
    again = prepare(p.clip.data)
    assert abs(again.clip.duration_ms - p.clip.duration_ms) < 120


def test_prepare_rejects_things_that_are_not_audio():
    with pytest.raises(InvalidAudioError):
        prepare(b"<script>alert(1)</script>" * 40)
    with pytest.raises(InvalidAudioError):
        prepare(b"")


def test_prepare_enforces_duration_limits(monkeypatch):
    with pytest.raises(InvalidAudioError, match="too short"):
        prepare(encode(tone(0.2), "webm", "libopus"))
    monkeypatch.setattr(voice_mod, "VOICE_MAX_MS", 2000)
    with pytest.raises(InvalidAudioError, match="up to 2 seconds"):
        prepare(encode(tone(5.0), "webm", "libopus"))


def test_waveform_follows_the_actual_loudness():
    pcm = np.concatenate([np.zeros(16000, np.int16), tone(1.0, 16000)])
    w = waveform(pcm, bars=10)
    assert w[:5] == [0, 0, 0, 0, 0]
    assert min(w[5:]) > 50
    assert waveform(np.zeros(1600, np.int16), bars=4) == [0, 0, 0, 0]


def test_long_audio_is_cut_at_pauses_not_mid_word():
    rate = 16000
    pcm = tone(70.0, rate, gaps=[(24.0, 24.6), (50.0, 50.5)])
    pieces = split_at_pauses(pcm, rate, max_sec=28.0)
    assert sum(len(p) for p in pieces) == len(pcm)
    assert all(len(p) <= 28 * rate for p in pieces)
    first_cut = len(pieces[0]) / rate
    assert 24.0 <= first_cut <= 24.6
    assert len(split_at_pauses(pcm[: 10 * rate], rate)) == 1


def test_split_text_keeps_sentences_whole():
    text = "पहला वाक्य है। " * 200
    parts = split_text(text, limit=500)
    assert all(len(p) <= 500 for p in parts)
    assert all(p.endswith("।") for p in parts)
    assert "".join(parts).replace(" ", "") == text.replace(" ", "")


# --- chat flow -----------------------------------------------------------------------


class FakeTransport:
    def __init__(self, humans: dict[str, str]) -> None:
        self.people = humans
        self.events: list[tuple[dict, list[str] | None]] = []
        self.streams: list[tuple[str, dict, bytes]] = []

    def humans(self):
        return dict(self.people)

    async def send(self, event, to):
        self.events.append((json.loads(json.dumps(event)), to))

    async def send_bytes(self, data, to, *, mime, attributes):
        self.streams.append((to, attributes, data))

    def of(self, kind):
        return [e for e, _ in self.events if e["type"] == kind]


class FakeTranslator:
    def __init__(self, fail: set[str] | None = None) -> None:
        self.fail = fail or set()
        self.calls: list[tuple[str, str, str | None]] = []

    async def resolve(self, text, declared):
        return Detection(declared, True, "Latn")

    async def translate(self, text, src, target):
        self.calls.append((text, target, src.lang))
        if target in self.fail:
            raise TranslationError("down")
        if src.lang is None or src.lang == target:
            return TranslationResult(text, "bypass", 0)
        return TranslationResult(f"[{target}] {text}", "sarvam", 3)

    async def aclose(self):
        pass


class FakeVoice:
    def __init__(self, transcript="I will pay 20,000 rupees on 5 December", lang="en", stt_fail=0, tts_fail=False, speakable=("ta", "hi", "en")):
        self.transcript, self.lang = transcript, lang
        self.stt_fail, self.tts_fail = stt_fail, tts_fail
        self.speakable = set(speakable)
        self.stt_calls = 0
        self.tts_calls: list[tuple[str, str]] = []
        self.gate: asyncio.Event | None = None

    available = True

    def can_synthesize(self, lang):
        return lang in self.speakable

    async def transcribe(self, pcm, declared):
        self.stt_calls += 1
        if self.gate:
            await self.gate.wait()
        if self.stt_fail:
            self.stt_fail -= 1
            raise VoiceError("stt down")
        return Transcript(self.transcript, self.lang if self.transcript else None, "sarvam", 5)

    async def synthesize(self, text, lang):
        self.tts_calls.append((text, lang))
        if self.tts_fail:
            raise VoiceError("tts down")
        return tone(1.5, 24000)

    async def aclose(self):
        pass


async def chunks(data: bytes, size: int = 15_000):
    for i in range(0, len(data), size):
        yield data[i : i + size]


RECORDING = encode(tone(2.0), "webm", "libopus")


def service(humans=None, voice=None, translator=None, clock=None):
    t = FakeTransport(humans or {"aarav": "en", "meena": "ta"})
    kw = {"clock": clock} if clock else {}
    v = voice if voice is not None else FakeVoice()
    return ChatService(t, translator or FakeTranslator(), voice=v, **kw), t, v


async def settle(svc):
    while svc._tasks or svc._io_tasks:
        await asyncio.gather(*list(svc._tasks), *list(svc._io_tasks))


async def upload(svc, who="aarav", cid="voice-0001", data=RECORDING, mime="audio/webm"):
    return await svc.receive_upload(who, {"clientId": cid}, mime, len(data), chunks(data))


def send(cid="voice-0001"):
    return json.dumps({"clientId": cid, "kind": "voice"})


async def test_voice_note_is_acked_before_transcription_then_translated_and_spoken():
    svc, t, v = service()
    v.gate = asyncio.Event()
    assert await upload(svc)
    ack = await svc.send("aarav", send())
    # Acknowledged while transcription is still blocked.
    assert ack["seq"] == 1 and not ack["duplicate"]
    first = t.of("message")[0]["message"]
    assert first["kind"] == "voice" and first["text"] == ""
    assert first["voice"]["transcriptStatus"] == "pending"
    assert 1900 <= first["voice"]["durationMs"] <= 2100 and len(first["voice"]["waveform"]) == 48
    assert first["translations"]["ta"] == {"status": "pending", "audioStatus": "pending"}
    v.gate.set()
    await settle(svc)

    transcribed = [e["message"] for e in t.of("message") if e["message"]["voice"]["transcriptStatus"] == "done"]
    assert transcribed and transcribed[-1]["text"] == "I will pay 20,000 rupees on 5 December"
    assert transcribed[-1]["lang"] == "en"
    assert v.stt_calls == 1  # shared by every target
    final = t.of("translation")[-1]["translation"]
    assert final["status"] == "done" and final["text"].startswith("[ta] I will pay")
    assert final["audioStatus"] == "done" and final["audio"]["synthetic"] is True
    assert final["audio"]["mime"] == "audio/mpeg" and 1400 <= final["audio"]["durationMs"] <= 1600
    # The translated text goes out before the speech is ready.
    statuses = [(e["translation"]["status"], e["translation"].get("audioStatus")) for e in t.of("translation")]
    assert ("done", "pending") in statuses and statuses[-1] == ("done", "done")
    assert v.tts_calls == [("[ta] I will pay 20,000 rupees on 5 December", "ta")]


async def test_same_language_voice_note_is_not_translated_or_resynthesized():
    svc, t, v = service({"aarav": "ta", "meena": "ta"}, voice=FakeVoice("நாளை வருகிறேன்", "ta"))
    await upload(svc)
    await svc.send("aarav", send())
    await settle(svc)
    assert v.tts_calls == []  # no translated speech: they hear the original
    tr = svc._messages[t.of("message")[0]["message"]["id"]].translations["ta"]
    assert tr.provider == "bypass" and tr.audio_status == "none" and tr.audio is None


async def test_voice_in_the_listeners_language_bypasses_translation():
    svc, t, v = service({"aarav": "en", "meena": "ta"}, voice=FakeVoice("நாளை வருகிறேன்", "ta"))
    await upload(svc)
    await svc.send("aarav", send())
    await settle(svc)
    final = t.of("translation")[-1]["translation"]
    assert final["provider"] == "bypass" and final["audioStatus"] == "none"
    assert v.tts_calls == []


async def test_language_without_a_voice_gets_text_and_the_original_audio():
    svc, t, _ = service({"aarav": "en", "meena": "as"}, voice=FakeVoice(speakable=("ta",)))
    await upload(svc)
    await svc.send("aarav", send())
    await settle(svc)
    final = t.of("translation")[-1]["translation"]
    assert final["status"] == "done" and final["audioStatus"] == "unavailable" and "audio" not in final


async def test_silence_is_reported_not_translated():
    svc, t, v = service(voice=FakeVoice(transcript=""))
    await upload(svc)
    await svc.send("aarav", send())
    await settle(svc)
    final = t.of("translation")[-1]["translation"]
    assert final["audioStatus"] == "none" and v.tts_calls == []


async def test_transcription_failure_keeps_the_recording_and_retry_recovers():
    svc, t, v = service(voice=FakeVoice(stt_fail=1))
    await upload(svc)
    ack = await svc.send("aarav", send())
    await settle(svc)
    msg = svc._messages[ack["id"]]
    assert msg.voice.transcript_status == "failed"
    assert v.stt_calls == 1  # one failure is shared, not re-attempted per listener
    assert msg.voice.original is not None  # never lose an accepted message
    failed = t.of("translation")[-1]["translation"]
    assert failed["status"] == "failed" and "make out" in failed["error"]
    # The original is still playable by the recipient.
    await svc.audio("meena", json.dumps({"id": ack["id"], "variant": "original", "request": "req-00001"}))
    await settle(svc)
    assert t.streams[-1][0] == "meena" and t.streams[-1][2] == msg.voice.original.data
    # Retry transcribes again and completes.
    assert (await svc.retranslate("meena", json.dumps({"id": ack["id"], "lang": "ta"})))["status"] == "pending"
    await settle(svc)
    assert msg.voice.transcript_status == "done" and msg.translations["ta"].audio_status == "done"


async def test_speech_failure_keeps_translated_text_and_can_be_retried():
    v = FakeVoice(tts_fail=True)
    svc, _t, _ = service(voice=v)
    await upload(svc)
    ack = await svc.send("aarav", send())
    await settle(svc)
    tr = svc._messages[ack["id"]].translations["ta"]
    assert tr.status == "done" and tr.text and tr.audio_status == "failed"
    v.tts_fail = False
    await svc.retranslate("meena", json.dumps({"id": ack["id"], "lang": "ta"}))
    await settle(svc)
    assert tr is not svc._messages[ack["id"]].translations["ta"]
    assert svc._messages[ack["id"]].translations["ta"].audio_status == "done"
    assert v.stt_calls == 1  # the transcript was reused


async def test_retried_send_is_idempotent_and_late_upload_is_dropped():
    svc, _t, _ = service()
    await upload(svc)
    a = await svc.send("aarav", send())
    b = await svc.send("aarav", send())  # lost ack, client retries
    assert a["id"] == b["id"] and b["duplicate"]
    assert not await upload(svc)  # a re-upload for an accepted message isn't kept
    await settle(svc)
    assert len(svc._messages) == 1


async def test_send_waits_briefly_for_an_upload_still_in_flight():
    svc, _, _ = service()
    task = asyncio.ensure_future(svc.send("aarav", send()))
    await asyncio.sleep(0.05)
    assert not task.done()
    await upload(svc)
    ack = await task
    assert ack["seq"] == 1
    await settle(svc)


async def test_send_without_upload_fails_clearly(monkeypatch):
    import chat as chat_mod

    monkeypatch.setattr(chat_mod, "VOICE_UPLOAD_WAIT_SEC", 0.05)
    svc, _, _ = service()
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", send())
    assert e.value.code == 410


async def test_invalid_audio_is_rejected_and_discarded():
    svc, _, _ = service()
    await upload(svc, data=b"\x00not audio" * 500)
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", send())
    assert e.value.code == 415
    assert svc._uploads == {}


async def test_uploads_are_only_kept_from_people_in_the_call_within_limits():
    svc, _, _ = service()
    assert not await upload(svc, who="stranger")
    assert not await upload(svc, cid="bad id!")
    assert not await upload(svc, mime="text/html")
    big = b"\x00" * (VOICE_MAX_UPLOAD_BYTES + 1)
    assert not await svc.receive_upload("aarav", {"clientId": "voice-big1"}, "audio/webm", None, chunks(big, 1 << 20))
    for i in range(3):
        assert await upload(svc, cid=f"voice-000{i}x")
    assert not await upload(svc, cid="voice-0009x")  # too many unsent uploads at once
    assert len(svc._uploads) == 3


async def test_orphaned_uploads_expire():
    now = [1000.0]
    svc, _, _ = service(clock=lambda: now[0])
    await upload(svc, cid="voice-orphan1")
    now[0] += VOICE_UPLOAD_TTL_SEC + 1
    await upload(svc, cid="voice-0002")  # any later upload sweeps
    assert ("aarav", "voice-orphan1") not in svc._uploads


async def test_audio_is_only_streamed_to_the_sender_and_recipients():
    svc, t, _ = service({"aarav": "en", "meena": "ta", "ravi": "ta"})
    await upload(svc)
    ack = await svc.send("aarav", send())
    await settle(svc)
    req = lambda v, r="req-00001": json.dumps({"id": ack["id"], "variant": v, "request": r})  # noqa: E731
    res = await svc.audio("meena", req("ta"))
    await settle(svc)
    assert res["mime"] == "audio/mpeg"
    to, attrs, data = t.streams[-1]
    assert to == "meena" and attrs == {"id": ack["id"], "variant": "ta", "request": "req-00001"}
    assert data == svc._messages[ack["id"]].translations["ta"].audio.data
    await svc.audio("aarav", req("original"))  # the sender can hear their own
    t.people["eve"] = "en"  # joined later and never synced: not a recipient
    with pytest.raises(ChatError) as e:
        await svc.audio("eve", req("original"))
    assert e.value.code == 403
    with pytest.raises(ChatError):
        await svc.audio("intruder", req("original"))
    with pytest.raises(ChatError) as e:
        await svc.audio("meena", req("gu"))
    assert e.value.code == 404
    with pytest.raises(ChatError):
        await svc.audio("meena", req("original", r="../../etc"))


async def test_late_joiner_gets_voice_note_translated_into_their_language():
    svc, t, v = service({"aarav": "en", "meena": "ta"})
    await upload(svc)
    ack = await svc.send("aarav", send())
    await settle(svc)
    t.people["suresh"] = "hi"
    await svc.sync("suresh", json.dumps({"after": 0}))
    await settle(svc)
    tr = svc._messages[ack["id"]].translations["hi"]
    assert tr.status == "done" and tr.audio_status == "done"
    assert v.stt_calls == 1


async def test_voice_and_text_interleave_in_send_order():
    svc, t, _ = service()
    await upload(svc)
    v = await svc.send("aarav", send())
    x = await svc.send("aarav", json.dumps({"clientId": "text-00001", "text": "and one more thing"}))
    await settle(svc)
    assert (v["seq"], x["seq"]) == (1, 2)
    synced = []
    t.events.clear()
    await svc.sync("meena", json.dumps({"after": 0}))
    synced = t.of("sync")[0]["messages"]
    assert [m.get("kind", "text") for m in synced] == ["voice", "text"]


async def test_voice_rate_limit():
    svc, _, _ = service()
    for i in range(8):
        await upload(svc, cid=f"voice-rl-{i:03d}")
        await svc.send("aarav", send(f"voice-rl-{i:03d}"))
        await settle(svc)
    await upload(svc, cid="voice-rl-999")
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", send("voice-rl-999"))
    assert e.value.code == 429


async def test_memory_budget_releases_oldest_audio(monkeypatch):
    import chat as chat_mod

    svc, _t, _ = service()
    await upload(svc, cid="voice-old-01")
    old = await svc.send("aarav", send("voice-old-01"))
    await settle(svc)
    used = svc._audio_bytes
    monkeypatch.setattr(chat_mod, "VOICE_MAX_STORE_BYTES", used + 10)
    await upload(svc, cid="voice-new-01")
    await svc.send("aarav", send("voice-new-01"))
    await settle(svc)
    m = svc._messages[old["id"]]
    assert m.voice.original is None and m.wire()["voice"]["expired"] is True
    assert m.translations["ta"].audio_status == "expired"
    with pytest.raises(ChatError) as e:
        await svc.audio("meena", json.dumps({"id": old["id"], "variant": "original", "request": "req-00002"}))
    assert e.value.code == 410


async def test_text_messages_are_unchanged_on_the_wire():
    svc, t, _ = service()
    await svc.send("aarav", json.dumps({"clientId": "text-00001", "text": "Hello"}))
    await settle(svc)
    m = t.of("message")[0]["message"]
    assert "kind" not in m and "voice" not in m
    assert "audioStatus" not in t.of("translation")[-1]["translation"]


async def test_voice_off_when_no_engine():
    t = FakeTransport({"aarav": "en", "meena": "ta"})
    svc = ChatService(t, FakeTranslator())
    assert not await svc.receive_upload("aarav", {"clientId": "voice-0001"}, "audio/webm", 10, chunks(b"x" * 10))
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", send())
    assert e.value.code == 501


def test_sentence_groups_keep_order_and_whole_sentences():
    from voice import sentence_groups

    text = "Hi. I will pay 20,000 rupees on 5 December. Please don't give the flat to anyone else. Thanks! நாளை வருகிறேன்। சரி."
    groups = sentence_groups(text, min_chars=30)
    assert " ".join(groups) == text
    assert all(g.rstrip()[-1] in ".!?।" for g in groups)
    assert groups[0].startswith("Hi. I will pay")  # a tiny sentence rides with the next
    assert sentence_groups("") == []
    assert sentence_groups("no punctuation at all") == ["no punctuation at all"]
