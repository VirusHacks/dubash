"""Reconciles the set of active translation sessions to room demand.

Each (speaker, target_lang) pair is served by one engine — Gemini, Bhashini or
Sarvam — picked by engines.select.choose_engine from the room's engine mode,
the languages involved and which API keys are configured.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Protocol

import aiohttp
from livekit import rtc

from config import (
    ENGINE_ATTR,
    F2F_LANG_ATTR,
    MISSING_KEYS_ATTR,
    NATIVE_LANG,
    PARTICIPANT_LANG_ATTR,
    RECONCILE_DEBOUNCE_SEC,
    SESSION_GRACE_SEC,
)
from engines.bhashini import BhashiniProvider
from engines.cascade import CascadeSession
from engines.sarvam import SarvamProvider
from engines.select import ENGINE_MODES, choose_engine
from session import GeminiSession

logger = logging.getLogger("translator.router")

# (speaker_identity, target_lang)
SessionKey = tuple[str, str]


class Session(Protocol):
    async def start(self) -> None: ...
    async def aclose(self) -> None: ...


@dataclass(frozen=True)
class EngineKeys:
    gemini: str | None = None
    sarvam: str | None = None
    bhashini_user: str | None = None
    bhashini_key: str | None = None
    bhashini_pipeline: str = ""

    def available(self) -> frozenset[str]:
        out = set()
        if self.gemini:
            out.add("gemini")
        if self.sarvam:
            out.add("sarvam")
        if self.bhashini_user and self.bhashini_key:
            out.add("bhashini")
        return frozenset(out)

    def missing(self) -> list[str]:
        have = self.available()
        return [e for e in ("gemini", "bhashini", "sarvam") if e not in have]


class TranslationRouter:
    """Owns the room's translation-session lifecycle.

    Demand model (from grill Q16):
      A session (S, T) exists iff there is at least one listener with lang == T
      AND speaker S has an enabled mic track AND S.lang != T.

    Mute or last-listener-leaves triggers a SESSION_GRACE_SEC teardown so brief
    coughs/toggles don't thrash Gemini connections.
    """

    def __init__(self, room: rtc.Room, keys: EngineKeys) -> None:
        self._room = room
        self._keys = keys
        self._available = keys.available()
        self._engine_mode = "auto"
        self._http: aiohttp.ClientSession | None = None
        self._providers: dict[str, BhashiniProvider | SarvamProvider] = {}

        # Per-speaker mic track that is currently subscribed and unmuted.
        self._speaker_tracks: dict[str, rtc.RemoteAudioTrack] = {}

        # Active sessions keyed by (speaker_identity, target_lang) -> (engine, session).
        self._sessions: dict[SessionKey, tuple[str, Session]] = {}

        # Pending teardown timers keyed the same way.
        self._grace_tasks: dict[SessionKey, asyncio.Task] = {}

        # Detached close tasks (fire-and-forget); we keep references to prevent
        # the GC from collecting them mid-shutdown.
        self._detached_tasks: set[asyncio.Task] = set()

        self._reconcile_handle: asyncio.TimerHandle | None = None
        self._reconcile_lock = asyncio.Lock()

    # --- Lifecycle ---------------------------------------------------------

    def start(self) -> None:
        room = self._room

        @room.on("participant_connected")
        def _on_conn(_: rtc.RemoteParticipant) -> None:
            self._schedule_reconcile()

        @room.on("participant_disconnected")
        def _on_disc(p: rtc.RemoteParticipant) -> None:
            self._on_participant_left(p.identity)
            self._schedule_reconcile()

        @room.on("participant_attributes_changed")
        def _on_attrs(changed: dict[str, str], p: rtc.Participant) -> None:
            if (
                ENGINE_ATTR in changed
                and p.identity != room.local_participant.identity
                and self.set_engine_mode(changed[ENGINE_ATTR])
            ):
                logger.info("engine mode -> %s (set by %s)", self._engine_mode, p.identity)
                self._spawn(self.publish_status())
            self._schedule_reconcile()

        @room.on("track_subscribed")
        def _on_subscribed(
            track: rtc.Track,
            _pub: rtc.RemoteTrackPublication,
            participant: rtc.RemoteParticipant,
        ) -> None:
            if track.kind == rtc.TrackKind.KIND_AUDIO and isinstance(
                track, rtc.RemoteAudioTrack
            ):
                self._speaker_tracks[participant.identity] = track
                self._schedule_reconcile()

        @room.on("track_unsubscribed")
        def _on_unsubscribed(
            track: rtc.Track,
            _pub: rtc.RemoteTrackPublication,
            participant: rtc.RemoteParticipant,
        ) -> None:
            if track.kind == rtc.TrackKind.KIND_AUDIO:
                self._speaker_tracks.pop(participant.identity, None)
                self._schedule_reconcile()

        @room.on("track_muted")
        def _on_muted(_pub: rtc.TrackPublication, _p: rtc.Participant) -> None:
            self._schedule_reconcile()

        @room.on("track_unmuted")
        def _on_unmuted(_pub: rtc.TrackPublication, _p: rtc.Participant) -> None:
            self._schedule_reconcile()

        # Backfill any participants/tracks already present at startup.
        for p in room.remote_participants.values():
            for pub in p.track_publications.values():
                if (
                    pub.track
                    and pub.kind == rtc.TrackKind.KIND_AUDIO
                    and isinstance(pub.track, rtc.RemoteAudioTrack)
                ):
                    self._speaker_tracks[p.identity] = pub.track

        self._schedule_reconcile()

    async def aclose(self) -> None:
        if self._reconcile_handle:
            self._reconcile_handle.cancel()
            self._reconcile_handle = None

        for task in self._grace_tasks.values():
            task.cancel()
        self._grace_tasks.clear()

        await asyncio.gather(
            *(s.aclose() for _, s in self._sessions.values()),
            return_exceptions=True,
        )
        self._sessions.clear()
        if self._http is not None:
            await self._http.close()
            self._http = None

    # --- Engine mode / status ------------------------------------------------

    @property
    def engine_mode(self) -> str:
        return self._engine_mode

    def set_engine_mode(self, mode: str) -> bool:
        """Last writer wins. Returns True if the mode actually changed."""
        if mode not in ENGINE_MODES or mode == self._engine_mode:
            return False
        self._engine_mode = mode
        return True

    async def publish_status(self) -> None:
        """Tell every frontend the effective engine mode and which keys are missing."""
        try:
            await self._room.local_participant.set_attributes(
                {
                    ENGINE_ATTR: self._engine_mode,
                    MISSING_KEYS_ATTR: ",".join(self._keys.missing()),
                }
            )
        except Exception as exc:
            logger.debug("publish status failed: %s", exc)

    def _spawn(self, coro) -> None:
        task = asyncio.create_task(coro)
        self._detached_tasks.add(task)
        task.add_done_callback(self._detached_tasks.discard)

    # --- Reconciliation ----------------------------------------------------

    def _schedule_reconcile(self) -> None:
        loop = asyncio.get_event_loop()
        if self._reconcile_handle is not None:
            self._reconcile_handle.cancel()
        self._reconcile_handle = loop.call_later(
            RECONCILE_DEBOUNCE_SEC,
            lambda: asyncio.create_task(self._reconcile()),
        )

    async def _reconcile(self) -> None:
        async with self._reconcile_lock:
            desired_engines = self._desired_engines()
            desired = set(desired_engines)

            # Engine changed for a pair: close the old one now (no grace) so two
            # engines never speak the same utterance.
            for key in [k for k, (eng, _) in self._sessions.items()
                        if k in desired_engines and desired_engines[k] != eng]:
                _, old = self._sessions.pop(key)
                pending = self._grace_tasks.pop(key, None)
                if pending:
                    pending.cancel()
                await old.aclose()

            existing = set(self._sessions.keys())

            # Cancel any pending grace teardowns for sessions we still want.
            for key in desired & set(self._grace_tasks.keys()):
                task = self._grace_tasks.pop(key)
                task.cancel()

            # Schedule grace teardown for sessions no longer desired.
            for key in existing - desired:
                if key not in self._grace_tasks:
                    self._grace_tasks[key] = asyncio.create_task(
                        self._grace_teardown(key)
                    )

            # Start newly-desired sessions.
            for key in desired - existing:
                if key in self._grace_tasks:
                    # Race: an old session is still cooling down — let it finish
                    # before starting a new one. Reschedule.
                    continue
                speaker_identity, target_lang = key
                track = self._speaker_tracks.get(speaker_identity)
                if track is None:
                    continue
                engine = desired_engines[key]
                session = self._make_session(engine, speaker_identity, track, target_lang)
                self._sessions[key] = (engine, session)
                logger.info("routing %s -> %s via %s", speaker_identity, target_lang, engine)
                try:
                    await session.start()
                except Exception as exc:
                    logger.exception(
                        "failed to start session %s -> %s: %s",
                        speaker_identity,
                        target_lang,
                        exc,
                    )
                    self._sessions.pop(key, None)

    def _compute_desired_sessions(self) -> set[SessionKey]:
        target_langs = self._listener_target_langs()
        if not target_langs:
            return set()

        speakers = self._active_speakers()

        desired: set[SessionKey] = set()
        for speaker_identity, source_lang in speakers:
            for tgt in target_langs:
                if tgt == source_lang:
                    continue
                desired.add((speaker_identity, tgt))
        return desired

    def _desired_engines(self) -> dict[SessionKey, str]:
        """Demand set mapped to the engine serving each pair; unservable pairs are
        dropped (those listeners keep hearing native audio)."""
        out: dict[SessionKey, str] = {}
        for key in self._compute_desired_sessions():
            speaker_lang = self._speaker_lang(key[0])
            if speaker_lang is None:
                continue
            engine = choose_engine(self._engine_mode, speaker_lang, key[1], self._available)
            if engine is not None:
                out[key] = engine
        return out

    def _speaker_lang(self, identity: str) -> str | None:
        p = self._room.remote_participants.get(identity)
        return (p.attributes or {}).get(PARTICIPANT_LANG_ATTR) if p else None

    def _make_session(
        self, engine: str, speaker_identity: str, track: rtc.RemoteAudioTrack, target_lang: str
    ) -> Session:
        if engine == "gemini":
            return GeminiSession(
                room=self._room,
                speaker_identity=speaker_identity,
                speaker_track=track,
                target_lang=target_lang,
                gemini_api_key=self._keys.gemini or "",
            )
        return CascadeSession(
            room=self._room,
            speaker_identity=speaker_identity,
            speaker_track=track,
            speaker_lang=self._speaker_lang(speaker_identity) or "",
            target_lang=target_lang,
            provider=self._provider(engine),
        )

    def _provider(self, engine: str) -> BhashiniProvider | SarvamProvider:
        if engine not in self._providers:
            if self._http is None:
                self._http = aiohttp.ClientSession()
            if engine == "sarvam":
                self._providers[engine] = SarvamProvider(self._keys.sarvam or "", self._http)
            else:
                self._providers[engine] = BhashiniProvider(
                    self._keys.bhashini_user or "",
                    self._keys.bhashini_key or "",
                    self._keys.bhashini_pipeline,
                    self._http,
                )
        return self._providers[engine]

    def _listener_target_langs(self) -> set[str]:
        """Languages any human listener wants (excluding the native sentinel),
        including the across-the-table language of a face-to-face phone."""
        langs: set[str] = set()
        for p in self._room.remote_participants.values():
            attrs = p.attributes or {}
            for key in (PARTICIPANT_LANG_ATTR, F2F_LANG_ATTR):
                lang = attrs.get(key)
                if lang and lang != NATIVE_LANG:
                    langs.add(lang)
        return langs

    def _active_speakers(self) -> list[tuple[str, str]]:
        """List of (identity, lang) for speakers that have an enabled mic track."""
        out: list[tuple[str, str]] = []
        for p in self._room.remote_participants.values():
            lang = (p.attributes or {}).get(PARTICIPANT_LANG_ATTR)
            if not lang or lang == NATIVE_LANG:
                # Without a declared language, we can't safely translate.
                continue
            if p.identity not in self._speaker_tracks:
                continue
            if not self._has_unmuted_mic(p):
                continue
            out.append((p.identity, lang))
        return out

    def _has_unmuted_mic(self, p: rtc.RemoteParticipant) -> bool:
        for pub in p.track_publications.values():
            if pub.kind == rtc.TrackKind.KIND_AUDIO and not pub.muted:
                return True
        return False

    # --- Teardown ----------------------------------------------------------

    async def _grace_teardown(self, key: SessionKey) -> None:
        try:
            await asyncio.sleep(SESSION_GRACE_SEC)
        except asyncio.CancelledError:
            return

        # If, after the grace window, the session is still undesired, kill it.
        if key in self._sessions and key not in self._desired_engines():
            _, session = self._sessions.pop(key)
            await session.aclose()
        self._grace_tasks.pop(key, None)

    def _on_participant_left(self, identity: str) -> None:
        """Speaker fully left: immediate teardown of all their sessions."""
        self._speaker_tracks.pop(identity, None)
        for key in list(self._sessions.keys()):
            if key[0] == identity:
                _, session = self._sessions.pop(key)
                # Cancel any pending grace teardown so we don't double-close.
                pending = self._grace_tasks.pop(key, None)
                if pending:
                    pending.cancel()
                task = asyncio.create_task(session.aclose())
                self._detached_tasks.add(task)
                task.add_done_callback(self._detached_tasks.discard)
