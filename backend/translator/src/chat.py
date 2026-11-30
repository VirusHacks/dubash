"""In-call chat: the authoritative message log for one call, served by the agent.

Clients call RPC methods on the agent (send, sync, receipt, translate). The
agent assigns ids, timestamps and an ordered sequence, acknowledges the sender
at once, then translates for each recipient in the background and pushes events
on a text stream. LiveKit authenticates every RPC caller with their room token
and each agent job serves exactly one room, so a participant can only ever
reach the messages of the call they are in.

Voice notes ride the same log (kind "voice"): the recording arrives first on
a byte stream (`receive_upload`), the send RPC turns it into a message, and the
transcript, translations and translated speech follow as events. Audio is only
ever streamed to a participant who asks for it and is allowed to hear it
(`audio`).

Retention matches the rest of Dubash: messages and recordings live in memory for
the call and are dropped when the agent leaves the room. Nothing is written to disk.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import re
import time
import uuid
from collections import deque
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field
from typing import Protocol

from chat_translate import ChatTranslator, Detection, TranslationError, detect
from config import (
    CHAT_MAX_CHARS,
    CHAT_MAX_MESSAGES,
    CHAT_MAX_PENDING_TRANSLATIONS,
    CHAT_RATE_LIMIT,
    NATIVE_LANG,
    VOICE_MAX_PENDING_UPLOADS,
    VOICE_MAX_STORE_BYTES,
    VOICE_MAX_UPLOAD_BYTES,
    VOICE_RATE_LIMIT,
    VOICE_UPLOAD_TTL_SEC,
    VOICE_UPLOAD_WAIT_SEC,
)
from languages import get_language
from voice import (
    Clip,
    InvalidAudioError,
    Prepared,
    VoiceEngine,
    VoiceError,
    clip_from_pcm,
    prepare,
)

logger = logging.getLogger("translator.chat")

CLIENT_ID = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
# C0/C1 control characters other than newline and tab.
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]")


class ChatError(Exception):
    """Rejected request. `code` mirrors an HTTP status for the client."""

    def __init__(self, code: int, message: str) -> None:
        super().__init__(message)
        self.code = code


class Transport(Protocol):
    def humans(self) -> dict[str, str]:
        """identity -> listening language for every human in the call."""
        ...

    async def send(self, event: dict, to: list[str] | None) -> None:
        """Push an event on the chat topic (to=None: everyone)."""
        ...

    async def send_bytes(self, data: bytes, to: str, *, mime: str, attributes: dict[str, str]) -> None:
        """Stream a recording to one participant."""
        ...


@dataclass
class Translation:
    status: str  # "pending" | "done" | "failed"
    text: str | None = None
    provider: str | None = None
    error: str | None = None
    ms: int | None = None
    # Voice notes only: the translated speech.
    #   pending | done | failed | unavailable (no voice for the language) | none (same language)
    audio_status: str | None = None
    audio: Clip | None = None

    def wire(self) -> dict:
        out: dict = {"status": self.status}
        if self.text is not None:
            out["text"] = self.text
        if self.provider:
            out["provider"] = self.provider
        if self.error:
            out["error"] = self.error
        if self.audio_status:
            out["audioStatus"] = self.audio_status
        if self.audio:
            out["audio"] = {**self.audio.wire(), "synthetic": True}
        return out


@dataclass
class VoiceNote:
    original: Clip | None  # None once released to stay under the per-call memory budget
    duration_ms: int
    waveform: list[int]
    transcript_status: str = "pending"  # pending | done | failed
    stt_provider: str | None = None
    pcm16k: object | None = None  # kept until transcribed, then dropped

    def wire(self) -> dict:
        out: dict = {
            "durationMs": self.duration_ms,
            "waveform": self.waveform,
            "transcriptStatus": self.transcript_status,
        }
        if self.original:
            out["mime"] = self.original.mime
            out["size"] = len(self.original.data)
        else:
            out["expired"] = True
        return out


@dataclass
class Upload:
    data: bytes
    mime: str
    at: float


@dataclass
class Message:
    id: str
    client_id: str
    sender: str
    recipients: list[str]
    text: str
    declared_lang: str | None
    ts: int  # server time, ms
    seq: int
    source: Detection | None = None
    translations: dict[str, Translation] = field(default_factory=dict)
    receipts: dict[str, str] = field(default_factory=dict)  # identity -> "delivered" | "read"
    voice: VoiceNote | None = None

    def wire(self) -> dict:
        out = {
            "id": self.id,
            "clientId": self.client_id,
            "from": self.sender,
            "to": self.recipients,
            "text": self.text,
            "lang": self.source.lang if self.source and self.source.lang else self.declared_lang,
            "langDetected": bool(self.source and self.source.confident),
            "ts": self.ts,
            "seq": self.seq,
            "translations": {k: v.wire() for k, v in self.translations.items()},
            "receipts": dict(self.receipts),
        }
        if self.voice:
            out["kind"] = "voice"
            out["voice"] = self.voice.wire()
        return out


def clean_text(raw: object) -> str:
    if not isinstance(raw, str):
        raise ChatError(400, "text must be a string")
    text = _CONTROL.sub("", raw.replace("\r\n", "\n")).strip()
    if not text:
        raise ChatError(400, "message is empty")
    if len(text) > CHAT_MAX_CHARS:
        raise ChatError(413, f"message is longer than {CHAT_MAX_CHARS} characters")
    return text


def parse(payload: str) -> dict:
    if len(payload) > 16_000:
        raise ChatError(413, "request too large")
    try:
        data = json.loads(payload or "{}")
    except json.JSONDecodeError as exc:
        raise ChatError(400, "request is not JSON") from exc
    if not isinstance(data, dict):
        raise ChatError(400, "request must be a JSON object")
    return data


def _target_for(lang: str | None) -> str | None:
    """Listening language that needs translated text (None: show the original)."""
    if not lang or lang == NATIVE_LANG or not get_language(lang):
        return None
    return lang


class ChatService:
    def __init__(
        self,
        transport: Transport,
        translator: ChatTranslator,
        *,
        voice: VoiceEngine | None = None,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._t = transport
        self._tr = translator
        self._voice = voice
        self._clock = clock
        self._uploads: dict[tuple[str, str], Upload] = {}
        self._upload_waiters: dict[tuple[str, str], asyncio.Event] = {}
        self._receiving: dict[str, int] = {}  # identity -> uploads in progress
        self._voice_sent_at: dict[str, deque[float]] = {}
        self._transcripts: dict[str, asyncio.Future[Detection]] = {}
        self._audio_bytes = 0
        self._io_tasks: set[asyncio.Task] = set()
        self._messages: dict[str, Message] = {}
        self._order: deque[str] = deque()
        self._by_client: dict[tuple[str, str], str] = {}
        self._sent_at: dict[str, deque[float]] = {}
        self._seq = 0
        self._tasks: set[asyncio.Task] = set()
        self._detections: dict[str, asyncio.Future[Detection]] = {}
        self._known_lang: dict[str, str] = {}  # identity -> first language seen

    # -- RPC handlers (caller identity comes from LiveKit, never from the payload) --

    async def send(self, caller: str, payload: str) -> dict:
        started = time.monotonic()
        humans = self._t.humans()
        if caller not in humans:
            raise ChatError(403, "only people in this call can send messages")
        data = parse(payload)
        client_id = data.get("clientId")
        if not isinstance(client_id, str) or not CLIENT_ID.match(client_id):
            raise ChatError(400, "clientId must be 8-64 letters, digits, - or _")

        # Retried send (lost ack, reconnect): same message, same ack, no duplicate.
        existing = self._by_client.get((caller, client_id))
        if existing and existing in self._messages:
            msg = self._messages[existing]
            await self._t.send({"type": "message", "message": msg.wire()}, [caller])
            return self._ack(msg, duplicate=True)

        if data.get("kind") == "voice":
            return await self._send_voice(caller, client_id, humans, started)

        text = clean_text(data.get("text"))
        self._rate_limit(caller)
        for who, lang in humans.items():
            if _target_for(lang):
                self._known_lang.setdefault(who, lang)

        self._seq += 1
        msg = Message(
            id=uuid.uuid4().hex[:16],
            client_id=client_id,
            sender=caller,
            recipients=[i for i in humans if i != caller],
            text=text,
            declared_lang=_target_for(humans.get(caller)),
            ts=int(self._clock() * 1000),
            seq=self._seq,
        )
        targets = sorted({t for i in msg.recipients if (t := _target_for(humans.get(i)))})
        for target in targets:
            msg.translations[target] = Translation("pending")
        self._store(msg)

        await self._t.send({"type": "message", "message": msg.wire()}, None)
        for target in targets:
            self._spawn(self._translate(msg, target, origin="send"))
        logger.info(
            "chat accepted",
            extra={
                "seq": msg.seq,
                "chars": len(text),
                "recipients": len(msg.recipients),
                "targets": targets,
                "accept_ms": int((time.monotonic() - started) * 1000),
            },
        )
        return self._ack(msg)

    # -- voice notes ------------------------------------------------------------------

    async def receive_upload(
        self, caller: str, attributes: dict[str, str], mime: str, size: int | None, chunks: AsyncIterator[bytes]
    ) -> bool:
        """A recording arriving on the upload byte stream, before its send RPC.

        Kept for VOICE_UPLOAD_TTL_SEC; if no message claims it by then it is
        dropped. Returns whether it was kept."""
        client_id = attributes.get("clientId", "")
        key = (caller, client_id)
        reason = None
        if not self._voice:
            reason = "voice off"
        elif caller not in self._t.humans():
            reason = "not in call"
        elif not CLIENT_ID.match(client_id):
            reason = "bad clientId"
        elif not mime.startswith("audio/"):
            reason = "not audio"
        elif size is not None and size > VOICE_MAX_UPLOAD_BYTES:
            reason = "too large"
        elif key in self._by_client:
            reason = "already sent"  # a retry whose first attempt got through
        elif self._receiving.get(caller, 0) + sum(1 for k in self._uploads if k[0] == caller) >= VOICE_MAX_PENDING_UPLOADS:
            reason = "too many pending"
        if reason:
            async for _ in chunks:  # drain so the stream's buffers are released
                pass
            logger.info("voice upload dropped", extra={"reason": reason})
            return False

        self._receiving[caller] = self._receiving.get(caller, 0) + 1
        buf = bytearray()
        too_big = False
        try:
            async for chunk in chunks:
                if too_big:
                    continue
                buf += chunk
                if len(buf) > VOICE_MAX_UPLOAD_BYTES:
                    too_big = True
                    buf = bytearray()
        finally:
            self._receiving[caller] -= 1
        if too_big or not buf:
            logger.info("voice upload dropped", extra={"reason": "too large" if too_big else "empty"})
            return False
        self._sweep_uploads()
        self._uploads[key] = Upload(bytes(buf), mime, self._clock())
        if ev := self._upload_waiters.get(key):
            ev.set()
        return True

    async def _await_upload(self, key: tuple[str, str]) -> Upload | None:
        if key in self._uploads:
            return self._uploads[key]
        # The send RPC can overtake the end of its upload stream: wait briefly.
        ev = self._upload_waiters.setdefault(key, asyncio.Event())
        try:
            await asyncio.wait_for(ev.wait(), VOICE_UPLOAD_WAIT_SEC)
        except TimeoutError:
            pass
        finally:
            self._upload_waiters.pop(key, None)
        return self._uploads.get(key)

    def _sweep_uploads(self) -> None:
        now = self._clock()
        for key in [k for k, u in self._uploads.items() if now - u.at > VOICE_UPLOAD_TTL_SEC]:
            del self._uploads[key]

    async def _send_voice(self, caller: str, client_id: str, humans: dict[str, str], started: float) -> dict:
        if not self._voice or not self._voice.available:
            raise ChatError(501, "voice notes aren't available in this call")
        key = (caller, client_id)
        upload = await self._await_upload(key)
        if upload is None:
            raise ChatError(410, "the recording didn't arrive")
        self._rate_limit(caller)
        self._rate_limit(caller, VOICE_RATE_LIMIT, self._voice_sent_at, "you're sending voice notes too quickly")
        prep_started = time.monotonic()
        try:
            prepared: Prepared = await asyncio.to_thread(prepare, upload.data)
        except InvalidAudioError as exc:
            raise ChatError(415, str(exc)) from exc
        finally:
            self._uploads.pop(key, None)  # never kept past this point, valid or not
        prepare_ms = int((time.monotonic() - prep_started) * 1000)
        for who, lang in humans.items():
            if _target_for(lang):
                self._known_lang.setdefault(who, lang)

        clip = prepared.clip
        self._seq += 1
        msg = Message(
            id=uuid.uuid4().hex[:16],
            client_id=client_id,
            sender=caller,
            recipients=[i for i in humans if i != caller],
            text="",
            declared_lang=_target_for(humans.get(caller)),
            ts=int(self._clock() * 1000),
            seq=self._seq,
            voice=VoiceNote(clip, clip.duration_ms, clip.waveform, pcm16k=prepared.pcm16k),
        )
        targets = sorted({t for i in msg.recipients if (t := _target_for(humans.get(i)))})
        for target in targets:
            msg.translations[target] = Translation("pending", audio_status="pending")
        self._store(msg)
        self._account(len(clip.data))

        await self._t.send({"type": "message", "message": msg.wire()}, None)
        self._spawn(self._ensure_transcript(msg))
        for target in targets:
            self._spawn(self._translate(msg, target, origin="send"))
        logger.info(
            "voice accepted",
            extra={
                "seq": msg.seq,
                "duration_ms": clip.duration_ms,
                "bytes_in": len(upload.data),
                "bytes_out": len(clip.data),
                "mime_in": upload.mime,
                "targets": targets,
                "prepare_ms": prepare_ms,
                "accept_ms": int((time.monotonic() - started) * 1000),
            },
        )
        return self._ack(msg)

    async def audio(self, caller: str, payload: str) -> dict:
        """Stream one recording (the original, or the speech translated into a
        language) to the caller, if they are its sender or a recipient."""
        data = parse(payload)
        if caller not in self._t.humans():
            raise ChatError(403, "not in this call")
        mid, variant, request = data.get("id"), data.get("variant"), data.get("request")
        msg = self._messages.get(mid) if isinstance(mid, str) else None
        if not msg or not msg.voice:
            raise ChatError(404, "no such voice note in this call")
        if caller != msg.sender and caller not in msg.recipients:
            raise ChatError(403, "not your message")
        if not isinstance(request, str) or not CLIENT_ID.match(request):
            raise ChatError(400, "request must be 8-64 letters, digits, - or _")
        if variant == "original":
            clip = msg.voice.original
        elif isinstance(variant, str) and (t := msg.translations.get(variant)):
            clip = t.audio
        else:
            clip = None
        if clip is None:
            raise ChatError(410 if msg.voice.original is None else 404, "this recording is no longer available")
        self._spawn_io(
            self._t.send_bytes(clip.data, caller, mime=clip.mime, attributes={"id": msg.id, "variant": variant, "request": request})
        )
        return {"mime": clip.mime, "size": len(clip.data), "durationMs": clip.duration_ms}

    async def _ensure_transcript(self, msg: Message) -> None:
        # Failures are already reported on the message; a retry transcribes again.
        with contextlib.suppress(Exception):
            await self._transcribe(msg)

    async def _transcribe(self, msg: Message) -> Detection:
        """One transcription per voice note, shared by all of its translations."""
        assert msg.voice is not None and self._voice is not None
        fut = self._transcripts.get(msg.id)
        if fut is None:
            fut = asyncio.get_running_loop().create_future()
            self._transcripts[msg.id] = fut
            try:
                if msg.voice.pcm16k is None:
                    raise VoiceError("recording no longer available", retryable=False)
                msg.voice.transcript_status = "pending"
                tr = await self._voice.transcribe(msg.voice.pcm16k, msg.declared_lang)  # type: ignore[arg-type]
                msg.text = tr.text[:CHAT_MAX_CHARS * 2]
                msg.voice.transcript_status = "done"
                msg.voice.stt_provider = tr.provider
                msg.voice.pcm16k = None
                if tr.lang and tr.text:
                    msg.source = Detection(tr.lang, True, detect(tr.text, tr.lang).script)
                else:
                    msg.source = Detection(None, True, None)  # nothing said: nothing to translate
                fut.set_result(msg.source)
                logger.info(
                    "voice transcribed",
                    extra={"seq": msg.seq, "provider": tr.provider, "lang": tr.lang, "chars": len(tr.text), "stt_ms": tr.ms},
                )
            except Exception as exc:
                # Kept failed until someone asks to retry, so every target shares
                # one attempt instead of each transcribing again.
                msg.voice.transcript_status = "failed"
                fut.set_exception(exc)
                fut.exception()  # retrieved here; awaiting callers re-raise it
                logger.warning("voice transcription failed", extra={"seq": msg.seq, "error": str(exc)[:200]})
            await self._t.send({"type": "message", "message": msg.wire()}, None)
        return await fut

    def _account(self, added: int) -> None:
        """Keep recordings under the per-call budget by releasing the oldest audio."""
        self._audio_bytes += added
        if self._audio_bytes <= VOICE_MAX_STORE_BYTES:
            return
        for m in self._iter():
            if self._audio_bytes <= VOICE_MAX_STORE_BYTES:
                break
            self._release_audio(m)

    def _release_audio(self, m: Message) -> None:
        if not m.voice:
            return
        if m.voice.original:
            self._audio_bytes -= len(m.voice.original.data)
            m.voice.original = None
        m.voice.pcm16k = None
        for t in m.translations.values():
            if t.audio:
                self._audio_bytes -= len(t.audio.data)
                t.audio = None
                t.audio_status = "expired"

    async def sync(self, caller: str, payload: str) -> dict:
        """Everything the caller missed: on joining, after a reconnect or a reload.

        The chat belongs to the call, so someone who joins later (the person a
        caller was ringing, a guest opening the link) sees what was already
        said: they become a recipient of earlier messages, so their receipts
        count, and those messages are translated into their language.
        """
        humans = self._t.humans()
        if caller not in humans:
            raise ChatError(403, "not in this call")
        after = parse(payload).get("after", 0)
        if not isinstance(after, int) or after < 0:
            raise ChatError(400, "after must be a sequence number")
        target = _target_for(humans.get(caller))
        for m in self._iter():
            if m.sender == caller or caller in m.recipients:
                continue
            m.recipients.append(caller)
            if target and target not in m.translations and self._pending() < CHAT_MAX_PENDING_TRANSLATIONS:
                m.translations[target] = Translation("pending")
                self._spawn(self._translate(m, target, origin="join"))
        visible = [m.wire() for m in self._iter() if m.seq > after]
        # Streamed rather than returned: history can exceed the RPC size limit.
        await self._t.send({"type": "sync", "messages": visible, "latestSeq": self._seq}, [caller])
        return {"latestSeq": self._seq, "count": len(visible)}

    async def receipt(self, caller: str, payload: str) -> dict:
        data = parse(payload)
        status = data.get("status")
        ids = data.get("ids")
        if status not in ("delivered", "read") or not isinstance(ids, list) or len(ids) > 200:
            raise ChatError(400, "need status delivered|read and up to 200 ids")
        changed: dict[str, list[str]] = {}
        for mid in ids:
            msg = self._messages.get(mid) if isinstance(mid, str) else None
            # Only a recipient can acknowledge, and receipts never go backwards.
            if not msg or caller not in msg.recipients:
                continue
            if msg.receipts.get(caller) == "read" or msg.receipts.get(caller) == status:
                continue
            msg.receipts[caller] = status
            changed.setdefault(msg.sender, []).append(msg.id)
        for sender, mids in changed.items():
            await self._t.send({"type": "receipt", "ids": mids, "by": caller, "status": status}, [sender])
        return {"updated": sum(len(v) for v in changed.values())}

    async def retranslate(self, caller: str, payload: str) -> dict:
        """Translate an earlier message into a language on request (e.g. after a
        language change), or retry one that failed."""
        data = parse(payload)
        if caller not in self._t.humans():
            raise ChatError(403, "not in this call")
        msg = self._messages.get(data.get("id")) if isinstance(data.get("id"), str) else None
        if not msg:
            raise ChatError(404, "no such message in this call")
        target = _target_for(data.get("lang"))
        if not target:
            raise ChatError(400, "unknown language")
        current = msg.translations.get(target)
        speech_failed = bool(msg.voice and current and current.status == "done" and current.audio_status == "failed")
        if current and current.status in ("done", "pending") and not speech_failed:
            return {"status": current.status, "translation": current.wire()}
        if self._pending() >= CHAT_MAX_PENDING_TRANSLATIONS:
            raise ChatError(429, "too many translations in progress, try again shortly")
        if msg.voice and msg.voice.transcript_status == "failed":
            self._transcripts.pop(msg.id, None)  # retry the transcription too
        msg.translations[target] = Translation("pending", audio_status="pending" if msg.voice else None)
        await self._t.send(self._translation_event(msg, target), None)
        self._spawn(self._translate(msg, target, origin="request"))
        return {"status": "pending"}

    def language_known(self, identity: str, lang: str | None) -> None:
        """A participant's language arrived (it is published just after joining).
        Messages they already received with no language to translate into get
        translated now. Later changes don't retranslate: the reader asks for that."""
        target = _target_for(lang)
        if not target or self._known_lang.get(identity):
            self._known_lang[identity] = target or self._known_lang.get(identity) or ""
            return
        self._known_lang[identity] = target
        for m in self._iter():
            if identity in m.recipients and target not in m.translations:
                if self._pending() >= CHAT_MAX_PENDING_TRANSLATIONS:
                    break
                m.translations[target] = Translation("pending")
                self._spawn(self._translate(m, target, origin="language"))

    # -- translation ---------------------------------------------------------------

    async def _translate(self, msg: Message, target: str, *, origin: str) -> None:
        started = time.monotonic()
        try:
            source = await self._detect(msg)
            if self._pending() > CHAT_MAX_PENDING_TRANSLATIONS:
                raise TranslationError("busy", retryable=True)
            result = await self._tr.translate(msg.text, source, target)
            t = Translation("done", result.text, result.provider, ms=result.ms)
            msg.translations[target] = t
            if msg.voice is not None:
                await self._speak(msg, target, t)
        except (TranslationError, VoiceError) as exc:
            logger.warning("chat translation failed", extra={"seq": msg.seq, "target": target, "error": str(exc)[:200]})
            failed_stt = bool(msg.voice and msg.voice.transcript_status == "failed")
            msg.translations[target] = Translation(
                "failed",
                error="Couldn't make out this voice note." if failed_stt else "Couldn't translate this message.",
                audio_status="failed" if msg.voice else None,
            )
        except Exception:  # never let one message take the service down
            logger.exception("chat translation crashed")
            msg.translations[target] = Translation(
                "failed", error="Couldn't translate this message.", audio_status="failed" if msg.voice else None
            )
        await self._t.send(self._translation_event(msg, target), None)
        t = msg.translations[target]
        logger.info(
            "chat translated",
            extra={
                "seq": msg.seq,
                "target": target,
                "status": t.status,
                "provider": t.provider,
                "audio": t.audio_status,
                "origin": origin,
                # accept -> delivered translation, what the reader actually waits for
                "deliver_ms": int(self._clock() * 1000) - msg.ts,
                "translate_ms": int((time.monotonic() - started) * 1000),
            },
        )

    async def _speak(self, msg: Message, target: str, t: Translation) -> None:
        """Translated speech for a voice note. The text goes out first, so the
        reader can follow while the voice is generated."""
        assert self._voice is not None
        if t.provider == "bypass" or not (t.text or "").strip():
            t.audio_status = "none"  # same language (or silence): they hear the original
            return
        if not self._voice.can_synthesize(target):
            t.audio_status = "unavailable"  # text + original audio only
            return
        t.audio_status = "pending"
        await self._t.send(self._translation_event(msg, target), None)
        started = time.monotonic()
        try:
            pcm = await self._voice.synthesize(t.text or "", target)
            clip = await asyncio.to_thread(clip_from_pcm, pcm)
        except VoiceError as exc:
            logger.warning("voice synthesis failed", extra={"seq": msg.seq, "target": target, "error": str(exc)[:200]})
            t.audio_status = "failed"
            return
        t.audio, t.audio_status = clip, "done"
        self._account(len(clip.data))
        logger.info(
            "voice synthesized",
            extra={"seq": msg.seq, "target": target, "tts_ms": int((time.monotonic() - started) * 1000), "duration_ms": clip.duration_ms},
        )

    async def _detect(self, msg: Message) -> Detection:
        """One language detection per message, shared by all of its targets."""
        if msg.voice is not None:
            return await self._transcribe(msg)
        fut = self._detections.get(msg.id)
        if fut is None:
            fut = asyncio.get_running_loop().create_future()
            self._detections[msg.id] = fut
            try:
                fut.set_result(await self._tr.resolve(msg.text, msg.declared_lang))
            except Exception as exc:
                fut.set_exception(exc)
                self._detections.pop(msg.id, None)
                raise
        source = await fut
        msg.source = source
        return source

    def _translation_event(self, msg: Message, target: str) -> dict:
        return {
            "type": "translation",
            "id": msg.id,
            "lang": target,
            "source": msg.source.lang if msg.source and msg.source.lang else msg.declared_lang,
            "translation": msg.translations[target].wire(),
        }

    # -- helpers ---------------------------------------------------------------------

    def _ack(self, msg: Message, *, duplicate: bool = False) -> dict:
        return {"id": msg.id, "clientId": msg.client_id, "seq": msg.seq, "ts": msg.ts, "duplicate": duplicate}

    def _rate_limit(
        self,
        caller: str,
        rule: tuple[int, float] = CHAT_RATE_LIMIT,
        log: dict[str, deque[float]] | None = None,
        message: str = "you're sending messages too quickly",
    ) -> None:
        limit, window = rule
        now = self._clock()
        times = (self._sent_at if log is None else log).setdefault(caller, deque())
        while times and now - times[0] > window:
            times.popleft()
        if len(times) >= limit:
            raise ChatError(429, message)
        times.append(now)

    def _store(self, msg: Message) -> None:
        self._messages[msg.id] = msg
        self._by_client[(msg.sender, msg.client_id)] = msg.id
        self._order.append(msg.id)
        while len(self._order) > CHAT_MAX_MESSAGES:
            old = self._messages.pop(self._order.popleft(), None)
            if old:
                self._release_audio(old)
                self._by_client.pop((old.sender, old.client_id), None)
                self._detections.pop(old.id, None)
                self._transcripts.pop(old.id, None)

    def _iter(self):
        for mid in self._order:
            if mid in self._messages:
                yield self._messages[mid]

    def _pending(self) -> int:
        return sum(1 for t in self._tasks if not t.done())

    def _spawn_io(self, coro: Awaitable[None]) -> None:
        """Background delivery that must not count as a pending translation."""
        task = asyncio.ensure_future(coro)
        self._io_tasks.add(task)
        task.add_done_callback(self._io_tasks.discard)

    def _spawn(self, coro: Awaitable[None]) -> None:
        task = asyncio.ensure_future(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def aclose(self) -> None:
        for task in [*self._tasks, *self._io_tasks]:
            task.cancel()
        await asyncio.gather(*self._tasks, *self._io_tasks, return_exceptions=True)
        await self._tr.aclose()
        if self._voice:
            await self._voice.aclose()
        self._uploads.clear()
        self._transcripts.clear()
        self._messages.clear()
        self._order.clear()
        self._by_client.clear()
