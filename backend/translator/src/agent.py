"""LiveKit Agents entrypoint: dispatches the translation router into each room."""

from __future__ import annotations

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

from config import NATIVE_LANG, PARTICIPANT_LANG_ATTR, SUMMARY_RPC, SUMMARY_TOPIC
from router import EngineKeys, TranslationRouter
from summary import summarize
from transcript import drop_log, log_for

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

    async def _shutdown() -> None:
        drop_log(room.name)
        await router.aclose()

    ctx.add_shutdown_callback(_shutdown)

    logger.info("translation router ready for room=%s", ctx.room.name)


if __name__ == "__main__":
    cli.run_app(server)
