from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from engines.select import choose_engine

ALL = frozenset({"gemini", "bhashini", "sarvam"})


def test_auto_prefers_gemini_for_tamil_english():
    assert choose_engine("auto", "ta", "en", ALL) == "gemini"


def test_auto_uses_bhashini_where_gemini_has_gaps():
    assert choose_engine("auto", "or", "en", ALL) == "bhashini"
    assert choose_engine("auto", "en", "doi", ALL) == "bhashini"


def test_auto_falls_to_sarvam_without_bhashini_key():
    assert choose_engine("auto", "or", "en", frozenset({"gemini", "sarvam"})) == "sarvam"


def test_forced_sarvam():
    assert choose_engine("sarvam", "ta", "en", ALL) == "sarvam"


def test_forced_sarvam_allows_captions_only_target():
    # Sarvam can hear Tamil and translate to Dogri, but has no Dogri voice.
    assert choose_engine("sarvam", "ta", "doi", frozenset({"sarvam"})) == "sarvam"


def test_forced_sarvam_needs_source_stt_in_table():
    # Spanish isn't in Sarvam's table at all -> fall back to auto -> gemini.
    assert choose_engine("sarvam", "es", "hi", ALL) == "gemini"


def test_forced_engine_without_key_falls_back_to_auto():
    assert choose_engine("bhashini", "ta", "en", frozenset({"gemini"})) == "gemini"


def test_unknown_language_unservable():
    assert choose_engine("auto", "xx", "en", ALL) is None


def test_no_keys_unservable():
    assert choose_engine("auto", "ta", "en", frozenset()) is None


def test_unknown_mode_treated_as_auto():
    assert choose_engine("bogus", "ta", "en", ALL) == "gemini"
