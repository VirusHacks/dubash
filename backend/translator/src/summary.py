"""End-of-call summary in each participant's language (Gemini text API)."""

from __future__ import annotations

import json
import logging
import re

import aiohttp

from config import SUMMARY_MODELS
from languages import get_language
from transcript import Line

logger = logging.getLogger("translator.summary")

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_LINES = 400
# Per model attempt; the caller hangs up after the summary, so keep it short.
MODEL_TIMEOUT = aiohttp.ClientTimeout(total=12)


def build_prompt(lines: list[Line], names: dict[str, str], langs: list[str]) -> str:
    def lang_name(code: str) -> str:
        lang = get_language(code)
        return lang.name if lang else code

    transcript = "\n".join(
        f"{names.get(line.speaker, line.speaker)} (machine-translated into {lang_name(line.target_lang)}): {line.text}"
        for line in lines[-MAX_LINES:]
    )
    wanted = ", ".join(f'"{code}" ({lang_name(code)})' for code in langs)
    return f"""You summarise a phone call between people who speak different languages.
Dubash translated the call live; each line below is a machine translation and may contain small errors.

Write a short summary (3-6 bullet points) of what was discussed and agreed: decisions,
amounts of money, dates, times, addresses, names and next steps.
Never invent or change numbers; if a number is unclear, say it was unclear.
Use polite, simple language. Keep people's names exactly as written (do not translate or alter them).

Return ONLY a JSON object whose keys are these language codes: {wanted}.
Each value is the full summary written in that language, in its native script.

Transcript:
{transcript}
"""


def parse_summary(raw: str, langs: list[str]) -> dict[str, str]:
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip())
    try:
        data = json.loads(text)
    except (json.JSONDecodeError, TypeError):
        logger.warning("summary was not valid JSON")
        return {}
    if not isinstance(data, dict):
        return {}
    return {code: str(data[code]).strip() for code in langs if isinstance(data.get(code), str) and data[code].strip()}


async def summarize(
    lines: list[Line],
    names: dict[str, str],
    langs: list[str],
    *,
    api_key: str | None,
) -> dict[str, str]:
    if not lines or not langs or not api_key:
        return {}
    payload = {
        "contents": [{"role": "user", "parts": [{"text": build_prompt(lines, names, langs)}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
    }
    for model in SUMMARY_MODELS:
        resp = await _post(GEMINI_URL.format(model=model), payload=payload, api_key=api_key)
        try:
            raw = resp["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError):
            logger.info("summary model %s unavailable, trying the next", model)
            continue
        return parse_summary(raw, langs)
    return {}


async def _post(url: str, *, payload: dict, api_key: str) -> dict:
    """One model attempt. Busy (429/503), slow or unreachable -> {} so the caller
    moves on to the next model instead of failing the hang-up."""
    try:
        async with (
            aiohttp.ClientSession() as session,
            session.post(url, json=payload, headers={"x-goog-api-key": api_key}, timeout=MODEL_TIMEOUT) as r,
        ):
            if r.status >= 400:
                logger.warning("summary HTTP %s: %s", r.status, (await r.text())[:200])
                return {}
            return await r.json(content_type=None)
    except (TimeoutError, aiohttp.ClientError) as exc:
        logger.warning("summary request failed: %r", exc)
        return {}
