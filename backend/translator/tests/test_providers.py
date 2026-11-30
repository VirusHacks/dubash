"""Provider request building / response parsing, against response shapes taken
from the Bhashini docs and from live Sarvam calls (2026-11-30). No network."""

from __future__ import annotations

import base64
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from audio import pcm16_to_wav
from engines.bhashini import (
    BhashiniProvider,
    build_compute_payload,
    build_config_payload,
    parse_compute,
    parse_config,
)
from engines.sarvam import SarvamProvider

PCM = (np.sin(np.arange(8000) / 5) * 3000).astype("<i2").tobytes()
WAV_22K_B64 = base64.b64encode(pcm16_to_wav(b"\x00\x00" * 22050, 22050)).decode()
WAV_24K_B64 = base64.b64encode(pcm16_to_wav(b"\x00\x00" * 2400, 24000)).decode()


def _config_resp(with_tts: bool = True) -> dict:
    tasks = [
        {"taskType": "asr", "config": [
            {"serviceId": "asr-or", "language": {"sourceLanguage": "or"}},
            {"serviceId": "asr-hi", "language": {"sourceLanguage": "hi"}},
        ]},
        {"taskType": "translation", "config": [
            {"serviceId": "nmt-x", "language": {"sourceLanguage": "or", "targetLanguage": "en"}},
        ]},
    ]
    if with_tts:
        tasks.append({"taskType": "tts", "config": [
            {"serviceId": "tts-en", "language": {"sourceLanguage": "en"},
             "supportedVoices": ["male", "female"]},
        ]})
    return {
        "pipelineResponseConfig": tasks,
        "pipelineInferenceAPIEndPoint": {
            "callbackUrl": "https://dhruva-api.bhashini.gov.in/services/inference/pipeline",
            "inferenceApiKey": {"name": "Authorization", "value": "secret-v"},
        },
    }


def test_bhashini_config_payload():
    p = build_config_payload("or", "en", "pipe-1")
    assert [t["taskType"] for t in p["pipelineTasks"]] == ["asr", "translation", "tts"]
    assert p["pipelineTasks"][1]["config"]["language"] == {
        "sourceLanguage": "or", "targetLanguage": "en"}
    assert p["pipelineTasks"][2]["config"]["language"] == {"sourceLanguage": "en"}
    assert p["pipelineRequestConfig"] == {"pipelineId": "pipe-1"}


def test_bhashini_parse_config():
    cfg = parse_config(_config_resp(), "or", "en")
    assert cfg.callback_url.endswith("/inference/pipeline")
    assert (cfg.auth_name, cfg.auth_value) == ("Authorization", "secret-v")
    assert (cfg.asr_id, cfg.nmt_id, cfg.tts_id) == ("asr-or", "nmt-x", "tts-en")
    assert cfg.tts_gender == "female"


def test_bhashini_parse_config_without_tts():
    cfg = parse_config(_config_resp(with_tts=False), "or", "en")
    assert cfg.tts_id is None


def test_bhashini_parse_config_missing_asr_raises():
    with pytest.raises(ValueError):
        parse_config(_config_resp(), "doi", "en")


def test_bhashini_compute_payload_and_parse():
    cfg = parse_config(_config_resp(), "or", "en")
    p = build_compute_payload(cfg, PCM, "or", "en")
    assert [t["taskType"] for t in p["pipelineTasks"]] == ["asr", "translation", "tts"]
    asr = p["pipelineTasks"][0]["config"]
    assert asr["serviceId"] == "asr-or"
    assert asr["audioFormat"] == "wav" and asr["samplingRate"] == 16000
    assert p["pipelineTasks"][2]["config"]["gender"] == "female"
    assert base64.b64decode(p["inputData"]["audio"][0]["audioContent"])[:4] == b"RIFF"

    resp = {"pipelineResponse": [
        {"taskType": "asr", "output": [{"source": "ନମସ୍କାର"}]},
        {"taskType": "translation", "output": [{"source": "ନମସ୍କାର", "target": "Hello"}]},
        {"taskType": "tts", "audio": [{"audioContent": WAV_22K_B64}]},
    ]}
    assert parse_compute(resp) == ("ନମସ୍କାର", "Hello", WAV_22K_B64)


def test_bhashini_compute_payload_captions_only_drops_tts():
    cfg = parse_config(_config_resp(with_tts=False), "or", "en")
    p = build_compute_payload(cfg, PCM, "or", "en")
    assert [t["taskType"] for t in p["pipelineTasks"]] == ["asr", "translation"]


async def test_bhashini_process_uses_cached_config(monkeypatch):
    prov = BhashiniProvider("user", "key", "pipe-1", http=None)
    calls: list[str] = []

    async def fake_post(url, *, payload, headers):
        calls.append(url)
        if "getModelsPipeline" in url:
            assert headers == {"userID": "user", "ulcaApiKey": "key"}
            return _config_resp()
        assert headers == {"Authorization": "secret-v"}
        return {"pipelineResponse": [
            {"taskType": "asr", "output": [{"source": "s"}]},
            {"taskType": "translation", "output": [{"target": "t"}]},
            {"taskType": "tts", "audio": [{"audioContent": WAV_22K_B64}]},
        ]}

    monkeypatch.setattr(prov, "_post", fake_post)
    r1 = await prov.process(PCM, "or", "en")
    r2 = await prov.process(PCM, "or", "en")
    assert sum("getModelsPipeline" in c for c in calls) == 1
    assert (r1.source_text, r1.target_text) == ("s", "t")
    assert abs(len(r2.pcm24k) // 2 - 24000) <= 1
    assert {"total"} <= set(r1.timings_ms)


async def test_sarvam_process(monkeypatch):
    prov = SarvamProvider("k", http=None)
    seen: dict[str, object] = {}

    async def fake_stt(wav, lang_code):
        seen["stt"] = lang_code
        return "வணக்கம்"

    async def fake_post_json(url, payload):
        if url.endswith("/translate"):
            seen["translate"] = payload
            return {"translated_text": "Hello"}
        seen["tts"] = payload
        return {"audios": [WAV_24K_B64]}

    monkeypatch.setattr(prov, "_stt", fake_stt)
    monkeypatch.setattr(prov, "_post_json", fake_post_json)
    r = await prov.process(PCM, "ta", "en")
    assert seen["stt"] == "ta-IN"
    assert seen["translate"]["source_language_code"] == "ta-IN"
    assert seen["translate"]["target_language_code"] == "en-IN"
    assert seen["translate"]["model"] == "sarvam-translate:v1"
    assert seen["tts"]["model"] == "bulbul:v3"
    assert seen["tts"]["speech_sample_rate"] == 24000
    assert (r.source_text, r.target_text) == ("வணக்கம்", "Hello")
    assert len(r.pcm24k) == 4800
    assert set(r.timings_ms) == {"stt", "translate", "tts", "total"}


async def test_sarvam_captions_only_target(monkeypatch):
    prov = SarvamProvider("k", http=None)

    async def fake_stt(wav, lang_code):
        return "hello"

    async def fake_post_json(url, payload):
        assert url.endswith("/translate"), "no TTS call for a target without a voice"
        return {"translated_text": "नमस्कार"}

    monkeypatch.setattr(prov, "_stt", fake_stt)
    monkeypatch.setattr(prov, "_post_json", fake_post_json)
    r = await prov.process(PCM, "en", "doi")
    assert r.pcm24k is None and r.target_text == "नमस्कार"


async def test_sarvam_empty_transcript_skips_rest(monkeypatch):
    prov = SarvamProvider("k", http=None)

    async def fake_stt(wav, lang_code):
        return "  "

    async def boom(url, payload):
        raise AssertionError("should not translate empty speech")

    monkeypatch.setattr(prov, "_stt", fake_stt)
    monkeypatch.setattr(prov, "_post_json", boom)
    r = await prov.process(PCM, "ta", "en")
    assert r.target_text == "" and r.pcm24k is None
