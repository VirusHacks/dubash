/**
 * Dubash design tokens for React Native.
 *
 * Every value comes from design/tokens.json (copied to src/design/tokens.json by
 * scripts/sync-tokens.mjs), the same file the web app turns into CSS variables.
 * Forest, ivory and a restrained emerald carry the identity; Manrope is the one
 * typeface. Indian scripts fall back to Android's Noto fonts, so text in a native
 * script uses the taller `script` line height to keep matras clear.
 */
import type { TextStyle } from "react-native";
import tokens from "./design/tokens.json";

const c = tokens.color;

export const palette = c;

export const colors = {
  // light surfaces
  bg: c.ivory,
  surface: c.white,
  surfaceMuted: c.stone,
  fg: c.ink,
  muted: c.inkSecondary,
  faint: c.inkTertiary,
  line: c.border,
  // brand + semantic
  forest: c.forest,
  pine: c.pine,
  moss: c.moss,
  sage: c.sage,
  sageSoft: c.sageSoft,
  accent: c.emerald,
  accentPressed: c.emeraldPressed,
  accentSoft: c.emeraldSoft,
  live: c.mint,
  liveSoft: c.mintSoft,
  danger: c.danger,
  dangerPressed: c.dangerPressed,
  dangerSoft: c.dangerSoft,
  warning: c.warning,
  warningSoft: c.warningSoft,
  // states on the dark call surfaces
  dangerOnDark: c.dangerOnDark,
  warningOnDark: c.warningOnDark,
  warningOnDarkSoft: c.warningOnDarkSoft,
  // dark (call) surfaces
  pineRaised: c.pineRaised,
  pineLine: c.pineLine,
  onDark: c.onDark,
  onDarkMuted: c.onDarkSecondary,
  onDarkFaint: c.onDarkTertiary,
  glass: c.glass,
  glassLight: c.glassLight,
  glassActive: c.glassActive,
  glassBorder: c.glassBorder,
  scrim: c.scrim,
  scrimStrong: c.scrimStrong,
  white: c.white,
};

export const fonts = tokens.font.nativeFamily;

export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

/** Screen gutter on phones. */
export const gutter = space[5];

export const radius = tokens.radius;
export const size = tokens.size;
export const motion = tokens.motion;

type TypeKey = "title1" | "title2" | "title3" | "heading" | "body" | "bodyStrong" | "secondary" | "caption" | "label" | "callCaption";

function style(key: TypeKey): TextStyle {
  const s = tokens.type[key] as { size: number; lineHeight: number; tracking: number; weight: keyof typeof fonts; transform?: string };
  return {
    fontFamily: fonts[s.weight],
    fontSize: s.size,
    lineHeight: s.lineHeight,
    letterSpacing: +(s.tracking * s.size).toFixed(2),
    color: colors.fg,
    ...(s.transform === "uppercase" ? { textTransform: "uppercase" as const } : null),
  };
}

export const type = {
  title1: style("title1"),
  title2: style("title2"),
  title3: style("title3"),
  heading: style("heading"),
  body: { ...style("body"), color: colors.muted },
  bodyStrong: style("bodyStrong"),
  secondary: { ...style("secondary"), color: colors.muted },
  caption: { ...style("caption"), color: colors.muted },
  label: { ...style("label"), color: colors.muted },
  callCaption: { ...style("callCaption"), color: colors.onDark },
} satisfies Record<TypeKey, TextStyle>;

/** Line height for text set in an Indian script at `fontSize`. */
export function scriptLineHeight(fontSize: number): number {
  return Math.round(fontSize * tokens.type.script.lineHeightRatio);
}

/** "Hello" in Indian scripts, the one moving element on sign-in. */
export const GREETINGS: { text: string; lang: string; code: string }[] = [
  { text: "नमस्ते", lang: "Hindi", code: "hi" },
  { text: "வணக்கம்", lang: "Tamil", code: "ta" },
  { text: "నమస్కారం", lang: "Telugu", code: "te" },
  { text: "ನಮಸ್ಕಾರ", lang: "Kannada", code: "kn" },
  { text: "নমস্কার", lang: "Bengali", code: "bn" },
  { text: "നമസ്കാരം", lang: "Malayalam", code: "ml" },
  { text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", lang: "Punjabi", code: "pa" },
  { text: "નમસ્તે", lang: "Gujarati", code: "gu" },
  { text: "नमस्कार", lang: "Marathi", code: "mr" },
  { text: "ନମସ୍କାର", lang: "Odia", code: "or" },
  { text: "নমস্কাৰ", lang: "Assamese", code: "as" },
  { text: "آداب", lang: "Urdu", code: "ur" },
];
