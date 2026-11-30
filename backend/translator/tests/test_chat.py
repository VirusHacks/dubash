from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from chat import ChatError, ChatService
from chat_translate import Detection, TranslationError, TranslationResult


class FakeTransport:
    def __init__(self, humans: dict[str, str]) -> None:
        self.people = humans
        self.events: list[tuple[dict, list[str] | None]] = []

    def humans(self) -> dict[str, str]:
        return dict(self.people)

    async def send(self, event, to):
        self.events.append((event, to))

    def of(self, kind: str) -> list[dict]:
        return [e for e, _ in self.events if e["type"] == kind]


class FakeTranslator:
    """Translates by tagging text; per-target delays let tests reorder completions."""

    def __init__(self, delays: dict[str, float] | None = None, fail: set[str] | None = None) -> None:
        self.delays = delays or {}
        self.fail = fail or set()
        self.calls: list[tuple[str, str]] = []

    async def resolve(self, text, declared):
        return Detection(declared, True, "Latn")

    async def translate(self, text, src, target):
        self.calls.append((text, target))
        await asyncio.sleep(self.delays.get(text, 0))
        if target in self.fail:
            raise TranslationError("provider down")
        if src.lang == target:
            return TranslationResult(text, "bypass", 0)
        return TranslationResult(f"[{target}] {text}", "sarvam", 5)

    async def aclose(self):
        pass


def service(humans=None, **tr):
    t = FakeTransport(humans or {"aarav": "en", "meena": "ta"})
    return ChatService(t, FakeTranslator(**tr)), t


def req(text="Hello", cid="client-0001"):
    return json.dumps({"clientId": cid, "text": text})


async def settle(svc: ChatService):
    while svc._tasks:
        await asyncio.gather(*list(svc._tasks))


async def test_send_acks_at_once_then_translates_for_the_recipient():
    svc, t = service()
    ack = await svc.send("aarav", req("Can the deposit come down?"))
    assert ack["seq"] == 1 and not ack["duplicate"]
    # The ack doesn't wait for translation: the message event shows it pending.
    msg = t.of("message")[0]["message"]
    assert msg["from"] == "aarav" and msg["to"] == ["meena"]
    assert msg["translations"] == {"ta": {"status": "pending"}}
    await settle(svc)
    tr = t.of("translation")[0]
    assert tr["lang"] == "ta" and tr["translation"]["text"] == "[ta] Can the deposit come down?"


async def test_same_language_recipient_gets_no_translation_job():
    svc, t = service({"a": "hi", "b": "hi"})
    await svc.send("a", req("नमस्ते"))
    await settle(svc)
    assert t.of("message")[0]["message"]["translations"] == {"hi": {"status": "pending"}}
    assert t.of("translation")[0]["translation"]["provider"] == "bypass"


async def test_listener_on_original_voices_gets_the_original():
    svc, t = service({"a": "en", "b": "none"})
    await svc.send("a", req("hi"))
    await settle(svc)
    assert t.of("message")[0]["message"]["translations"] == {}
    assert t.of("translation") == []


async def test_duplicate_client_id_returns_the_same_message():
    svc, t = service()
    first = await svc.send("aarav", req("Hi", "dup-000001"))
    again = await svc.send("aarav", req("Hi", "dup-000001"))
    assert again["id"] == first["id"] and again["duplicate"]
    assert svc._seq == 1
    # the retried sender is re-sent the message so it can reconcile
    assert t.events[-1][1] == ["aarav"]


async def test_ordering_is_stable_when_translations_finish_out_of_order():
    svc, t = service(delays={"first": 0.05, "second": 0})
    a = await svc.send("aarav", req("first", "order-00001"))
    b = await svc.send("aarav", req("second", "order-00002"))
    await settle(svc)
    assert (a["seq"], b["seq"]) == (1, 2)
    done = [e["id"] for e in t.of("translation")]
    assert done == [b["id"], a["id"]]  # second finished first; seq still orders them


async def test_translation_failure_keeps_the_original_and_can_be_retried():
    svc, t = service(fail={"ta"})
    ack = await svc.send("aarav", req("Hello"))
    await settle(svc)
    assert t.of("translation")[-1]["translation"]["status"] == "failed"
    svc._tr.fail.clear()
    assert (await svc.retranslate("meena", json.dumps({"id": ack["id"], "lang": "ta"})))["status"] == "pending"
    await settle(svc)
    assert t.of("translation")[-1]["translation"] == {"status": "done", "text": "[ta] Hello", "provider": "sarvam"}


async def test_retranslate_into_a_new_language_after_a_switch():
    svc, t = service()
    ack = await svc.send("aarav", req("Hello"))
    await settle(svc)
    t.people["meena"] = "hi"  # Meenakshi switches to Hindi mid-call
    await svc.retranslate("meena", json.dumps({"id": ack["id"], "lang": "hi"}))
    await settle(svc)
    assert t.of("translation")[-1]["lang"] == "hi"
    nxt = await svc.send("aarav", req("Next", "next-000001"))
    assert "hi" in svc._messages[nxt["id"]].translations  # new messages use the new language


async def test_only_people_in_the_call_can_send_or_read():
    svc, _ = service()
    with pytest.raises(ChatError) as e:
        await svc.send("intruder", req())
    assert e.value.code == 403
    ack = await svc.send("aarav", req())
    with pytest.raises(ChatError):
        await svc.retranslate("intruder", json.dumps({"id": ack["id"], "lang": "ta"}))
    with pytest.raises(ChatError):
        await svc.sync("intruder", "{}")


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        ("not json", 400),
        (json.dumps({"clientId": "x", "text": "hi"}), 400),
        (json.dumps({"clientId": "valid-id-1", "text": "   "}), 400),
        (json.dumps({"clientId": "valid-id-1", "text": 5}), 400),
        (json.dumps({"clientId": "valid-id-1", "text": "a" * 2001}), 413),
    ],
)
async def test_input_validation(payload, code):
    svc, _ = service()
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", payload)
    assert e.value.code == code


async def test_text_is_kept_verbatim_except_control_characters():
    svc, t = service()
    await svc.send("aarav", req("<b>hi</b>\r\nline 2 😀 ₹500 on 5/12\x07"))
    assert t.of("message")[0]["message"]["text"] == "<b>hi</b>\nline 2 😀 ₹500 on 5/12"


async def test_rate_limit():
    svc, _ = service()
    for i in range(20):
        await svc.send("aarav", req(f"m{i}", f"rate-{i:06d}"))
    with pytest.raises(ChatError) as e:
        await svc.send("aarav", req("one too many", "rate-999999"))
    assert e.value.code == 429


async def test_receipts_only_from_recipients_and_never_go_backwards():
    svc, t = service()
    ack = await svc.send("aarav", req())
    await svc.receipt("aarav", json.dumps({"ids": [ack["id"]], "status": "read"}))  # sender can't
    assert t.of("receipt") == []
    await svc.receipt("meena", json.dumps({"ids": [ack["id"]], "status": "read"}))
    await svc.receipt("meena", json.dumps({"ids": [ack["id"]], "status": "delivered"}))
    receipts = t.of("receipt")
    assert len(receipts) == 1 and receipts[0]["status"] == "read"
    assert t.events[-1][1] != ["aarav"] or receipts[0]["by"] == "meena"


async def test_someone_who_joins_later_sees_earlier_messages_in_their_language():
    svc, t = service({"aarav": "en"})  # still ringing: nobody else here yet
    first = await svc.send("aarav", req("Are you there?", "early-00001"))
    await settle(svc)
    assert svc._messages[first["id"]].recipients == []
    t.people["meena"] = "ta"  # she answers
    out = await svc.sync("meena", json.dumps({"after": 0}))
    assert out["count"] == 1
    assert "meena" in svc._messages[first["id"]].recipients  # her read receipt now counts
    await settle(svc)
    tr = t.of("translation")[-1]
    assert (tr["lang"], tr["translation"]["text"]) == ("ta", "[ta] Are you there?")
    await svc.receipt("meena", json.dumps({"ids": [first["id"]], "status": "read"}))
    assert t.of("receipt")[-1]["by"] == "meena"


async def test_message_waits_for_a_language_published_just_after_joining():
    svc, t = service({"aarav": "en", "meena": ""})  # joined, language not published yet
    ack = await svc.send("aarav", req("Hello"))
    assert svc._messages[ack["id"]].translations == {}
    t.people["meena"] = "ta"
    svc.language_known("meena", "ta")
    await settle(svc)
    assert t.of("translation")[-1]["translation"]["text"] == "[ta] Hello"
    # A later switch doesn't retranslate on its own; the reader asks for it.
    svc.language_known("meena", "hi")
    await settle(svc)
    assert "hi" not in svc._messages[ack["id"]].translations


async def test_sync_replays_only_what_the_caller_missed():
    svc, t = service({"a": "en", "b": "ta", "c": "hi"})
    await svc.send("a", req("one", "sync-000001"))
    await svc.send("b", req("two", "sync-000002"))
    out = await svc.sync("c", json.dumps({"after": 1}))
    sync = t.of("sync")[-1]
    assert out == {"latestSeq": 2, "count": 1}
    assert [m["seq"] for m in sync["messages"]] == [2]
    assert t.events[-1][1] == ["c"]
