"""LiveKit Agents entrypoint: dispatches the translation router into each room."""

from __future__ import annotations

import asyncio
import json
import logging
import os

from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import (
    AgentServer,
    AutoSubscribe,
    JobContext,
    cli,
)

from chat import ChatError, ChatService
from chat_translate import ChatTranslator
from config import (
    CHAT_AUDIO_RPC,
    CHAT_AUDIO_TOPIC,
    CHAT_RECEIPT_RPC,
    CHAT_SEND_RPC,
    CHAT_SYNC_RPC,
    CHAT_TOPIC,
    CHAT_TRANSLATE_RPC,
    CHAT_UPLOAD_TOPIC,
    NATIVE_LANG,
    PARTICIPANT_LANG_ATTR,
    SUMMARY_RPC,
    SUMMARY_TOPIC,
)
from router import EngineKeys, TranslationRouter
from summary import summarize
from transcript import drop_log, log_for
from voice import VoiceEngine

logger = logging.getLogger("translator.agent")

load_dotenv(".env.local")


server = AgentServer()


# Dispatch name. Must match TRANSLATOR_AGENT_NAME in frontend/web/src/app/api/token/route.ts.
# We use a unique name (not "translator") so we don't collide with stale Cloud
# Agents registered under common names — see git history for the diagnosis.
@server.rtc_session(agent_name="gemini-translator")
async def translator_entrypoint(ctx: JobContext) -> None:
    """One worker process per room. Subscribes to all human mic tracks and
    publishes translator tracks based on per-participant `lang` attributes."""
    ctx.log_context_fields = {"room": ctx.room.name}

    keys = EngineKeys(
        gemini=os.environ.get("GEMINI_API_KEY") or None,
        sarvam=os.environ.get("SARVAM_API_KEY") or None,
        bhashini_user=os.environ.get("BHASHINI_USER_ID") or None,
        bhashini_key=os.environ.get("BHASHINI_API_KEY") or None,
        bhashini_pipeline=os.environ.get("BHASHINI_PIPELINE_ID") or "",
    )
    if keys.missing():
        # Not fatal: pairs route to whichever engines have keys, and the UI
        # shows "<engine> key not set" from the attribute published below.
        logger.warning("engine keys not set: %s", ", ".join(keys.missing()))

    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    # Surface a basic agent state so frontends can show "translator ready."
    try:
        await ctx.room.local_participant.set_attributes({"lk.agent.state": "listening"})
    except Exception as exc:
        logger.debug("set agent state attr failed: %s", exc)

    router = TranslationRouter(ctx.room, keys)
    router.start()
    await router.publish_status()

    room = ctx.room
    cached: dict[str, object] = {"n": -1, "result": {}}

    @room.local_participant.register_rpc_method(SUMMARY_RPC)
    async def _summary(_data: rtc.RpcInvocationData) -> str:
        """Bilingual end-of-call summary; also sent to everyone still in the call."""
        lines = log_for(room.name).lines()
        if cached["n"] != len(lines):
            humans = [
                p
                for p in room.remote_participants.values()
                if p.kind != rtc.ParticipantKind.PARTICIPANT_KIND_AGENT
            ]
            langs = sorted(
                {
                    lang
                    for p in humans
                    if (lang := (p.attributes or {}).get(PARTICIPANT_LANG_ATTR)) and lang != NATIVE_LANG
                }
            )
            names = {p.identity: p.name or p.identity for p in humans}
            try:
                cached["result"] = await summarize(lines, names, langs, api_key=keys.gemini)
            except Exception as exc:  # never fail the hang-up because of the summary
                logger.warning("summary failed: %s", exc)
                cached["result"] = {}
            cached["n"] = len(lines)
        payload = json.dumps(cached["result"], ensure_ascii=False)
        if cached["result"]:
            try:
                writer = await room.local_participant.stream_text(topic=SUMMARY_TOPIC)
                await writer.write(payload)
                await writer.aclose()
            except Exception as exc:
                logger.debug("summary broadcast failed: %s", exc)
        return payload

    chat = ChatService(
        RoomChatTransport(room),
        ChatTranslator(
            sarvam_key=keys.sarvam,
            gemini_key=keys.gemini,
            prefer=os.environ.get("CHAT_TRANSLATION_ENGINE", "sarvam"),
        ),
        voice=VoiceEngine(sarvam_key=keys.sarvam, gemini_key=keys.gemini),
    )
    @room.on("participant_attributes_changed")
    def _attrs_changed(changed: dict[str, str], participant: rtc.Participant) -> None:
        if PARTICIPANT_LANG_ATTR in changed:
            chat.language_known(participant.identity, changed[PARTICIPANT_LANG_ATTR])

    for method, handler in (
        (CHAT_SEND_RPC, chat.send),
        (CHAT_SYNC_RPC, chat.sync),
        (CHAT_RECEIPT_RPC, chat.receipt),
        (CHAT_TRANSLATE_RPC, chat.retranslate),
        (CHAT_AUDIO_RPC, chat.audio),
    ):
        room.local_participant.register_rpc_method(method, _rpc(handler))

    uploads: set[asyncio.Task] = set()

    def _on_upload(reader: rtc.ByteStreamReader, identity: str) -> None:
        """Voice-note recordings. LiveKit tells us who sent the stream; the
        service checks they're in the call before keeping a byte of it."""
        info = reader.info
        task = asyncio.ensure_future(chat.receive_upload(identity, dict(info.attributes or {}), info.mime_type or "", info.size, reader))
        uploads.add(task)
        task.add_done_callback(uploads.discard)

    room.register_byte_stream_handler(CHAT_UPLOAD_TOPIC, _on_upload)

    async def _shutdown() -> None:
        drop_log(room.name)
        for task in list(uploads):
            task.cancel()
        await chat.aclose()
        await router.aclose()

    ctx.add_shutdown_callback(_shutdown)

    logger.info("translation router ready for room=%s", ctx.room.name)


class RoomChatTransport:
    """ChatService's view of the room: who is here, in which language, and a
    reliable text stream to push events on."""

    def __init__(self, room: rtc.Room) -> None:
        self._room = room

    def humans(self) -> dict[str, str]:
        return {
            p.identity: (p.attributes or {}).get(PARTICIPANT_LANG_ATTR, "")
            for p in self._room.remote_participants.values()
            if p.kind != rtc.ParticipantKind.PARTICIPANT_KIND_AGENT
        }

    async def send(self, event: dict, to: list[str] | None) -> None:
        here = set(self.humans())
        dest = None if to is None else [i for i in to if i in here]
        if dest == []:
            return
        try:
            await self._room.local_participant.send_text(
                json.dumps(event, ensure_ascii=False), topic=CHAT_TOPIC, destination_identities=dest
            )
        except Exception as exc:  # a client that just left; others still get theirs
            logger.debug("chat event not delivered: %s", exc)

    async def send_bytes(self, data: bytes, to: str, *, mime: str, attributes: dict[str, str]) -> None:
        if to not in self.humans():
            return
        try:
            writer = await self._room.local_participant.stream_bytes(
                "voice-note",
                total_size=len(data),
                mime_type=mime,
                attributes=attributes,
                destination_identities=[to],
                topic=CHAT_AUDIO_TOPIC,
            )
            step = 32 * 1024
            for i in range(0, len(data), step):
                await writer.write(data[i : i + step])
            await writer.aclose()
        except Exception as exc:
            logger.debug("voice note not delivered: %s", exc)


def _rpc(handler):
    """Adapt a ChatService handler to a LiveKit RPC method: JSON in and out,
    ChatError -> RpcError the client can show."""

    async def method(data: rtc.RpcInvocationData) -> str:
        try:
            return json.dumps(await handler(data.caller_identity, data.payload), ensure_ascii=False)
        except ChatError as exc:
            raise rtc.RpcError(2000 + exc.code, str(exc)) from exc

    return method


if __name__ == "__main__":
    cli.run_app(server)
