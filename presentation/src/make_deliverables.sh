#!/bin/bash
# One-shot reproducible build: assets -> PPTX -> audits -> PDF -> previews -> contact sheet.
# Usage: src/make_deliverables.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PY=.venv/bin/python
SK=/Users/vinayvora/.claude/skills/synced/5d5084c5-8ce4-4fdf-9b48-5493392e7851_3faac614-b64a-4b14-9d86-89ba16bbfcbd/pptx

echo "== 1. process approved generated assets"
$PY src/process_assets.py >/dev/null
(cd src && node logos.js >/dev/null)

echo "== 2. build PPTX"
(cd src && node build.js)

echo "== 3. audits"
$PY $SK/scripts/office/validate.py Dubash_Final_Presentation.pptx | tail -1
$PY src/audit_fit.py | tail -1
$PY src/audit_style.py | tail -1

echo "== 4. render PDF + previews (fonts: project fonts/ via fontconfig)"
src/render.sh 200
cp work/render/Dubash_Final_Presentation.pdf Dubash_Final_Presentation.pdf
rm -rf Dubash_Slide_Previews && mkdir -p Dubash_Slide_Previews
for f in work/render/s-*.png; do n=$(basename "$f" .png | sed 's/s-//'); cp "$f" "Dubash_Slide_Previews/Slide_${n}.png"; done

echo "== 5. contact sheet"
$PY - <<'EOF'
from PIL import Image, ImageDraw, ImageFont
import glob
files = sorted(glob.glob("Dubash_Slide_Previews/Slide_*.png"))
W = 960; ims = [Image.open(f).convert("RGB") for f in files]
h = int(W * ims[0].height / ims[0].width); cols = 3; g = 28; top = 110
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (cols * W + (cols + 1) * g, top + rows * (h + g + 30) + g), (20, 42, 36))
d = ImageDraw.Draw(sheet)
f1 = ImageFont.truetype("fonts/Gagalin-Regular.otf", 40); f2 = ImageFont.truetype("fonts/Poppins-Regular.ttf", 22)
d.text((g, 34), "DUBASH  ·  YOUR VOICE. THEIR LANGUAGE.", font=f1, fill=(200, 230, 163))
for i, im in enumerate(ims):
    x = g + (i % cols) * (W + g); y = top + (i // cols) * (h + g + 30)
    sheet.paste(im.resize((W, h), Image.LANCZOS), (x, y))
    d.text((x, y + h + 4), f"{i + 1:02d}", font=f2, fill=(185, 200, 193))
sheet.save("Dubash_Contact_Sheet.png", optimize=True)
print("contact sheet", sheet.size)
EOF

echo "== 6. copy approved generated originals"
mkdir -p Dubash_Assets/originals
$PY - <<'EOF'
import json, shutil
m = json.load(open("Dubash_Assets/manifest_dims.json"))
for k, v in m.items():
    if "src" in v:
        shutil.copy2(f"work/gen/{v['src']}", f"Dubash_Assets/originals/{v['src']}")
shutil.copy2("work/gen/ref_characters.png", "Dubash_Assets/originals/ref_characters.png")
print("originals copied")
EOF
ls -la Dubash_Final_Presentation.pptx Dubash_Final_Presentation.pdf Dubash_Contact_Sheet.png
