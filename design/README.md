# Dubash design system

One visual language for the website, the browser call and the Android app.
`design/tokens.json` is the single source of truth; nothing in either app hard-codes a colour,
size or duration that isn't derived from it.

```
design/tokens.json ──► node scripts/sync-tokens.mjs ──► frontend/web/src/design/tokens.json
                                                     ├─► frontend/web/src/app/tokens.css   (CSS variables)
                                                     └─► mobile/src/design/tokens.json      (read by mobile/src/theme.ts)
```

`mobile/test/tokens.test.ts` (run by `npm test` in `mobile/` and in CI) fails if a copy drifts.

## Direction

Cinematic editorial minimalism for the website; calm, content-first communication UI for the
app; FaceTime-style immersive calls with translucent floating controls. Forest, ivory and a
restrained emerald carry the identity. No blues, purples, neon or multicolour avatars.

## Colour

| Token | Hex | Use |
|---|---|---|
| `forest` | `#142A24` | Primary buttons, dark cards, wordmark |
| `pine` | `#0D1C18` | Call background, dark sections |
| `ivory` | `#F7F7F2` | Page background, text on dark |
| `stone` | `#EBEBE3` | Secondary buttons, search fields, muted sections |
| `white` | `#FFFFFF` | Grouped surfaces (lists, inputs) |
| `moss` | `#426B56` | Ambient gradients on dark |
| `emerald` | `#237A61` | Accent: call actions, selection, focus, links |
| `sage` | `#A8BCA8` | Hover borders, outlined type |
| `mint` | `#C8E6A3` | "Live" on dark: translation status, captions speaker, highlights |
| `ink` | `#17211D` | Primary text |
| `inkSecondary` | `#59645E` | Secondary text (5.8:1 on ivory) |
| `inkTertiary` | `#7A857E` | Placeholders and decorative text only (3.6:1) |
| `border` | `#DDE3DB` | Hairlines |
| `danger` | `#C94C4C` | End call, destructive actions, errors (white on it: 4.6:1) |

Derived tints (`emeraldSoft`, `mintSoft`, `sageSoft`, `dangerSoft`, `warning`, `warningSoft`,
`pineRaised`, `pineLine`) and the on-dark / glass alphas (`onDark*`, `glass*`, `scrim*`) are
listed in the token file. Semantic aliases (`accent`, `live`, `callEnd`, `focus` …) point at these.

**Rules.** Emerald means "act" or "selected"; mint means "live" and only appears on dark;
danger only for ending, destructive or error states; warning only for real warnings (missing
engine keys, reconnecting). Avatars are a single tonal monogram (`sageSoft` + `forest` on light,
`pineRaised` + `mint` on dark), never a hashed colour.

## Typography

One family: **Manrope** (Latin). Indian scripts fall back to the matching **Noto Sans** family:
on the web through `next/font` (not preloaded, so each script downloads only when it appears),
on Android through the system's Noto fallback.

| Style | Size / line | Weight | Tracking |
|---|---|---|---|
| Marketing hero | 56 → 144 px fluid, 0.9 | 800 | −0.055em |
| Marketing section | 40 → 80 px fluid, ~1.0 | 700–800 | −0.045em |
| title1 | 34 / 40 | 700 | −0.03em |
| title2 | 28 / 34 | 700 | −0.025em |
| title3 | 22 / 28 | 700 | −0.015em |
| heading | 18 / 24 | 600 | −0.01em |
| body | 16 / 24 | 400 | −0.005em |
| secondary | 14 / 20 | 500 | 0 |
| caption | 13 / 18 | 500 | 0 |
| label | 12 / 16, uppercase | 700 | +0.08em |
| callCaption | 20 / 28 | 600 | −0.005em |

Text in an Indian script uses a 1.5 line-height ratio (`.script` on web, `scriptLineHeight()` on
Android) so matras and conjuncts never clip.

## Space, radius, size

4 px base: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128. Phone gutter 20 px; web gutter
`clamp(16px, 4vw, 40px)`.

Radii: xs 6 · sm 10 · md 14 (inputs) · lg 20 (groups, tiles) · xl 28 (sheets, video) · xxl 36 · pill.

Touch target ≥ 44 px. Buttons 52 (small 40). Call controls 56 (48 on phones). Icons 16/20/24,
stroke 1.75.

## Icons

Lucide everywhere (`lucide-react` on web, `lucide-react-native` + `react-native-svg` on Android),
through one registry per platform with identical keys: `frontend/web/src/components/Icon.tsx`,
`mobile/src/components/Icon.tsx`. Icon-only buttons always carry an accessible label.

## Components

| Component | Web | Android |
|---|---|---|
| Buttons: primary (forest), accent (emerald), secondary (stone), outline, ghost, danger, on-dark, glass, mint | `.btn` classes in `globals.css` | `Button` in `components/ui.tsx` |
| Icon button | `.icon-btn` | `IconButton` |
| Field, search | `.field`, `.input`, `.lang-search` | `Field`, `SearchField` |
| Avatar | `Avatar` in `components/ui.tsx` | `Avatar` |
| Grouped list rows | `.lang-list` / `.lang-option` | `Group`, `Row` |
| Dialog / bottom sheet | `Dialog` (native `<dialog>`, sheet under 640 px) | `Sheet` |
| Language picker | `LanguagePicker` | `LanguageList` in a `Sheet` |
| Chips, live dot | `.chip`, `.live-dot` | `Chip`, `LiveDot` |
| Messages, empty, loading | `.message-*`, status screens | `InlineMessage`, `EmptyState`, `Loading` |
| Toast | `useToasts` + `Toasts` | — (native share sheet / inline) |
| Call dock | `ControlBar` (`.dock`, `.ctrl`) | dock in `call/InCall.tsx` |

**Calls.** Pine background, edge-to-edge remote video, a draggable picture-in-picture that
snaps to corners, a glass control dock (mic · camera · captions · … · end). "Off" states read as
a light key (FaceTime convention); end is always danger red. Captions sit in a panel beside the
call on desktop and in a sheet above the dock on phones. Technical controls (translation engine)
live in a settings sheet, not in the call chrome. No blur or decoration is drawn over live video
except the dock and small chips.

## Motion

| Token | Value |
|---|---|
| Durations | instant 100 · fast 160 · base 240 · slow 420 · scene 900 ms |
| Easing | standard `(0.2, 0, 0, 1)` · out `(0.16, 1, 0.3, 1)` · in `(0.4, 0, 1, 1)` · inOut `(0.65, 0, 0.35, 1)` |
| Press | scale 0.97 (buttons), 0.92 (round controls) |

The app uses short, functional motion only (press, sheet, toast, live dot). The landing page adds
scroll choreography (GSAP ScrollTrigger + Lenis) that loads on `/` only and turns off for
`prefers-reduced-motion`, leaving a complete static page.

## Imagery

Generated with the ChatGPT image MCP from one character reference sheet (Aarav, an
English-speaking student; Meenakshi, a Tamil-speaking landlord, the same pair as the pitch deck),
graded toward forest shadows and ivory highlights. Images are illustrations, not photos of real users; all text stays real HTML or
native text. Web copies live in `frontend/web/public/images` as WebP.
