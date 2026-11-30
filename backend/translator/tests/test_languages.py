"""The language table is shared by the frontend picker and the agent's engine
selection, so both copies must stay identical and encode the verified support
matrix (Gemini docs + Sarvam docs, checked 2026-11-30)."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from languages import LANGUAGES, get_language  # noqa: E402


def test_json_copies_identical():
    agent_copy = (ROOT / "src" / "languages.json").read_bytes()
    repo = ROOT.parents[1]
    web_copy = (repo / "frontend" / "web" / "src" / "lib" / "languages.json").read_bytes()
    mobile_copy = (repo / "mobile" / "src" / "lib" / "languages.json").read_bytes()
    assert agent_copy == web_copy
    assert agent_copy == mobile_copy


def test_gemini_gaps():
    for code in ["or", "as", "kok", "mai", "ks", "mni", "brx", "doi", "sat", "sa"]:
        assert LANGUAGES[code].gemini is False, code
        assert LANGUAGES[code].bhashini is True, code
    for code in ["ta", "te", "hi", "en"]:
        assert LANGUAGES[code].gemini is True, code


def test_sarvam_tts_set():
    tts = {c for c, lang in LANGUAGES.items() if lang.sarvam and lang.sarvam.tts}
    assert tts == {"en", "hi", "bn", "ta", "te", "kn", "ml", "mr", "gu", "pa", "or"}


def test_all_22_scheduled_languages_present():
    scheduled = {
        "as", "bn", "brx", "doi", "gu", "hi", "kn", "ks", "kok", "mai", "ml",
        "mni", "mr", "ne", "or", "pa", "sa", "sat", "sd", "ta", "te", "ur",
    }
    india = {c for c, lang in LANGUAGES.items() if lang.group == "india"}
    assert scheduled <= india


def test_get_language_unknown():
    assert get_language("xx") is None
    assert get_language("ta").native_name == "தமிழ்"
