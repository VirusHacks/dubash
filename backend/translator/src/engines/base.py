"""Shared contract for cascade providers (speech -> text -> translation -> speech)."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Protocol

import aiohttp

HTTP_TIMEOUT = aiohttp.ClientTimeout(total=20)


class ProviderError(RuntimeError):
    """A provider call failed; the cascade drops that utterance and carries on."""

    def __init__(self, message: str, *, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


@dataclass
class CascadeResult:
    source_text: str
    target_text: str
    pcm24k: bytes | None  # None -> captions only (no voice for the target, or nothing said)
    timings_ms: dict[str, int] = field(default_factory=dict)


class Provider(Protocol):
    name: str

    async def process(self, pcm16k: bytes, src: str, tgt: str) -> CascadeResult: ...


class Stopwatch:
    """Collects per-stage durations in ms for the latency log."""

    def __init__(self) -> None:
        self._t0 = time.perf_counter()
        self._last = self._t0
        self.timings: dict[str, int] = {}

    def lap(self, name: str) -> None:
        now = time.perf_counter()
        self.timings[name] = int((now - self._last) * 1000)
        self._last = now

    def done(self) -> dict[str, int]:
        self.timings["total"] = int((time.perf_counter() - self._t0) * 1000)
        return self.timings
