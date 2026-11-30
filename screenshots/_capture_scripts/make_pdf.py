"""Bundle every screenshot into one PDF: Dubash_Screens.pdf (A4 landscape)."""
import io
import re
import sys
from pathlib import Path

from PIL import Image
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT.parent / "presentation" / "fonts"
pdfmetrics.registerFont(TTFont("Pop", str(FONTS / "Poppins-Regular.ttf")))
pdfmetrics.registerFont(TTFont("PopSB", str(FONTS / "Poppins-SemiBold.ttf")))

W, H = landscape(A4)
M = 30
INK, MUTED, ACCENT, BG = (0.07, 0.09, 0.16), (0.36, 0.39, 0.46), (0.19, 0.27, 0.77), (0.95, 0.96, 0.97)

SECTIONS = [
    ("Website · Desktop", "web/desktop", 1),
    ("Website · Phone width", "web/phone", 4),
    ("Mobile app · Android", "mobile_app", 4),
]
GROUPS = {
    "01_landing": "Landing page", "02_call": "Call flow",
    "01_sign_in": "Sign in", "02_onboarding": "Onboarding", "03_home": "Home", "04_calls": "Calls",
    "05_voice_call": "Voice call", "06_video_call": "Video call", "07_call_ended": "Call ended",
    "08_profile": "Profile", "09_interpreter": "Interpreter", "10_other_states": "Other states",
}


def caption(p: Path) -> str:
    s = re.sub(r"^\d+_", "", p.stem).replace("_", " ")
    s = re.sub(r"\b(\d+)$", r"(\1)", s)
    return s[:1].upper() + s[1:]


def jpeg(path: Path, max_w: int) -> ImageReader:
    im = Image.open(path).convert("RGB")
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=86, optimize=True)
    buf.seek(0)
    return ImageReader(buf), im.size


page_no = 0


def frame(c, section, group):
    global page_no
    page_no += 1
    c.setFillColorRGB(*BG)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColorRGB(*ACCENT)
    c.setFont("PopSB", 9)
    c.drawString(M, H - 24, section.upper())
    c.setFillColorRGB(*INK)
    c.setFont("PopSB", 16)
    c.drawString(M, H - 44, group)
    c.setFillColorRGB(*MUTED)
    c.setFont("Pop", 8)
    c.drawRightString(W - M, 16, f"Dubash · screens · {page_no}")


def place(c, img_path, x, y, w, h, max_px):
    """Fit image into box (x,y,w,h) above a caption line; draw border + caption."""
    reader, (iw, ih) = jpeg(img_path, max_px)
    cap_h = 16
    s = min(w / iw, (h - cap_h) / ih)
    dw, dh = iw * s, ih * s
    dx = x + (w - dw) / 2
    dy = y + cap_h + (h - cap_h - dh)
    c.setStrokeColorRGB(0.85, 0.87, 0.9)
    c.setLineWidth(0.6)
    c.drawImage(reader, dx, dy, dw, dh)
    c.rect(dx, dy, dw, dh, stroke=1, fill=0)
    c.setFillColorRGB(*INK)
    c.setFont("Pop", 8.5)
    c.drawCentredString(x + w / 2, dy - 13, caption(img_path))


def cover(c, counts):
    c.setFillColorRGB(0.043, 0.071, 0.125)
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setFillColorRGB(1, 1, 1)
    c.setFont("PopSB", 44)
    c.drawString(60, H / 2 + 40, "Dubash")
    c.setFont("Pop", 18)
    c.setFillColorRGB(0.8, 0.84, 1)
    c.drawString(60, H / 2 + 8, "Your voice. Their language.")
    c.setFont("Pop", 12)
    c.setFillColorRGB(0.75, 0.78, 0.84)
    y = H / 2 - 40
    c.drawString(60, y, "Every screen of the website and the Android app")
    for label, n in counts:
        y -= 20
        c.drawString(72, y, f"·  {label}: {n} screens")
    c.setFont("Pop", 9)
    c.setFillColorRGB(0.55, 0.6, 0.68)
    c.drawString(60, 40, "Website: live site, Chrome. Mobile: app source rendered via React Native Web with sample data (see README.md).")
    c.showPage()


def main(out):
    c = canvas.Canvas(str(out), pagesize=(W, H))
    c.setTitle("Dubash: all screens")
    c.setAuthor("Dubash team")
    plan, counts = [], []
    for section, rel, per in SECTIONS:
        total = 0
        for gdir in sorted((ROOT / rel).iterdir()):
            files = sorted(p for p in gdir.glob("*.png") if "full_page" not in p.name)
            plan.append((section, GROUPS.get(gdir.name, gdir.name), files, per))
            total += len(files)
        counts.append((section, total))
    cover(c, counts)
    for section, group, files, per in plan:
        for i in range(0, len(files), per):
            chunk = files[i:i + per]
            frame(c, section, group + (f" ({i // per + 1})" if len(files) > per else ""))
            top, bottom = H - 58, 28
            if per == 1:
                place(c, chunk[0], M, bottom, W - 2 * M, top - bottom, 2200)
            else:
                gw = (W - 2 * M - (per - 1) * 14) / per
                for k, f in enumerate(chunk):
                    place(c, f, M + k * (gw + 14), bottom, gw, top - bottom, 700)
            c.showPage()
    c.save()
    print(out, page_no + 1, "pages")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "Dubash_Screens.pdf")
