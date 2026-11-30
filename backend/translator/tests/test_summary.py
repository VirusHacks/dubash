from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from summary import build_prompt, parse_summary, summarize
from transcript import TranscriptLog, drop_log, log_for


def test_transcript_merges_chunks_until_final():
    log = TranscriptLog()
    log.add("alice", "ta", "Can the deposit", final=False)
    log.add("alice", "ta", "come down?", final=False)
    log.add("alice", "ta", "", final=True)
    log.add("bob", "en", "Yes, 15,000 rupees.", final=True)
    log.add("alice", "ta", "Thank you", final=False)
    assert [(line.speaker, line.target_lang, line.text) for line in log.lines()] == [
        ("alice", "ta", "Can the deposit come down?"),
        ("bob", "en", "Yes, 15,000 rupees."),
        ("alice", "ta", "Thank you"),
    ]


def test_logs_are_per_room():
    a, b = log_for("room-a"), log_for("room-b")
    a.add("x", "hi", "hello", final=True)
    assert len(log_for("room-a").lines()) == 1
    assert len(b.lines()) == 0
    drop_log("room-a")
    assert len(log_for("room-a").lines()) == 0


def test_prompt_names_languages_and_rules():
    log = TranscriptLog()
    log.add("alice", "ta", "வைப்புத்தொகை 15,000", final=True)
    prompt = build_prompt(log.lines(), {"alice": "Alice"}, ["hi", "ta"])
    assert "Alice" in prompt
    assert '"hi"' in prompt and '"ta"' in prompt
    assert "15,000" in prompt
    assert "Never invent" in prompt


def test_parse_summary_handles_code_fences_and_missing_langs():
    raw = '```json\n{"hi": "किराया 15,000", "ta": "வாடகை 15,000", "xx": "?"}\n```'
    assert parse_summary(raw, ["hi", "ta", "bn"]) == {"hi": "किराया 15,000", "ta": "வாடகை 15,000"}
    assert parse_summary("not json", ["hi"]) == {}


async def test_summarize_calls_gemini_and_parses(monkeypatch):
    log = TranscriptLog()
    log.add("alice", "hi", "Rent is 15,000", final=True)
    seen = {}

    async def fake_post(url, *, payload, api_key):
        seen["url"], seen["payload"], seen["key"] = url, payload, api_key
        text = json.dumps({"hi": "किराया 15,000", "en": "Rent is 15,000"})
        return {"candidates": [{"content": {"parts": [{"text": text}]}}]}

    import summary

    monkeypatch.setattr(summary, "_post", fake_post)
    out = await summarize(log.lines(), {"alice": "Alice"}, ["hi", "en"], api_key="k")
    assert out == {"hi": "किराया 15,000", "en": "Rent is 15,000"}
    assert seen["key"] == "k"
    assert seen["url"].endswith(":generateContent")
    assert seen["payload"]["generationConfig"]["responseMimeType"] == "application/json"


async def test_summarize_empty_transcript_skips_api(monkeypatch):
    import summary

    async def boom(*a, **k):
        raise AssertionError("no API call for an empty call")

    monkeypatch.setattr(summary, "_post", boom)
    assert await summarize([], {}, ["hi"], api_key="k") == {}


async def test_summarize_without_key_returns_empty():
    log = TranscriptLog()
    log.add("a", "hi", "x", final=True)
    assert await summarize(log.lines(), {}, ["hi"], api_key=None) == {}


@pytest.fixture(autouse=True)
def _clean_logs():
    yield
    for name in ("room-a", "room-b"):
        drop_log(name)


async def test_summarize_falls_back_to_next_model_when_busy(monkeypatch):
    import summary

    log = TranscriptLog()
    log.add("a", "hi", "x", final=True)
    tried = []

    async def flaky(url, *, payload, api_key):
        tried.append(url.split("/models/")[1].split(":")[0])
        if len(tried) == 1:
            return {}  # 503 high demand -> _post returns {}
        return {"candidates": [{"content": {"parts": [{"text": '{"hi": "ठीक"}'}]}}]}

    monkeypatch.setattr(summary, "_post", flaky)
    assert await summarize(log.lines(), {}, ["hi"], api_key="k") == {"hi": "ठीक"}
    assert tried == list(summary.SUMMARY_MODELS[:2])


async def test_summarize_treats_timeouts_as_unavailable(monkeypatch):
    import asyncio

    import summary

    log = TranscriptLog()
    log.add("a", "hi", "x", final=True)
    calls = []

    class SlowSession:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        def post(self, url, **k):
            calls.append(url)
            raise asyncio.TimeoutError

    monkeypatch.setattr(summary.aiohttp, "ClientSession", SlowSession)
    assert await summarize(log.lines(), {}, ["hi"], api_key="k") == {}
    assert len(calls) == len(summary.SUMMARY_MODELS)
