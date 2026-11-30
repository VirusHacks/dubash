# Dubash: presentation source

This folder builds the Wispr Flow × Scaler hackathon submission deck for **Dubash: Your voice. Their language.**

## Deliverables

| Path | What |
|---|---|
| `Dubash_Final_Presentation.pptx` | Fully editable deck: 11 slides at 10 × 5.625 in (the template's 16:9 size) |
| `Dubash_Final_Presentation.pdf` | Presentation-ready PDF with Poppins and Gagalin embedded |
| `Dubash_Slide_Previews/` | 200 dpi PNG of every slide |
| `Dubash_Contact_Sheet.png` | Whole-deck overview |
| `Dubash_Assets/` | Approved generated visuals (processed + `originals/`), logos, `ASSET_MANIFEST.md` |
| `Dubash_Design_System.json` | Locked design tokens. Every font, size, colour and line style in the deck comes from here |
| `Dubash_Quality_Report.md` | Verification results, limitations and sources |
| `fonts/` | Poppins (OFL) and Gagalin (free for personal and commercial use, see `Gagalin-readme.txt`) |

## Fonts

The PPTX references **Poppins**, **Poppins Medium**, **Poppins SemiBold** and **Gagalin**. Install the files in `fonts/` on any machine that will edit or present the PPTX; otherwise PowerPoint substitutes another font. The PDF embeds the fonts and is the safest file to submit or share.

## Rebuild

```bash
python3 -m venv .venv && .venv/bin/pip install python-pptx defusedxml lxml Pillow numpy fonttools
(cd src && npm install)          # pptxgenjs, sharp
src/make_deliverables.sh         # assets -> PPTX -> audits -> PDF -> previews -> contact sheet
```

## Source layout (`src/`)

| File | Role |
|---|---|
| `lib.js` | Token-driven helpers (`text(role)`, `header`, `footer`, `card`, `chip`, `num`, semantic `line`, `img`, `imgCover`). Slide code never hard-codes fonts, sizes or hex values |
| `build.js` | One function per slide, plus a post-process that pins bullet glyphs to Poppins and re-packs the ZIP without folder entries |
| `scene.js` | Image-relative anchor points measured from the generated assets (diorama chips, process paths and markers, stack plate rims) |
| `notes.js` | Speaker notes: technical depth, caveats and sources |
| `process_assets.py` + `asset_list.py` | Background colour-matching to the canvas or white token, trimming, edge feathering, fades, series grade, derived waveform strips |
| `logos.js` | Rasterises technology glyphs in the ink token |
| `audit_fit.py` | Text-fit audit using real Poppins/Gagalin metrics; also flags glyphs missing from the font (silent fallback) |
| `audit_style.py` | Typography role, palette, autofit and canvas-bounds audit of the slide XML |
| `render.sh` | Headless LibreOffice render with a fontconfig file pointing at `fonts/` |

The original template, the VaaniPick reference and the ideation documents are not modified.
