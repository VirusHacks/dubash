"""Builds the three 180 s audio stems for the film.
- narration.wav : TTS narration placed on the timeline
- call.wav      : the REAL call audio (mics + translator output) at its true timing
- music.wav     : synthesized ambient bed, ducked under speech
Gains are changed; timing of the call audio is never changed."""
import json, wave
from pathlib import Path
import numpy as np
VP = Path(__file__).resolve().parents[1]
SR = 48000; DUR = 180.0; N = int(SR * DUR)
def load(p):
    with wave.open(str(p)) as w:
        assert w.getframerate() == SR, (p, w.getframerate())
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
    return a
def save(p, st):
    st = np.clip(st, -1, 1)
    with wave.open(str(p), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())
def rms_norm(a, target_db):
    v = a[np.abs(a) > 0.01]; r = np.sqrt(np.mean(v ** 2)) if len(v) else 1
    return a * (10 ** (target_db / 20) / r)
def env(points):
    """piecewise-linear gain envelope from [(t, g)]"""
    t = np.arange(N) / SR; ts, gs = zip(*points); return np.interp(t, ts, gs).astype(np.float32)

# ---------------- narration ----------------
NAR = {"n01": 0.8, "n02": 9.0, "n03": 17.7, "n04": 24.3, "n05": 31.0, "n06": 41.6, "n07": 55.6,
       "n08": 113.0, "n09": 126.0, "n10": 145.5, "n11": 164.4, "n12": 175.0}
nar = np.zeros(N, np.float32); spans = []
for k, t in NAR.items():
    a = rms_norm(load(VP / f"audio/narration/{k}.wav"), -19); i = int(t * SR)
    nar[i:i + len(a)] += a[: N - i]; spans.append((t, t + len(a) / SR))
json.dump({k: [round(s, 2), round(e, 2)] for k, (s, e) in zip(NAR, spans)}, open(VP / "audio/narration_spans.json", "w"), indent=1)

# ---------------- real call ----------------
C = VP / "captures/multilingual-audio/take5"
OFF = 35.5            # comp time = screen/recording time + OFF
WIN = (64.5, 112.5)   # comp window of the exchange
call = np.zeros((N, 2), np.float32)
def place(name, pan, gain_db, duck_spans=()):
    a = rms_norm(load(C / name), gain_db)
    out = np.zeros(N, np.float32)
    s0 = int((WIN[0] - OFF) * SR); s1 = int((WIN[1] - OFF) * SR)
    seg = a[s0:s1]; out[int(WIN[0] * SR): int(WIN[0] * SR) + len(seg)] = seg
    g = np.ones(N, np.float32)
    for (a0, a1) in duck_spans:   # lower source while its translation overlaps (gain only)
        g *= 1 - 0.55 * env([(0, 0), (a0 - 0.15, 0), (a0 + 0.15, 1), (a1, 1), (a1 + 0.3, 0), (DUR, 0)])
    out *= g
    fade = env([(0, 0), (WIN[0], 0), (WIN[0] + 0.4, 1), (WIN[1] - 0.6, 1), (WIN[1], 0), (DUR, 0)])
    out *= fade
    L, R = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    call[:, 0] += out * L * 1.2; call[:, 1] += out * R * 1.2
# translation spans in comp time (measured, see LATENCY_EVIDENCE.md)
TA = [(69.88, 74.50), (95.29, 98.02)]; EN = [(81.97, 87.87), (107.42, 111.62)]
place("A_aarav_mic_en.wav", -0.45, -21, TA)
place("B_meena_mic_ta.wav", 0.45, -21, EN)
place("B_hears_tamil_tx.wav", 0.35, -18)
place("A_hears_english_tx.wav", -0.35, -18)

# ---------------- music ----------------
t = np.arange(N) / SR
def tone(f, amp): return amp * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t + 0.4))
chords = [[220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 349.23], [130.81, 196.0, 261.63, 329.63], [196.0, 246.94, 293.66, 392.0]]
CH = 8.0; mus = np.zeros(N, np.float32)
for ci in range(int(DUR / CH) + 1):
    c = chords[ci % 4]; s = ci * CH
    w = np.clip(np.minimum((t - s + 1.5) / 3.0, (s + CH + 1.5 - t) / 3.0), 0, 1) ** 2
    if not w.any(): continue
    for f in c: mus += (tone(f / 2, 0.05) + tone(f, 0.035)) * w
    mus += 0.012 * np.sin(2 * np.pi * c[2] * 4 * t) * w * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t))
# gentle lowpass via moving average
k = 24; mus = np.convolve(mus, np.ones(k) / k, mode="same").astype(np.float32)
mus = rms_norm(mus, -24)
speech = np.zeros(N, np.float32)
for s, e in spans: speech[int(s * SR):int(e * SR)] = 1
duck = np.convolve(speech, np.ones(SR // 2) / (SR // 2), mode="same")
g = 1 - 0.62 * np.clip(duck * 1.5, 0, 1)
g *= env([(0, 0), (1.5, 1), (64.0, 1), (65.0, 0.12), (112.0, 0.12), (113.0, 1), (176, 1), (178.5, 1.25), (180, 0)])
mus *= g
musst = np.stack([mus, np.roll(mus, 480)], 1)

save(VP / "hyperframes-project/assets/narration.wav", np.stack([nar, nar], 1))
save(VP / "hyperframes-project/assets/call.wav", call)
save(VP / "hyperframes-project/assets/music.wav", musst)
print("spans", json.load(open(VP / "audio/narration_spans.json")))
print("peaks", float(np.abs(nar).max()), float(np.abs(call).max()), float(np.abs(musst).max()))
