"""In-memory transcript of a call's translated captions, for the end-of-call summary.

Lives only as long as the room's worker process; nothing is written to disk.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class Line:
    speaker: str
    target_lang: str
    text: str


class TranscriptLog:
    def __init__(self) -> None:
        self._lines: list[Line] = []
        self._open: dict[tuple[str, str], int] = {}  # (speaker, lang) -> index still growing

    def add(self, speaker: str, target_lang: str, text: str, *, final: bool) -> None:
        key = (speaker, target_lang)
        text = text.strip()
        if text:
            idx = self._open.get(key)
            if idx is None:
                self._lines.append(Line(speaker, target_lang, text))
                if not final:
                    self._open[key] = len(self._lines) - 1
            else:
                self._lines[idx].text = f"{self._lines[idx].text} {text}".strip()
        if final:
            self._open.pop(key, None)

    def lines(self) -> list[Line]:
        return list(self._lines)


_LOGS: dict[str, TranscriptLog] = {}


def log_for(room_name: str) -> TranscriptLog:
    return _LOGS.setdefault(room_name, TranscriptLog())


def drop_log(room_name: str) -> None:
    _LOGS.pop(room_name, None)
