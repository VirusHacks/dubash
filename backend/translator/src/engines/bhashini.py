"""Bhashini (ULCA / Dhruva) cascade: one compute call runs ASR + NMT + TTS.

Flow per the Bhashini integrator docs:
  1. Pipeline config call (userID + ulcaApiKey) -> service IDs per task/language,
     the compute URL and the inference auth header. Cached per (src, tgt).
  2. Pipeline compute call with base64 WAV -> transcript, translation, TTS WAV.
"""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass

import aiohttp

from audio import pcm16_to_wav, wav_to_pcm24k
from config import GEMINI_INPUT_SAMPLE_RATE
from engines.base import HTTP_TIMEOUT, CascadeResult, ProviderError, Stopwatch
from languages import get_language

logger = logging.getLogger("translator.bhashini")

CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline"
# Commonly used public MeitY pipeline; override with BHASHINI_PIPELINE_ID.
DEFAULT_PIPELINE_ID = "64392f96daac500b55c543cd"


@dataclass(frozen=True)
class BhashiniConfig:
    callback_url: str
    auth_name: str
    auth_value: str
    asr_id: str
    nmt_id: str
    tts_id: str | None  # None -> captions only for this target
    tts_gender: str


def build_config_payload(src: str, tgt: str, pipeline_id: str) -> dict:
    return {
        "pipelineTasks": [
            {"taskType": "asr", "config": {"language": {"sourceLanguage": src}}},
            {"taskType": "translation", "config": {"language": {"sourceLanguage": src, "targetLanguage": tgt}}},
            {"taskType": "tts", "config": {"language": {"sourceLanguage": tgt}}},
        ],
        "pipelineRequestConfig": {"pipelineId": pipeline_id},
    }


def _find(tasks: list[dict], task_type: str, src: str, tgt: str | None = None) -> dict | None:
    for task in tasks:
        if task.get("taskType") != task_type:
            continue
        for cfg in task.get("config") or []:
            lang = cfg.get("language") or {}
            if lang.get("sourceLanguage") != src:
                continue
            if tgt is not None and lang.get("targetLanguage") != tgt:
                continue
            return cfg
    return None


def parse_config(resp: dict, src: str, tgt: str) -> BhashiniConfig:
    tasks = resp.get("pipelineResponseConfig") or []
    asr = _find(tasks, "asr", src)
    nmt = _find(tasks, "translation", src, tgt)
    if asr is None or nmt is None:
        raise ValueError(f"bhashini pipeline has no ASR/NMT for {src}->{tgt}")
    tts = _find(tasks, "tts", tgt)
    voices = (tts or {}).get("supportedVoices") or []
    endpoint = resp.get("pipelineInferenceAPIEndPoint") or {}
    key = endpoint.get("inferenceApiKey") or {}
    return BhashiniConfig(
        callback_url=endpoint["callbackUrl"],
        auth_name=key["name"],
        auth_value=key["value"],
        asr_id=asr["serviceId"],
        nmt_id=nmt["serviceId"],
        tts_id=tts["serviceId"] if tts else None,
        tts_gender="female" if "female" in voices or not voices else voices[0],
    )


def build_compute_payload(cfg: BhashiniConfig, pcm16k: bytes, src: str, tgt: str) -> dict:
    tasks: list[dict] = [
        {"taskType": "asr", "config": {
            "language": {"sourceLanguage": src},
            "serviceId": cfg.asr_id,
            "audioFormat": "wav",
            "samplingRate": GEMINI_INPUT_SAMPLE_RATE,
        }},
        {"taskType": "translation", "config": {
            "language": {"sourceLanguage": src, "targetLanguage": tgt},
            "serviceId": cfg.nmt_id,
        }},
    ]
    if cfg.tts_id:
        tasks.append({"taskType": "tts", "config": {
            "language": {"sourceLanguage": tgt},
            "serviceId": cfg.tts_id,
            "gender": cfg.tts_gender,
        }})
    wav_b64 = base64.b64encode(pcm16_to_wav(pcm16k, GEMINI_INPUT_SAMPLE_RATE)).decode("ascii")
    return {
        "pipelineTasks": tasks,
        "inputData": {"input": [{"source": None}], "audio": [{"audioContent": wav_b64}]},
    }


def parse_compute(resp: dict) -> tuple[str, str, str | None]:
    """-> (transcript, translation, tts base64 WAV or None)."""
    source = target = ""
    audio_b64: str | None = None
    for task in resp.get("pipelineResponse") or []:
        kind = task.get("taskType")
        outputs = task.get("output") or [{}]
        if kind == "asr":
            source = outputs[0].get("source") or ""
        elif kind == "translation":
            target = outputs[0].get("target") or ""
        elif kind == "tts":
            audio = task.get("audio") or [{}]
            audio_b64 = audio[0].get("audioContent") or None
    return source.strip(), target.strip(), audio_b64


class BhashiniProvider:
    name = "bhashini"

    def __init__(
        self, user_id: str, api_key: str, pipeline_id: str, http: aiohttp.ClientSession | None
    ) -> None:
        self._user_id = user_id
        self._api_key = api_key
        self._pipeline_id = pipeline_id or DEFAULT_PIPELINE_ID
        self._http = http
        self._configs: dict[tuple[str, str], BhashiniConfig] = {}

    async def process(self, pcm16k: bytes, src: str, tgt: str) -> CascadeResult:
        s, t = get_language(src), get_language(tgt)
        if not (s and t and s.bhashini and t.bhashini):
            raise ProviderError(f"bhashini does not support {src}->{tgt}")
        src_code, tgt_code = s.bhashini_code, t.bhashini_code
        sw = Stopwatch()
        cfg = await self._config(src_code, tgt_code)
        sw.lap("config")
        try:
            resp = await self._post(
                cfg.callback_url,
                payload=build_compute_payload(cfg, pcm16k, src_code, tgt_code),
                headers={cfg.auth_name: cfg.auth_value},
            )
        except ProviderError as exc:
            if exc.status in (401, 403):
                self._configs.pop((src_code, tgt_code), None)  # refetch next time
            raise
        sw.lap("pipeline")
        source, target, audio_b64 = parse_compute(resp)
        pcm24k = wav_to_pcm24k(base64.b64decode(audio_b64)) if audio_b64 else None
        return CascadeResult(source, target, pcm24k, sw.done())

    async def _config(self, src: str, tgt: str) -> BhashiniConfig:
        cached = self._configs.get((src, tgt))
        if cached:
            return cached
        resp = await self._post(
            CONFIG_URL,
            payload=build_config_payload(src, tgt, self._pipeline_id),
            headers={"userID": self._user_id, "ulcaApiKey": self._api_key},
        )
        try:
            cfg = parse_config(resp, src, tgt)
        except (KeyError, ValueError) as exc:
            raise ProviderError(f"bhashini config unusable for {src}->{tgt}: {exc}") from exc
        if cfg.tts_id is None:
            logger.warning("bhashini has no TTS voice for %s; captions only", tgt)
        self._configs[(src, tgt)] = cfg
        return cfg

    async def _post(self, url: str, *, payload: dict, headers: dict[str, str]) -> dict:
        assert self._http is not None
        async with self._http.post(url, json=payload, headers=headers, timeout=HTTP_TIMEOUT) as resp:
            if resp.status >= 400:
                text = (await resp.text())[:300]
                raise ProviderError(f"bhashini HTTP {resp.status}: {text}", status=resp.status)
            return await resp.json(content_type=None)
