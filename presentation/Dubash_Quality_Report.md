# Dubash deck: quality report

Build date: 30 Nov 2026. Deck: `Dubash_Final_Presentation.pptx` (11 slides, 10 × 5.625 in, 5.1 MB) and `Dubash_Final_Presentation.pdf` (11 pages, fonts embedded).
Every number below comes from a script run on the final files (`src/make_deliverables.sh`), not from estimates.

## 1. Verification results

| Check | Tool | Result |
|---|---|---|
| OOXML schema, relationships, content types | `validate.py` (pptx skill) | **All validations passed**; no ZIP folder entries |
| Opens in an independent parser | python-pptx | Opens; 11 slides; 46 pictures; speaker notes on all 11 slides |
| Text fit (real Poppins/Gagalin glyph metrics, 1.5 em line budget) | `src/audit_fit.py` | **0 overflows** across all text boxes |
| Glyph coverage (silent font fallback) | `src/audit_fit.py` | **0 missing glyphs**. Poppins has no `→`, so all arrows are drawn shapes and inline flows use `›` |
| Typography roles | `src/audit_style.py` | 325 runs map to 10 defined roles; **0 off-scale runs** |
| Palette | `src/audit_style.py` | Colours used: `142A24 237A61 53635D B9C8C1 C8E6A3 DCE4DE E9F2EC FFFFFF`. **0 off-palette colours** |
| Shrink-on-overflow autofit | `src/audit_style.py` | **None** in any slide |
| Objects inside canvas | `src/audit_style.py` | **0 out-of-bounds** objects |
| PDF fonts | `pdffonts` | Only Gagalin-Regular and Poppins Regular/Medium/SemiBold/Bold, all embedded. Bullets pinned to Poppins (no OpenSymbol) |
| Old branding / placeholders | text grep of every slide and note | **0 hits** for YourStory, Hack2Skill/H2S, Google Cloud, "Build with", Gemini Enterprise, VaaniPick, lorem/TODO. The one "ChatGPT" mention is a deliberate speaker-note disclosure that it made the imagery only |
| Visual QA | 200 dpi renders + an independent reviewer agent with no design context | 20 findings. All high- and medium-severity items fixed and re-rendered (see §3) |

**Type scale (locked):** 13.333 in brief × 0.75 for the template's 10 in canvas.

| Role | Spec |
|---|---|
| Cover name | Poppins Bold 36 |
| Tagline | Poppins SemiBold 24 |
| Section label | Gagalin 12 |
| Headline | Poppins SemiBold 22 |
| Subheading | Poppins SemiBold 13.5 |
| Body | Poppins 11 |
| Label | Poppins Medium 9.5 |
| Caption | Poppins 8 |
| Metric | Poppins Bold 27 |

## 2. Image production

* About 40 ChatGPT image generations completed; 34 are used. Two jobs failed and were recovered: one timeout, which cancelled its batch and was re-queued with a style reference, and one rejected multi-reference upload, re-run with a single composite reference.
* Character consistency: one character sheet was the reference for every people image. Every UI screen used the approved hero phone as its reference.
* Rejected or replaced after inspection:
  * Tamil-caption cover edit (misspelt glyphs, phones moved into the title area)
  * Clinic photo v1 (same face as the exporter)
  * Participant B phone v1 (showed the same caller as A)
  * The English caption on the in-call screen. Meenakshi hears Tamil, so it was replaced with the ideation doc's Tamil line, verified glyph by glyph.
* Every UI string inside the mockups was read and checked: names, `TA → EN` / `EN → TA` pills, ₹15,000 rent, ₹30,000 deposit (= two months' rent), 5 December move-in. The numbers stay consistent across slides 4 and 6.
* Backgrounds of 3D assets were colour-matched to `#F7F7F2`, or to `#FFFFFF` on cards, with a fitted surface plus edge feathering, so no rectangle edges show. See `Dubash_Assets/ASSET_MANIFEST.md`.

## 3. Revision passes (what changed and why)

1. **First render:** Poppins' tall line box (1.4–1.5 em) caused stacked-text collisions. I locked line-spacing multipliers at 0.9–0.95 and built the metric-based fit audit.
2. **Renderer:** headless LibreOffice silently substituted Linux Libertine for every font. I fixed it with a project fontconfig, and the PDF now embeds the real fonts.
3. **Layout pass:** I tightened copy to measured widths across all slides; rebuilt slide 5 as an on-image numbered map with a two-row step legend; rebuilt slide 6 as three staged groups with the in-call screen as hero.
4. **Asset edges:** faint rectangles around objects led to quadratic background modelling and feathering, plus white variants for cards.
5. **Independent review fixes:**
   * Slide 10: projection captions crossing the divider and card edge.
   * Slide 9: a dashed line through the heading; metric captions closer to the wrong number; orphaned word.
   * Slide 8: the Sarvam mark looked like another AI provider's logo, so it's now the Sarvam wordmark; the unclear WebRTC glyph was removed; the footnote orphan fixed.
   * Slide 7: duplicate client screens.
   * Slide 5: marker collisions, and the paths now carry "LiveKit SFU" and "Translation worker" tags.
   * Slide 2: ambiguous speaker labels and uneven rhythm.
   * Slide 4: connector dots now sit on the tilted phone frame.
   * Slide 6: stage labels centred.
   * Slide 11: the split screen is now explicit, with a divider and speaker tags.
6. **Packaging:** removing ZIP folder entries with JSZip's `remove()` deleted `_rels/.rels`. The audit caught it; the package is now rebuilt from file entries only.

## 4. Internal rubric (self-review, not independent proof)

| Slide | Visual 20 | Type 15 | Colour 15 | Align 15 | Story 15 | Accuracy 15 | Polish 5 | Total |
|---|---|---|---|---|---|---|---|---|
| 01 Cover | 20 | 15 | 15 | 14 | 15 | 14 | 5 | 98 |
| 02 Idea | 19 | 15 | 15 | 14 | 15 | 15 | 5 | 98 |
| 03 Opportunity | 19 | 15 | 15 | 15 | 15 | 15 | 5 | 99 |
| 04 Features | 19 | 15 | 15 | 14 | 14 | 15 | 5 | 97 |
| 05 Process | 18 | 15 | 15 | 14 | 14 | 14 | 4 | 94 |
| 06 UI mockups | 19 | 15 | 15 | 15 | 15 | 15 | 4 | 98 |
| 07 Architecture | 18 | 15 | 15 | 14 | 14 | 15 | 4 | 95 |
| 08 Stack | 18 | 15 | 15 | 15 | 14 | 15 | 5 | 97 |
| 09 Latency | 17 | 15 | 15 | 14 | 15 | 15 | 4 | 95 |
| 10 Impact | 18 | 15 | 15 | 15 | 14 | 15 | 5 | 97 |
| 11 Closing | 19 | 15 | 15 | 14 | 15 | 15 | 5 | 98 |

Lowest: slide 5. The scene is a spatial map, so markers 01–08 aren't in reading order (the numbered legend below gives the sequence), and the two direction paths enter the central platform at different objects. Slide 9 is dense by necessity.

## 5. Technical accuracy decisions

* **Scope:** the first release is one-to-one browser video calls (English ↔ Hindi/Tamil). Native apps, voice notes and phone-number calling appear only as later scope (speaker notes), never as built.
* **Gemini:** `gemini-3.5-live-translate-preview`, a preview launch stage. Google's model docs list Hindi (`hi`) and Tamil (`ta`); it is the model ID in the upstream worker's `config.py`. Shown as native continuous audio → translated audio, one session per direction.
* **Sarvam:** Saaras realtime streaming STT (WebSocket, partial transcripts) › Dubash's own stable-prefix + adaptive READ/WRITE controller › Sarvam Translate (`sarvam-translate:v1`, request/response per committed segment) › Bulbul streaming TTS (WebSocket). The deck never claims Sarvam offers native audio-to-audio. Exact model versions (`saaras:v3-realtime` / v4, `bulbul:v3` / v4-flash) are marked "verify" in the notes, because Sarvam's docs disagree on defaults.
* Gemini and Sarvam are drawn as **alternative engines per session**, never sequential stages. Video bypasses AI. Translated tracks go only to the intended listener. Parallel intelligence is off the audio path, and the slide states that alerts cannot un-play audio.
* **Latency:** < 1 s first audio, < 1.5 s median and < 2.5 s P95 semantic lag are labelled "Engineering targets: pending benchmark validation". The timeline is labelled illustrative; no measured results are claimed.
* **Projections:** 10K users / ~500K min per month and 100K users / ~5M min per month are labelled "planning assumptions, not traction". No pricing, revenue or ROI. Cost stays qualitative.
* Not claimed: lip-sync, zero latency, guaranteed voice identity, being first or only in the market (differentiators are labelled "proposed"), or any Wispr Flow API integration.
* **Upstream reuse:** the fork of the MIT-licensed LiveKit Gemini Live Translate example is disclosed on slide 8.

## 6. Remaining limitations

* **Fonts are referenced, not embedded, in the PPTX.** PowerPoint's embedded-font format (EOT `.fntdata`) can't be produced and tested here, so I didn't risk a file PowerPoint might "repair". Install `fonts/` before editing or presenting the PPTX, or present from the PDF, which embeds them.
* **QA rendering used LibreOffice.** PowerPoint may set Poppins lines slightly taller (it uses the font's win metrics). The fit audit budgets a conservative 1.5 em per line, but check slide 9 once in PowerPoint.
* **Team details need confirmation.** "Hustlrs" and "Vinay Vora" were carried over from the team's previous (VaaniPick) submission. "India Runs on Voice" is the theme as recorded in the team's ideation doc, not verified official problem-statement wording.
* **Cover back phone:** its caption shows English while the pill reads EN → TA. The Tamil re-edit was rejected for misspellings. It's low visibility, but noticeable up close.
* Fine print inside small mockup screens (slide 6) is decorative at slide scale. The readable labels sit under each phone.
* All people are AI-generated illustrations. None depict real users, and no testimonials are implied.

## 7. Sources

**Documents:** `Dubash_Final_Ideation_and_Architecture.pdf` (source of truth); `Dubash Ideation Doc.pdf`; template `[PUB] Built With Gemini _ Idea Submission Template.pptx` (structure and size only); `reference/Hustlrs_submission_compressed.pdf` (visual reference only); `image.png` (FaceTime-style layout reference); upstream repo `gemini-live-translate/` (README, LICENSE, `translator/src/config.py`).

**Provider documentation (checked 30 Nov 2026):**
* [Gemini 3.5 Live Translate: Google Cloud model page](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-live-translate)
* [Gemini 3.5 Live Translate: Gemini API model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-live-translate-preview)
* [Sarvam realtime streaming STT](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
* [Sarvam streaming TTS (WebSocket)](https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/text-to-speech/streaming-api/web-socket)
* [Bulbul model page](https://docs.sarvam.ai/api-reference-docs/getting-started/models/bulbul)
* [Sarvam text translation API](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/translation)

**Assets:**
* [Simple Icons](https://simpleicons.org) (CC0)
* Sarvam brand wordmark from `assets.sarvam.ai`
* [Poppins](https://github.com/google/fonts/tree/main/ofl/poppins) (OFL)
* Gagalin by Iordanis Passas ([ipassas.com](https://ipassas.com)), whose readme says it is "free for any use personal or commercial"
