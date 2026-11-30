"""Post-process approved ChatGPT-generated assets.

* Light-background 3D objects: per-channel gain so the sampled background maps exactly onto the
  locked canvas token (#F7F7F2), then trim to content with padding. Lets assets sit on the slide
  canvas with no visible rectangle edge.
* Photography: resized/encoded only (no colour manipulation).

Writes Dubash_Assets/<name>.jpg plus Dubash_Assets/manifest_dims.json (pixel sizes, for layout).
Usage: python process_assets.py            (process everything in ASSETS)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "work" / "gen"
OUT = ROOT / "Dubash_Assets"
TOKENS = json.loads((ROOT / "Dubash_Design_System.json").read_text())
CANVAS = np.array([int(TOKENS["colors"]["canvas"][i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)

# name -> (source file, mode, trim padding fraction, max long edge px)
ASSETS = {}


FADE_TOP = {}
WHITE = np.array([255.0, 255.0, 255.0], dtype=np.float32)
WHITE_VARIANTS = {"arch_gemini", "arch_sarvam", "arch_intel", "arch_trust", "arch_monitor"}
FADE_BOTTOM = {}
DARK = np.array([int(TOKENS["colors"]["dark"][i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def register(name, src, mode="object", pad=0.06, max_px=1600, fade_top=0.0, fade_bottom=None):
    ASSETS[name] = (src, mode, pad, max_px)
    if fade_top:
        FADE_TOP[name] = fade_top
    if fade_bottom:  # (start_frac, end_frac): blend into the dark-surface token
        FADE_BOTTOM[name] = fade_bottom


def bg_estimate(a):
    h, w, _ = a.shape
    k = max(4, min(h, w) // 40)
    patches = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:], a[:k, w // 2 - k:w // 2 + k], a[-k:, w // 2 - k:w // 2 + k]]
    return np.median(np.concatenate([p.reshape(-1, 3) for p in patches]), axis=0)


def bg_model(a):
    """Quadratic surface fitted to a border band of pixels -> per-pixel background estimate."""
    h, w, _ = a.shape
    k = max(6, min(h, w) // 30)
    mask = np.zeros((h, w), bool)
    mask[:k] = mask[-k:] = True
    mask[:, :k] = mask[:, -k:] = True
    ys, xs = np.nonzero(mask)
    sel = np.random.default_rng(0).choice(len(xs), size=min(20000, len(xs)), replace=False)
    ys, xs = ys[sel], xs[sel]
    vals = a[ys, xs]
    # drop border pixels that belong to the subject (far from the median)
    med = np.median(vals, axis=0)
    keep = np.abs(vals - med).max(axis=1) < 14
    ys, xs, vals = ys[keep], xs[keep], vals[keep]
    u, v = xs / w, ys / h
    A = np.stack([np.ones_like(u), u, v, u * u, v * v, u * v], 1)
    coef = np.linalg.lstsq(A, vals, rcond=None)[0]
    U, V = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
    G = np.stack([np.ones_like(U), U, V, U * U, V * V, U * V], -1)
    return G @ coef, med


def normalise(a, target=CANVAS, feather=0.0):
    bg, med = bg_model(a)
    out = np.clip(a * (target / np.maximum(bg, 1)), 0, 255)
    return (feather_edges(out, target, feather) if feather else out), med


def feather_edges(out, target, feather=0.035):
    """Blend the outer frame into the exact target colour so no rectangle edge can show."""
    h, w, _ = out.shape
    f = max(2, int(min(h, w) * feather))
    ry = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / f, 0, 1)
    rx = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / f, 0, 1)
    m = np.minimum(ry[:, None], rx[None, :])[..., None] ** 1.5
    return target * (1 - m) + out * m


def trim_box(a, pad):
    diff = np.abs(a - CANVAS).max(axis=2)
    ys, xs = np.where(diff > 10)
    h, w = diff.shape
    if len(xs) == 0:
        return 0, 0, w, h
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    p = int(max(x1 - x0, y1 - y0) * pad)
    return max(0, x0 - p), max(0, y0 - p), min(w, x1 + p), min(h, y1 + p)


def process(name):
    src, mode, pad, max_px = ASSETS[name]
    im = Image.open(GEN / src).convert("RGB")
    a = np.asarray(im).astype(np.float32)
    info = {"src": src, "mode": mode}
    if mode == "object":
        a, bg = normalise(a)
        info["bg_before"] = [round(float(v), 1) for v in bg]
        if pad is not None:
            x0, y0, x1, y1 = trim_box(a, pad)
            a = a[y0:y1, x0:x1]
        a = feather_edges(a, CANVAS)
    elif mode == "objectfull":  # normalise but keep full frame
        a, bg = normalise(a, feather=0.02)
        info["bg_before"] = [round(float(v), 1) for v in bg]
    if name in FADE_TOP:  # dissolve elements cut by the top frame edge into the canvas
        n = int(a.shape[0] * FADE_TOP[name])
        ramp = np.linspace(0, 1, n)[:, None, None] ** 1.6
        a[:n] = CANVAS * (1 - ramp) + a[:n] * ramp
    if name in FADE_BOTTOM:
        h = a.shape[0]
        y0, y1 = (int(h * f) for f in FADE_BOTTOM[name])
        ramp = (np.linspace(0, 1, y1 - y0)[:, None, None]) ** 1.3
        a[y0:y1] = a[y0:y1] * (1 - ramp) + DARK * ramp
        a[y1:] = DARK
    out = Image.fromarray(a.astype(np.uint8))
    if name.startswith("impact_"):  # one shared editorial grade for the impact series
        from PIL import ImageEnhance
        out = ImageEnhance.Color(out).enhance(0.8)
        info["grade"] = "saturation x0.8 (series grade)"
    if max(out.size) > max_px:
        s = max_px / max(out.size)
        out = out.resize((round(out.width * s), round(out.height * s)), Image.LANCZOS)
    dst = OUT / f"{name}.jpg"
    out.save(dst, quality=92, optimize=True, progressive=True)
    if name in WHITE_VARIANTS:  # same asset, background matched to the white card surface
        raw = np.asarray(Image.open(GEN / src).convert("RGB")).astype(np.float32)
        wv, _ = normalise(raw, target=WHITE)
        x0, y0, x1, y1 = trim_box(np.clip(raw * (CANVAS / np.maximum(bg_model(raw)[0], 1)), 0, 255), pad)
        wv = feather_edges(wv[y0:y1, x0:x1], WHITE)
        wimg = Image.fromarray(wv.astype(np.uint8)).resize(out.size, Image.LANCZOS)
        wimg.save(OUT / f"{name}_w.jpg", quality=92, optimize=True, progressive=True)
    info.update({"w": out.width, "h": out.height, "file": dst.name})
    return info


def main():
    from dubash.code.dubash.presentation.src.asset_list import register_all  # noqa: E402  (keeps the list editable separately)
    register_all(register)
    OUT.mkdir(exist_ok=True)
    man_path = OUT / "manifest_dims.json"
    man = json.loads(man_path.read_text()) if man_path.exists() else {}
    names = sys.argv[1:] or list(ASSETS)
    for n in names:
        if not (GEN / ASSETS[n][0]).exists():
            print("missing", n)
            continue
        man[n] = process(n)
        if n in WHITE_VARIANTS:
            man[n + "_w"] = {**man[n], "file": f"{n}_w.jpg", "variant": "white background"}
        print(n, man[n]["w"], man[n]["h"])
    # Derived: source-speech waveform in the secondary-ink tone (same shape, neutral colour)
    if (OUT / "waveform.jpg").exists() and ("waveform" in names or not (OUT / "waveform_src.jpg").exists()):
        a = np.asarray(Image.open(OUT / "waveform.jpg").convert("RGB")).astype(np.float32)
        ink2 = np.array([int(TOKENS["colors"]["ink2"][i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)
        t = np.clip(np.abs(a - CANVAS).max(axis=2) / 140.0, 0, 1)[..., None]  # strength of the bar
        b = CANVAS * (1 - t * 0.85) + ink2 * (t * 0.85)
        Image.fromarray(b.astype(np.uint8)).save(OUT / "waveform_src.jpg", quality=92)
        man["waveform_src"] = {**man["waveform"], "file": "waveform_src.jpg", "derived": "waveform tinted to ink2"}
    # Derived: long seamless strips (original + mirrored copy) so timeline tracks can be cover-cropped
    for base in ("waveform", "waveform_src"):
        if (OUT / f"{base}.jpg").exists():
            im = Image.open(OUT / f"{base}.jpg").convert("RGB")
            long = Image.new("RGB", (im.width * 2, im.height))
            long.paste(im, (0, 0)); long.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (im.width, 0))
            long.save(OUT / f"{base}_long.jpg", quality=92)
            man[f"{base}_long"] = {"file": f"{base}_long.jpg", "w": long.width, "h": long.height, "derived": f"{base} + mirror"}
    man_path.write_text(json.dumps(man, indent=2))


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).parent))
    main()
