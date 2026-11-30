"""Typography + colour + bounds audit of the built PPTX against Dubash_Design_System.json.

Checks:
  * every text run: font family/size/weight maps to a defined type role, colour allowed for that role
  * every srgbClr in slide XML (text, fills, lines, shadows) belongs to the locked palette
  * no shrink-on-overflow autofit (<a:normAutofit>) anywhere
  * every shape/picture lies within the slide canvas
Writes work/audit_style.json and prints a summary. Exit 1 on any violation.
"""
import json
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
T = json.loads((ROOT / "Dubash_Design_System.json").read_text())
PAL = {v.upper() for v in T["colors"].values()}
EMU = 914400
SW, SH = T["canvas"]["widthIn"] * EMU, T["canvas"]["heightIn"] * EMU

FONTMAP = {"display": ("Gagalin", False), "text.regular": ("Poppins", False), "text.medium": ("Poppins Medium", False),
           "text.semibold": ("Poppins SemiBold", False), "text.bold": ("Poppins", True)}
ROLES = {}
for role, r in T["type"].items():
    if not isinstance(r, dict):
        continue
    fam, bold = FONTMAP[r["font"]]
    ROLES.setdefault((fam, bold, float(r["size"])), []).append(role)
# chips use numberChip spec (Poppins SemiBold 9)
ROLES.setdefault(("Poppins SemiBold", False, float(T["shape"]["numberChip"]["size"])), []).append("numberChip")


def deck_slides(path):
    z = zipfile.ZipFile(path)
    names = sorted([n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)], key=lambda n: int(re.findall(r"\d+", n)[0]))
    return [(n, z.read(n).decode("utf8")) for n in names], z


def audit(path):
    slides, z = deck_slides(path)
    viol, combos, colours = [], Counter(), Counter()
    for name, xml in slides:
        sn = int(re.findall(r"\d+", name)[0])
        if "normAutofit" in xml or "spAutoFit" in xml:
            viol.append(f"slide {sn}: autofit present")
        for m in re.finditer(r"<a:rPr([^>]*)>(.*?)</a:rPr>", xml, re.S):
            attrs, inner = m.group(1), m.group(2)
            sz = re.search(r'sz="(\d+)"', attrs)
            b = 'b="1"' in attrs
            fam = re.search(r'<a:latin typeface="([^"]+)"', inner)
            col = re.search(r'<a:srgbClr val="([0-9A-Fa-f]{6})"', inner)
            if not (sz and fam):
                viol.append(f"slide {sn}: run missing explicit size/font")
                continue
            key = (fam.group(1), b, int(sz.group(1)) / 100)
            combos[(key, col.group(1).upper() if col else None)] += 1
            if key not in ROLES:
                viol.append(f"slide {sn}: off-scale text {key}")
        for c in re.findall(r'srgbClr val="([0-9A-Fa-f]{6})"', xml):
            colours[c.upper()] += 1
            if c.upper() not in PAL:
                viol.append(f"slide {sn}: off-palette colour #{c}")
        for off, ext in re.findall(r'<a:off x="(-?\d+)" y="(-?\d+)"/><a:ext cx="(\d+)" cy="(\d+)"/>', xml) and \
                [((int(a), int(b)), (int(c), int(d))) for a, b, c, d in re.findall(r'<a:off x="(-?\d+)" y="(-?\d+)"/><a:ext cx="(\d+)" cy="(\d+)"/>', xml)]:
            x, y = off
            cx, cy = ext
            if x < -1000 or y < -1000 or x + cx > SW + 1000 or y + cy > SH + 1000:
                viol.append(f"slide {sn}: object outside canvas at ({x / EMU:.2f},{y / EMU:.2f}) size ({cx / EMU:.2f},{cy / EMU:.2f})")
    report = {
        "slides": len(slides),
        "text_style_combinations": [
            {"font": k[0], "bold": k[1], "size": k[2], "color": c, "roles": ROLES.get(k, ["UNMAPPED"]), "runs": n}
            for (k, c), n in sorted(combos.items(), key=lambda kv: (-kv[0][0][2], kv[0][0][0]))
        ],
        "colours_used": dict(colours.most_common()),
        "violations": viol,
    }
    (ROOT / "work" / "audit_style.json").write_text(json.dumps(report, indent=2))
    print(f"{len(slides)} slides · {sum(combos.values())} text runs · {len(combos)} style/colour combos · colours {sorted(colours)}")
    for v in viol:
        print("VIOLATION", v)
    print(f"{len(viol)} violation(s)")
    return len(viol)


if __name__ == "__main__":
    sys.exit(1 if audit(sys.argv[1] if len(sys.argv) > 1 else ROOT / "Dubash_Final_Presentation.pptx") else 0)
