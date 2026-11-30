from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from engines.base import CascadeResult, ProviderError
from engines.cascade import CascadeSession


class FakeProvider:
    name = "fake"

    def __init__(self, results):
        self._results = list(results)

    async def process(self, pcm16k, src, tgt):
        r = self._results.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


def _room():
    room = MagicMock()
    writer = MagicMock()
    writer.write = AsyncMock()
    writer.aclose = AsyncMock()
    room.local_participant.stream_text = AsyncMock(return_value=writer)
    return room, writer


def _session(provider, room, target="en"):
    s = CascadeSession(
        room=room,
        speaker_identity="alice",
        speaker_track=MagicMock(),
        speaker_lang="ta",
        target_lang=target,
        provider=provider,
    )
    s._audio_source = MagicMock()
    s._audio_source.capture_frame = AsyncMock()
    return s


def _captions(room, writer):
    attrs = [c.kwargs["attributes"] for c in room.local_participant.stream_text.call_args_list]
    texts = [c.args[0] for c in writer.write.call_args_list]
    return attrs, texts


async def test_provider_error_is_swallowed():
    room, _ = _room()
    s = _session(FakeProvider([ProviderError("boom", status=500)]), room)
    await s._handle(b"\x00" * 3200)
    assert room.local_participant.stream_text.call_count == 0


async def test_result_publishes_final_caption_and_audio():
    room, writer = _room()
    s = _session(FakeProvider([CascadeResult("வணக்கம்", "Hello", b"\x01\x00" * 4800)]), room)
    await s._handle(b"\x00" * 3200)
    attrs, texts = _captions(room, writer)
    assert texts == ["Hello"]
    assert attrs[0] == {"target_lang": "en", "source_identity": "alice", "final": "true"}
    assert s._audio_source.capture_frame.await_count == 10  # 200 ms in 20 ms frames


async def test_captions_only_notice_once():
    room, writer = _room()
    s = _session(
        FakeProvider([CascadeResult("a", "b", None), CascadeResult("c", "d", None)]),
        room,
        target="doi",
    )
    await s._handle(b"\x00")
    await s._handle(b"\x00")
    _, texts = _captions(room, writer)
    assert texts.count("b") == 1 and texts.count("d") == 1
    assert sum("Voice not available in Dogri" in t for t in texts) == 1


async def test_closed_session_plays_nothing():
    room, _ = _room()
    s = _session(FakeProvider([CascadeResult("a", "b", b"\x01\x00" * 4800)]), room)
    s._closed.set()
    await s._handle(b"\x00")
    assert s._audio_source.capture_frame.await_count == 0


async def test_enqueue_drops_oldest_when_full():
    room, _ = _room()
    s = _session(FakeProvider([]), room)
    for i in range(5):
        s._enqueue(bytes([i]))
    items = [s._queue.get_nowait() for _ in range(s._queue.qsize())]
    assert items == [b"\x02", b"\x03", b"\x04"]
