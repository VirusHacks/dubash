"""In-call chat: the authoritative message log for one call, served by the agent.

Clients call RPC methods on the agent (send, sync, receipt, translate). The
agent assigns ids, timestamps and an ordered sequence, acknowledges the sender
at once, then translates for each recipient in the background and pushes events
on a text stream. LiveKit authenticates every RPC caller with their room token
and each agent job serves exactly one room, so a participant can only ever
reach the messages of the call they are in.

Retention matches the rest of Dubash: messages live in memory for the call and
are dropped when the agent leaves the room. Nothing is written to disk.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
import uuid
from collections import deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Protocol

from chat_translate import ChatTranslator, Detection, TranslationError
from config import (
    CHAT_MAX_CHARS,
    CHAT_MAX_MESSAGES,
    CHAT_MAX_PENDING_TRANSLATIONS,
    CHAT_RATE_LIMIT,
    NATIVE_LANG,
)
from languages import get_language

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


@dataclass
class Translation:
    status: str  # "pending" | "done" | "failed"
    text: str | None = None
    provider: str | None = None
    error: str | None = None
    ms: int | None = None

    def wire(self) -> dict:
        out: dict = {"status": self.status}
        if self.text is not None:
            out["text"] = self.text
        if self.provider:
            out["provider"] = self.provider
        if self.error:
            out["error"] = self.error
        return out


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

    def wire(self) -> dict:
        return {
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
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._t = transport
        self._tr = translator
        self._clock = clock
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
        if current and current.status in ("done", "pending"):
            return {"status": current.status, "translation": current.wire()}
        if self._pending() >= CHAT_MAX_PENDING_TRANSLATIONS:
            raise ChatError(429, "too many translations in progress, try again shortly")
        msg.translations[target] = Translation("pending")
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
            msg.translations[target] = Translation("done", result.text, result.provider, ms=result.ms)
        except TranslationError as exc:
            logger.warning("chat translation failed", extra={"seq": msg.seq, "target": target, "error": str(exc)[:200]})
            msg.translations[target] = Translation("failed", error="Couldn't translate this message.")
        except Exception:  # never let one message take the service down
            logger.exception("chat translation crashed")
            msg.translations[target] = Translation("failed", error="Couldn't translate this message.")
        await self._t.send(self._translation_event(msg, target), None)
        t = msg.translations[target]
        logger.info(
            "chat translated",
            extra={
                "seq": msg.seq,
                "target": target,
                "status": t.status,
                "provider": t.provider,
                "origin": origin,
                # accept -> delivered translation, what the reader actually waits for
                "deliver_ms": int(self._clock() * 1000) - msg.ts,
                "translate_ms": int((time.monotonic() - started) * 1000),
            },
        )

    async def _detect(self, msg: Message) -> Detection:
        """One language detection per message, shared by all of its targets."""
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

    def _rate_limit(self, caller: str) -> None:
        limit, window = CHAT_RATE_LIMIT
        now = self._clock()
        times = self._sent_at.setdefault(caller, deque())
        while times and now - times[0] > window:
            times.popleft()
        if len(times) >= limit:
            raise ChatError(429, "you're sending messages too quickly")
        times.append(now)

    def _store(self, msg: Message) -> None:
        self._messages[msg.id] = msg
        self._by_client[(msg.sender, msg.client_id)] = msg.id
        self._order.append(msg.id)
        while len(self._order) > CHAT_MAX_MESSAGES:
            old = self._messages.pop(self._order.popleft(), None)
            if old:
                self._by_client.pop((old.sender, old.client_id), None)
                self._detections.pop(old.id, None)

    def _iter(self):
        for mid in self._order:
            if mid in self._messages:
                yield self._messages[mid]

    def _pending(self) -> int:
        return sum(1 for t in self._tasks if not t.done())

    def _spawn(self, coro: Awaitable[None]) -> None:
        task = asyncio.ensure_future(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def aclose(self) -> None:
        for task in list(self._tasks):
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        await self._tr.aclose()
        self._messages.clear()
        self._order.clear()
        self._by_client.clear()
