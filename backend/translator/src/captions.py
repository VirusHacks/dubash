"""Caption publishing shared by every engine.

The frontend (CaptionsSidebar.tsx) filters `lk.translation` text streams by
`target_lang`, groups them by `source_identity`, and seals an entry on
`final="true"`.
"""

from __future__ import annotations

import logging

from livekit import rtc

from transcript import log_for

logger = logging.getLogger("translator.captions")

CAPTION_TOPIC = "lk.translation"


async def publish_caption(
    room: rtc.Room,
    speaker_identity: str,
    target_lang: str,
    text: str,
    *,
    final: bool,
) -> None:
    """Best-effort text-stream publish; never raises."""
    if not text and not final:
        return
    log_for(room.name).add(speaker_identity, target_lang, text, final=final)
    try:
        writer = await room.local_participant.stream_text(
            topic=CAPTION_TOPIC,
            sender_identity=speaker_identity,
            attributes={
                "target_lang": target_lang,
                "source_identity": speaker_identity,
                "final": "true" if final else "false",
            },
        )
        if text:
            await writer.write(text)
        await writer.aclose()
    except Exception as exc:
        logger.debug("text-stream publish failed: %s", exc)
