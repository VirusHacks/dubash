"""Utterance-by-utterance translation session for cascade providers.

Same room contract as GeminiSession: publishes audio track
`tx:<speaker>:<target>` and `lk.translation` captions, so the frontend can't
tell engines apart.

  mic (16 kHz) -> UtteranceSegmenter -> bounded queue -> Provider.process()
               -> caption (final) -> 24 kHz audio pushed in 20 ms frames
"""

from __future__ import annotations

import asyncio
import contextlib
import logging

from livekit import rtc

from audio import (
    UtteranceSegmenter,
    iter_pcm_for_gemini,
    make_audio_source,
    push_pcm_chunked,
)
from captions import publish_caption
from config import CASCADE_QUEUE_MAX
from engines.base import Provider
from languages import get_language

logger = logging.getLogger("translator.cascade")


class CascadeSession:
    def __init__(
        self,
        *,
        room: rtc.Room,
        speaker_identity: str,
        speaker_track: rtc.RemoteAudioTrack,
        speaker_lang: str,
        target_lang: str,
        provider: Provider,
    ) -> None:
        self._room = room
        self._speaker_identity = speaker_identity
        self._speaker_track = speaker_track
        self._speaker_lang = speaker_lang
        self._target_lang = target_lang
        self._provider = provider

        self._audio_source = make_audio_source()
        self._track_sid: str | None = None
        self._queue: asyncio.Queue[bytes] = asyncio.Queue(maxsize=CASCADE_QUEUE_MAX)
        self._tasks: list[asyncio.Task] = []
        self._closed = asyncio.Event()
        self._voice_notice_sent = False

    @property
    def _label(self) -> str:
        return f"{self._provider.name}:{self._speaker_identity}:{self._speaker_lang}->{self._target_lang}"

    async def start(self) -> None:
        track_name = f"tx:{self._speaker_identity}:{self._target_lang}"
        track = rtc.LocalAudioTrack.create_audio_track(track_name, self._audio_source)
        pub = await self._room.local_participant.publish_track(
            track, rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE)
        )
        self._track_sid = pub.sid
        logger.info("started cascade %s track=%s", self._label, track_name)
        self._tasks = [
            asyncio.create_task(self._capture(), name=f"capture/{self._label}"),
            asyncio.create_task(self._work(), name=f"work/{self._label}"),
        ]

    async def aclose(self) -> None:
        if self._closed.is_set():
            return
        self._closed.set()
        for task in self._tasks:
            task.cancel()
        for task in self._tasks:
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await task
        self._tasks.clear()
        if self._track_sid:
            with contextlib.suppress(Exception):
                await self._room.local_participant.unpublish_track(self._track_sid)
        with contextlib.suppress(Exception):
            await self._audio_source.aclose()
        logger.info("closed cascade %s", self._label)

    # --- internals ---------------------------------------------------------

    async def _capture(self) -> None:
        segmenter = UtteranceSegmenter()
        async for pcm in iter_pcm_for_gemini(self._speaker_track):
            if self._closed.is_set():
                return
            for utt in segmenter.feed(pcm):
                self._enqueue(utt)

    def _enqueue(self, utt: bytes) -> None:
        if self._queue.full():
            with contextlib.suppress(asyncio.QueueEmpty):
                self._queue.get_nowait()
            logger.warning("cascade %s falling behind; dropped oldest utterance", self._label)
        self._queue.put_nowait(utt)

    async def _work(self) -> None:
        while not self._closed.is_set():
            utt = await self._queue.get()
            await self._handle(utt)

    async def _handle(self, utt: bytes) -> None:
        try:
            result = await self._provider.process(utt, self._speaker_lang, self._target_lang)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("cascade %s dropped utterance: %s", self._label, exc)
            return
        if self._closed.is_set() or not result.target_text:
            return

        logger.info(
            "cascade %s %.1fs speech timings_ms=%s",
            self._label,
            len(utt) / 2 / 16000,
            result.timings_ms,
        )
        await publish_caption(
            self._room, self._speaker_identity, self._target_lang, result.target_text, final=True
        )
        if result.pcm24k:
            await push_pcm_chunked(
                self._audio_source, result.pcm24k, is_closed=self._closed.is_set
            )
        elif not self._voice_notice_sent:
            self._voice_notice_sent = True
            lang = get_language(self._target_lang)
            name = lang.name if lang else self._target_lang
            await publish_caption(
                self._room,
                self._speaker_identity,
                self._target_lang,
                f"(Voice not available in {name} — showing text)",
                final=True,
            )
