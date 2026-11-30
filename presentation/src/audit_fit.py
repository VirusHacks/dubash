"""Text-fit audit using the real Poppins/Gagalin metrics.

For every text box: wraps each paragraph with the actual glyph advances (PIL) at the run's size
and checks the wrapped height against the box (line pitch = 1.5em x lnSpc, conservative across
LibreOffice and PowerPoint). Also flags words wider than the box and characters missing from the
font's cmap (which would trigger a silent fallback font).

Usage: python src/audit_fit.py [deck.pptx]  -> prints issues, exit 1 if any.
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import ImageFont
from pptx import Presentation
from pptx.util import Emu

ROOT = Path(__file__).resolve().parent.parent
FONTS = {
    ("Poppins", False): "Poppins-Regular.ttf",
    ("Poppins", True): "Poppins-Bold.ttf",
    ("Poppins Medium", False): "Poppins-Medium.ttf",
    ("Poppins SemiBold", False): "Poppins-SemiBold.ttf",
    ("Gagalin", False): "Gagalin-Regular.otf",
}
PITCH = {"Gagalin": 1.25}
_cache, _cmaps = {}, {}


def font(name, bold, size):
    key = (name, bold, size)
    if key not in _cache:
        f = FONTS.get((name, bold)) or FONTS.get((name, False))
        _cache[key] = ImageFont.truetype(str(ROOT / "fonts" / f), int(size * 20))  # 20 px per pt
        _cmaps[f] = TTFont(str(ROOT / "fonts" / f)).getBestCmap()
    return _cache[key], _cmaps[FONTS.get((name, bold)) or FONTS.get((name, False))]


def para_runs(p, defaults):
    out = []
    for r in p.runs:
        f = r.font
        name = f.name or defaults["name"]
        size = (f.size.pt if f.size else defaults["size"])
        bold = bool(f.bold)
        out.append((r.text, name, size, bold))
    return out


def lnspc(p):
    pPr = p._p.pPr
    if pPr is not None:
        el = pPr.find("{http://schemas.openxmlformats.org/drawingml/2006/main}lnSpc")
        if el is not None:
            pct = el.find("{http://schemas.openxmlformats.org/drawingml/2006/main}spcPct")
            if pct is not None:
                return int(pct.get("val")) / 100000
    return 1.0


def spc_after(p):
    pPr = p._p.pPr
    if pPr is not None:
        el = pPr.find("{http://schemas.openxmlformats.org/drawingml/2006/main}spcAft")
        if el is not None:
            pts = el.find("{http://schemas.openxmlformats.org/drawingml/2006/main}spcPts")
            if pts is not None:
                return int(pts.get("val")) / 100
    return 0.0


def measure(tf, width_pt):
    total, issues = 0.0, []
    for p in tf.paragraphs:
        runs = para_runs(p, {"name": "Poppins", "size": 11})
        if not runs:
            total += 11 * 1.5 * lnspc(p)
            continue
        size = max(r[2] for r in runs)
        name = runs[0][1]
        # tokenise into (word, font) keeping run fonts; breaks only on spaces / explicit newlines
        lines, cur = 1, 0.0
        indent = 12 if p._p.pPr is not None and p._p.pPr.find("{http://schemas.openxmlformats.org/drawingml/2006/main}buChar") is not None else 0
        avail = width_pt - indent
        for text, fname, fsize, bold in runs:
            f, cmap = font(fname, bold, fsize)
            for ch in set(text):
                if ch not in "\n\v" and ord(ch) not in cmap:
                    issues.append(f"missing glyph {ch!r} in {fname}")
            for li, seg in enumerate(text.replace("\v", "\n").split("\n")):
                if li > 0:
                    lines += 1
                    cur = 0.0
                words = seg.split(" ")
                for wi, w in enumerate(words):
                    token = (" " if (wi > 0 or cur > 0) and cur > 0 else "") + w
                    wlen = f.getlength(token) / 20
                    if cur + wlen > avail + 0.5 and cur > 0:
                        lines += 1
                        cur = f.getlength(w) / 20
                        if cur > avail + 0.5:
                            issues.append(f"word too wide: {w!r} ({cur:.0f}pt > {avail:.0f}pt)")
                    else:
                        cur += wlen
        pitch = PITCH.get(name, 1.5)
        total += lines * size * pitch * lnspc(p) + spc_after(p)
    return total, issues


def audit(path):
    prs = Presentation(path)
    problems = 0
    for si, slide in enumerate(prs.slides, 1):
        for sh in slide.shapes:
            if not sh.has_text_frame or not sh.text_frame.text.strip():
                continue
            tf = sh.text_frame
            w = Emu(sh.width).pt
            h = Emu(sh.height).pt
            need, issues = measure(tf, w)
            label = tf.text.strip().replace("\n", " / ")[:60]
            # single-line boxes are sized to the cap height region; allow 30% slack on height
            if need > h * 1.12 + 1:
                issues.append(f"overflow: needs {need:.0f}pt, box {h:.0f}pt")
            for i in issues:
                problems += 1
                print(f"slide {si:02d} | {label!r}: {i}")
    print(f"{problems} issue(s)")
    return problems


if __name__ == "__main__":
    deck = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "Dubash_Final_Presentation.pptx")
    sys.exit(1 if audit(deck) else 0)
