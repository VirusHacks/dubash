"""Final mix: narration, real call audio (Sarvam take 6 + Gemini take 5) at true timing, chill ambient bed."""
import json, wave
from pathlib import Path
import numpy as np
VP = Path(__file__).resolve().parents[1]
SR = 48000; DUR = 180.0; N = int(SR * DUR)
def load(p):
    with wave.open(str(p)) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
    return a
def save(p, st):
    with wave.open(str(p), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(st, -1, 1) * 32767).astype(np.int16).tobytes())
def rms_norm(a, db):
    v = a[np.abs(a) > 0.01]; r = np.sqrt(np.mean(v ** 2)) if len(v) else 1
    return a * (10 ** (db / 20) / r)
T = np.arange(N) / SR
def env(pts): ts, gs = zip(*pts); return np.interp(T, ts, gs).astype(np.float32)
NAR = {"n01": 0.8, "n02": 9.0, "n03": 17.7, "m04": 24.6, "m05": 33.8, "m06": 40.6, "m07": 62.4,
       "e01": 124.3, "c01": 137.8, "r01": 148.3, "n12": 175.3}
nar = np.zeros(N, np.float32); spans = []
for k, t in NAR.items():
    a = rms_norm(load(VP / f"audio/narration/{k}.wav"), -19); i = int(t * SR)
    nar[i:i + len(a)] += a[: N - i]; spans.append((t, t + len(a) / SR))
call = np.zeros((N, 2), np.float32)
def place(take, name, off, win, pan, db, duck=(), depth=0.55):
    a = rms_norm(load(VP / f"captures/multilingual-audio/{take}/{name}"), db)
    out = np.zeros(N, np.float32); s0 = int((win[0] - off) * SR); s1 = int((win[1] - off) * SR)
    seg = a[s0:s1]; out[int(win[0] * SR): int(win[0] * SR) + len(seg)] = seg
    g = np.ones(N, np.float32)
    for (a0, a1) in duck: g *= 1 - depth * env([(0, 0), (a0 - 0.15, 0), (a0 + 0.15, 1), (a1, 1), (a1 + 0.3, 0), (DUR, 0)])
    out *= g * env([(0, 0), (win[0], 0), (win[0] + 0.3, 1), (win[1] - 0.6, 1), (win[1], 0), (DUR, 0)])
    L, R = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    call[:, 0] += out * L * 1.2; call[:, 1] += out * R * 1.2
W6 = (70.3, 113.0); O6 = 37.9
TA = [(78.86, 83.81), (107.62, 110.71)]; EN = [(94.02, 98.61)]
place("take6", "A_aarav_mic_en.wav", O6, W6, -0.45, -21, TA)
place("take6", "B_meena_mic_ta.wav", O6, W6, 0.45, -21, EN)
place("take6", "B_hears_tamil_tx.wav", O6, W6, 0.35, -18)
place("take6", "A_hears_english_tx.wav", O6, W6, -0.35, -18)
W5 = (113.0, 124.0); O5 = 83.2   # Gemini take: translation overlaps the speaker (streaming)
place("take5", "A_aarav_mic_en.wav", O5, W5, -0.45, -21, [(117.58, 122.2)], depth=0.35)
place("take5", "B_hears_tamil_tx.wav", O5, W5, 0.35, -18)
# chill ambient bed: slow major-7 pads in a low register, soft tremolo, heavy low-pass
chords = [[98.0, 146.83, 196.0, 246.94], [87.31, 130.81, 174.61, 220.0], [110.0, 164.81, 196.0, 261.63], [82.41, 123.47, 164.81, 207.65]]
CH = 12.0; mus = np.zeros(N, np.float32)
for ci in range(int(DUR / CH) + 1):
    c = chords[ci % 4]; s = ci * CH
    w = np.clip(np.minimum((T - s + 3) / 5.0, (s + CH + 3 - T) / 5.0), 0, 1) ** 2
    if not w.any(): continue
    for j, f in enumerate(c):
        mus += 0.05 * (np.sin(2 * np.pi * f * T + j) + 0.25 * np.sin(2 * np.pi * 2 * f * T)) * w * (0.85 + 0.15 * np.sin(2 * np.pi * 0.11 * T + j))
k = 96; mus = np.convolve(mus, np.ones(k) / k, mode="same").astype(np.float32)
mus = rms_norm(mus, -29)
speech = np.zeros(N, np.float32)
for s, e in spans: speech[int(s * SR):int(e * SR)] = 1
duck = np.convolve(speech, np.ones(SR // 2) / (SR // 2), mode="same")
mus *= (1 - 0.55 * np.clip(duck * 1.5, 0, 1)) * env([(0, 0), (2.0, 1), (69.8, 1), (70.8, 0.08), (123.6, 0.08), (124.6, 1), (176, 1), (178.0, 1.1), (180, 0)])
save(VP / "hyperframes-project/assets/narration.wav", np.stack([nar, nar], 1))
save(VP / "hyperframes-project/assets/call.wav", call)
save(VP / "hyperframes-project/assets/music.wav", np.stack([mus, np.roll(mus, 720)], 1))
print({k: [round(a, 2), round(b, 2)] for k, (a, b) in zip(NAR, spans)}, float(np.abs(call).max()))
