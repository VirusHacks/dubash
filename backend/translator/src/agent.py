"""LiveKit Agents entrypoint: dispatches the translation router into each room."""

from __future__ import annotations

import logging
import os

from dotenv import load_dotenv
from livekit.agents import (
    AgentServer,
    AutoSubscribe,
    JobContext,
    cli,
)

from router import EngineKeys, TranslationRouter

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

    async def _shutdown() -> None:
        await router.aclose()

    ctx.add_shutdown_callback(_shutdown)

    logger.info("translation router ready for room=%s", ctx.room.name)


if __name__ == "__main__":
    cli.run_app(server)
