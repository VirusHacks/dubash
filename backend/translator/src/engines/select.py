"""Pick which engine translates a (speaker language -> target language) pair."""

from __future__ import annotations

from languages import get_language

ENGINE_MODES = ("auto", "bhashini", "sarvam")

# Auto order: Gemini's continuous speech-to-speech first, then the cascades.
_AUTO_ORDER = ("gemini", "bhashini", "sarvam")


def _eligible(engine: str, src: str, tgt: str) -> bool:
    s, t = get_language(src), get_language(tgt)
    if s is None or t is None:
        return False
    if engine == "gemini":
        return s.gemini and t.gemini
    if engine == "bhashini":
        return s.bhashini and t.bhashini
    if engine == "sarvam":
        # Needs to hear the source; target may lack a voice (captions-only).
        return bool(s.sarvam and s.sarvam.stt and t.sarvam)
    return False


def choose_engine(
    mode: str, speaker_lang: str, target_lang: str, available: frozenset[str]
) -> str | None:
    """Return "gemini" | "bhashini" | "sarvam", or None if nothing can serve.

    A forced mode that can't serve the pair (no key / no language support)
    falls back to auto rather than leaving the listener with nothing.
    """
    if (
        mode in ("bhashini", "sarvam")
        and mode in available
        and _eligible(mode, speaker_lang, target_lang)
    ):
        return mode
    for engine in _AUTO_ORDER:
        if engine in available and _eligible(engine, speaker_lang, target_lang):
            return engine
    return None
