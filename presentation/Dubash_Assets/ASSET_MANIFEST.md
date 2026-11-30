# Dubash — visual asset manifest

All visuals were generated with ChatGPT image generation (through the local `chatgpt-images` MCP) for this presentation.
They are illustrations and proposed UI mockups, not photographs of real people or screenshots of a working product.
Typography, labels, arrows, legends and diagram relationships are editable PowerPoint objects, not part of the images.

* `originals/`: approved raw generations, unmodified.
* `*.jpg`: processed versions used in the deck. For 3D objects, the background is colour-matched to the canvas token `#F7F7F2` using a fitted quadratic surface plus edge feathering, then trimmed to content. `*_w.jpg` variants are matched to white `#FFFFFF` for use on cards. Photos are only resized. The impact series has one shared grade (saturation ×0.8). The closing photo's lower 30% fades into the dark-surface token `#142A24`.
* `logos/`: monochrome technology glyphs in ink `#142A24`, from Simple Icons (CC0) and Sarvam's brand-asset CDN.
* `manifest_dims.json`: pixel sizes and processing notes for every processed file (the builder reads it).

**Consistency method:** the characters come from one reference sheet (`ref_characters.png`). Every people image used it as a reference. All UI screens used the approved hero phone render as a reference (same hardware, angle and light). The 3D objects were generated in shared chats with a single locked material prompt; the re-run architecture objects used a composite style reference.

## Characters

| Character | Description |
|---|---|
| Aarav | English-speaking student, 21, wavy black hair, round wire glasses, olive overshirt over white tee |
| Meenakshi | Tamil-speaking landlord in Chennai, mid-50s, grey hair in a low bun, small bindi, teal-green saree with gold border |

## Assets

| File | Slide | Purpose | Prompt essence | Reference | Status |
|---|---|---|---|---|---|
| ref_characters.png | none | Character anchor | Two editorial waist-up portraits on #F7F7F2 (character spec above) | none | Approved |
| cover_phones | 01 | Cover hero | Two titanium phones on deep green #142A24, mirrored Dubash calls (EN→TA / TA→EN), mint/green waveform ribbon, empty left 45% | hero_phone | Approved. A Tamil-caption edit was rejected (misspelt Tamil, phones moved into the title area) |
| idea_diorama | 02 | Idea story | 3D isometric diorama: student's rented room, Chennai home with swing and kolam, frosted translation band with opposite-direction green/mint waveforms | characters | Approved; top 16% faded so the swing chains don't look cut |
| problem_before | 03 | Without Dubash | Aarav at a dusk desk, confused on a voice call, translator tab, crossed-out numbers | characters | Approved |
| problem_after | 03 | With Dubash | Exact same room and framing, relaxed and smiling on a video call, tidy desk | problem_before | Approved |
| hero_phone | 04 | Live call UI | One phone rotated 12°: Meenakshi full-bleed, "Meenakshi" pill, "TA → EN" pill, self-view, frosted controls, red end-call, caption "The deposit is two months' rent." | characters + FaceTime layout reference (composite) | Approved; all UI text verified |
| feat1–feat6 | 04 | Feature objects | Ivory clay + frosted glass, green/mint only: voice bubbles + waveform; two phones + loop arrows; rough-to-smooth polishing ring; interlocking bubbles; calendar + coin + check shield; two linked documents | shared chat | Approved |
| process_env | 05 | Process scene | Wide 21:9 isometric: Aarav platform, central SFU hub + worker + engine cube, Meenakshi platform, empty gaps for drawn paths | characters | Approved |
| ui_join | 06 | Create/join screen | "Dubash", "Your voice. Their language.", "Start a call", "Join with a link", guest note | hero_phone | Approved |
| ui_language | 06 | Language screen | "I speak and hear", English / Hindi / Tamil (selected), "Mixed speech like Tanglish is fine", "Continue" | hero_phone | Approved |
| ui_consent | 06 | Guest consent | Browser bar "Dubash invite", Meenakshi preview, "This call is translated by AI", "Agree and join" | hero_phone | Approved |
| ui_call | 06 | Translated call (Meenakshi's view) | Aarav full-bleed, "Translated / Original" toggle, "EN → TA", Tamil caption "அம்மா, டெபாசிட் கொஞ்சம் குறைக்க முடியுமா?" | ui_call English version (edit) | Approved; Tamil verified glyph by glyph against the ideation doc |
| ui_confirm | 06 | Critical amount | "CONFIRM AMOUNT ₹30,000 · Security deposit · two months' rent · Shown to both of you", Confirm / Not right | hero_phone | Approved |
| ui_summary | 06 | Post-call summary | "What you agreed": Rent ₹15,000/month, Deposit ₹30,000, Move-in 5 December, opt-in note | hero_phone | Approved |
| arch_phoneA / arch_phoneB | 07 | Clients | Isometric phone (A sees Meenakshi) and phone with browser bar (B sees Aarav) | shared chat; B edited from v1 | Approved. B v1 showed the same caller as A; replaced after the independent review (`arch_phoneB_v2.png`) |
| arch_sfu, arch_worker, arch_gemini, arch_sarvam, arch_intel, arch_trust, arch_monitor | 07 | Infrastructure objects | SFU hub with ports; worker with two opposite lanes; glass cube with pass-through waveform; three-stage STT › gated text › TTS pipeline; card + lens + check; vault + shield + key; monitoring tile | style_ref_3d (composite) | Approved. The first batch timed out, so these were re-run with a style reference |
| stack | 08 | Exploded stack | Six evenly exploded ivory/glass plates with representative objects | none | Approved |
| waveform (+ derived src/long) | 09 | Timeline audio | Horizontal 3D glass waveform, mint→green; derived ink-toned "source" copy and mirrored long strips for cropping | none | Approved |
| impact_students / traders / exporters / clinics / families | 10 | Impact series | Documentary 4:5 portraits: nursing student hostel; Chennai shopkeeper; Tirupur textile exporter; neighbourhood clinic doctor; elder on a balcony | none | Approved. The first clinic image was replaced because it duplicated the exporter's face |
| closing | 11 | Emotional close | Cinematic 2.39:1 diptych: Aarav and Meenakshi on the same call, golden hour | characters | Approved |

Rejected or superseded originals stay in `work/gen/` and are not used in the deck: the English-caption `ui_call.png`, `cover_phones_tamil.png` and `impact_clinics.png` (v1).
