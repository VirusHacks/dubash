"""Language support table shared with the frontend (languages.json).

Each entry says which translation engines can handle the language. The router's
engine selection (engines/select.py) reads this; the frontend picker reads the
identical copy at frontend/web/src/lib/languages.json.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class SarvamSupport:
    code: str  # Sarvam's BCP-47 code, e.g. "ta-IN"
    stt: bool
    tts: bool


@dataclass(frozen=True)
class Language:
    code: str
    name: str
    native_name: str
    group: str  # "india" | "world"
    gemini: bool
    bhashini: bool
    bhashini_code: str
    sarvam: SarvamSupport | None


def _load() -> dict[str, Language]:
    raw = json.loads((Path(__file__).with_name("languages.json")).read_text("utf-8"))
    out: dict[str, Language] = {}
    for e in raw["languages"]:
        sv = e.get("sarvam")
        out[e["code"]] = Language(
            code=e["code"],
            name=e["name"],
            native_name=e["nativeName"],
            group=e["group"],
            gemini=bool(e["gemini"]),
            bhashini=bool(e["bhashini"]),
            bhashini_code=e.get("bhashiniCode", e["code"]),
            sarvam=SarvamSupport(sv["code"], bool(sv["stt"]), bool(sv["tts"]))
            if sv
            else None,
        )
    return out


LANGUAGES: dict[str, Language] = _load()


def get_language(code: str) -> Language | None:
    return LANGUAGES.get(code)
