"""Sarvam cascade: Saaras v4 STT -> sarvam-translate -> Bulbul v3 TTS (REST).

Request/response shapes verified with live calls on 2026-11-30.
"""

from __future__ import annotations

import base64
import logging

import aiohttp

from audio import pcm16_to_wav, wav_to_pcm24k
from config import GEMINI_INPUT_SAMPLE_RATE
from engines.base import HTTP_TIMEOUT, CascadeResult, ProviderError, Stopwatch
from languages import get_language

logger = logging.getLogger("translator.sarvam")

SARVAM_BASE = "https://api.sarvam.ai"
STT_MODEL = "saaras:v4"
TRANSLATE_MODEL = "sarvam-translate:v1"
TTS_MODEL = "bulbul:v3"
TTS_MAX_CHARS = 2500


class SarvamProvider:
    name = "sarvam"

    def __init__(self, api_key: str, http: aiohttp.ClientSession | None) -> None:
        self._key = api_key
        self._http = http

    async def process(self, pcm16k: bytes, src: str, tgt: str) -> CascadeResult:
        s, t = get_language(src), get_language(tgt)
        if not (s and s.sarvam and t and t.sarvam):
            raise ProviderError(f"sarvam does not support {src}->{tgt}")
        sw = Stopwatch()

        transcript = (await self._stt(pcm16_to_wav(pcm16k, GEMINI_INPUT_SAMPLE_RATE), s.sarvam.code)).strip()
        sw.lap("stt")
        if not transcript:
            return CascadeResult("", "", None, sw.done())

        tr = await self._post_json(
            f"{SARVAM_BASE}/translate",
            {
                "input": transcript,
                "source_language_code": s.sarvam.code,
                "target_language_code": t.sarvam.code,
                "model": TRANSLATE_MODEL,
            },
        )
        target = (tr.get("translated_text") or "").strip()
        sw.lap("translate")

        pcm24k = None
        if target and t.sarvam.tts:
            tts = await self._post_json(
                f"{SARVAM_BASE}/text-to-speech",
                {
                    "text": target[:TTS_MAX_CHARS],
                    "language_code": t.sarvam.code,
                    "model": TTS_MODEL,
                    "speech_sample_rate": 24000,
                },
            )
            audios = tts.get("audios") or []
            if audios:
                pcm24k = wav_to_pcm24k(base64.b64decode(audios[0]))
            sw.lap("tts")
        return CascadeResult(transcript, target, pcm24k, sw.done())

    # --- HTTP (patched in tests) ------------------------------------------

    def _headers(self) -> dict[str, str]:
        return {"api-subscription-key": self._key}

    async def _stt(self, wav: bytes, lang_code: str) -> str:
        assert self._http is not None
        form = aiohttp.FormData()
        form.add_field("file", wav, filename="utterance.wav", content_type="audio/wav")
        form.add_field("model", STT_MODEL)
        form.add_field("mode", "transcribe")
        form.add_field("language_code", lang_code)
        async with self._http.post(
            f"{SARVAM_BASE}/speech-to-text", data=form, headers=self._headers(), timeout=HTTP_TIMEOUT
        ) as resp:
            body = await _json_or_raise(resp, "sarvam stt")
        return body.get("transcript") or ""

    async def _post_json(self, url: str, payload: dict) -> dict:
        assert self._http is not None
        async with self._http.post(
            url, json=payload, headers=self._headers(), timeout=HTTP_TIMEOUT
        ) as resp:
            return await _json_or_raise(resp, f"sarvam {url.rsplit('/', 1)[-1]}")


async def _json_or_raise(resp: aiohttp.ClientResponse, what: str) -> dict:
    if resp.status >= 400:
        text = (await resp.text())[:300]
        raise ProviderError(f"{what} HTTP {resp.status}: {text}", status=resp.status)
    return await resp.json(content_type=None)
