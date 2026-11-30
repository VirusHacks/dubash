"""Hidden LiveKit participant that records every audio track in a Dubash room
(the speakers' mics and the translator's tx:<speaker>:<lang> tracks) on one
clock, plus the lk.translation caption stream. Nothing is altered: this is the
audio the browsers receive."""
import asyncio, json, os, sys, time, wave
from pathlib import Path
import numpy as np
from dotenv import load_dotenv
from livekit import api, rtc
ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / "backend/translator/.env.local")
ROOM, OUT, SECS = sys.argv[1], Path(sys.argv[2]), float(sys.argv[3])
OUT.mkdir(parents=True, exist_ok=True)
SR = 48000
T0 = None
bufs, meta, caps = {}, {}, []

async def record(track, pub, part):
    name = f"{part.identity}__{pub.name or track.sid}".replace(":", "_")
    meta[name] = {"participant": part.identity, "track": pub.name, "attrs": dict(pub.track.__dict__.get('_attrs', {})) if False else {}}
    buf = np.zeros(int(SR * (SECS + 5)), dtype=np.int16)
    bufs[name] = buf
    pos = None
    async for ev in rtc.AudioStream(track, sample_rate=SR, num_channels=1):
        fr = ev.frame
        data = np.frombuffer(fr.data, dtype=np.int16)
        now = int((time.monotonic() - T0) * SR)
        if pos is None or abs(now - len(data) - pos) > SR // 10:
            pos = max(0, now - len(data))
        end = min(len(buf), pos + len(data))
        buf[pos:end] = data[: end - pos]
        pos = end

async def main():
    global T0
    tok = (api.AccessToken().with_identity("rec-" + str(int(time.time()))).with_name("recorder")
           .with_grants(api.VideoGrants(room_join=True, room=ROOM, hidden=True, can_publish=False, can_publish_data=True, can_subscribe=True)).to_jwt())
    room = rtc.Room()
    tasks = []
    @room.on("track_subscribed")
    def _sub(track, pub, part):
        if track.kind == rtc.TrackKind.KIND_AUDIO:
            print(f"[{time.monotonic()-T0:6.2f}] sub {part.identity} {pub.name}", flush=True)
            tasks.append(asyncio.ensure_future(record(track, pub, part)))
    def _caps(reader, identity):
        async def go():
            t = time.monotonic() - T0
            text = await reader.read_all()
            a = reader.info.attributes or {}
            caps.append({"t": round(t, 3), "t_end": round(time.monotonic() - T0, 3), "src": a.get("source_identity"),
                         "lang": a.get("target_lang"), "final": a.get("final"), "text": text})
            if text: print(f"[{t:6.2f}] cap {a.get('source_identity')}->{a.get('target_lang')} {a.get('final')}: {text}", flush=True)
        asyncio.ensure_future(go())
    room.register_text_stream_handler("lk.translation", _caps)
    T0 = time.monotonic()
    (OUT / "t0_wall.txt").write_text(str(time.time()))
    await room.connect(os.environ["LIVEKIT_URL"], tok)
    print("recorder connected", flush=True)
    await asyncio.sleep(SECS)
    agents = [p for p in room.remote_participants.values() if p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_AGENT]
    if agents:
        try:
            t = time.monotonic() - T0
            res = await room.local_participant.perform_rpc(destination_identity=agents[0].identity, method="dubash.summary", payload="", response_timeout=40)
            (OUT / "summary.json").write_text(json.dumps({"requested_at": round(t,2), "answered_at": round(time.monotonic()-T0,2), "result": json.loads(res or "{}")}, ensure_ascii=False, indent=1))
            print("summary:", res[:600], flush=True)
        except Exception as e:
            print("summary failed", e, flush=True)
    await room.disconnect()
    for n, b in bufs.items():
        last = np.nonzero(b)[0]
        b = b[: (last[-1] + SR) if len(last) else SR]
        with wave.open(str(OUT / f"{n}.wav"), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(b.tobytes())
    (OUT / "captions.json").write_text(json.dumps(caps, ensure_ascii=False, indent=1))
    print("saved", list(bufs), flush=True)
asyncio.run(main())
