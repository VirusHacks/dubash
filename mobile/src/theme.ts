/**
 * Dubash design tokens.
 *
 * Clean FaceTime-style white with cool grey grouping; slate ink for text;
 * call green / end red where calls happen; indigo (India's historic dye) as
 * the single brand accent. Type is Mukta (Ek Type, an Indian foundry) —
 * Latin and Devanagari designed together.
 */
export const colors = {
  bg: "#FFFFFF",
  grouped: "#F2F4F7", // iOS-style grouped background
  card: "#FFFFFF",
  fg: "#101828",
  muted: "#5B6475",
  faint: "#98A2B3",
  line: "#E4E7EC",
  indigo: "#3046C5",
  indigoSoft: "#EEF1FF",
  green: "#16A34A",
  greenSoft: "#E8F7EE",
  danger: "#E5484D",
  dangerSoft: "#FDECEC",
  // call screens
  ink: "#0B1220",
  onInk: "#FFFFFF",
  onInkMuted: "rgba(255,255,255,0.68)",
  glass: "rgba(255,255,255,0.16)",
  glassStrong: "rgba(255,255,255,0.28)",
  // legacy names used by older screens
  saffron: "#3046C5",
  saffronSoft: "#EEF1FF",
  teal: "#16A34A",
  tealSoft: "#E8F7EE",
  accept: "#16A34A",
  inkSoft: "#111A2C",
};

export const fonts = {
  regular: "Mukta_400Regular",
  medium: "Mukta_500Medium",
  semibold: "Mukta_600SemiBold",
  bold: "Mukta_700Bold",
  heavy: "Mukta_800ExtraBold",
};

export const radius = { sm: 10, md: 14, lg: 18, xl: 26, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 32 };

// Mukta sits low in its line box; lineHeight ≈ 1.35× keeps Devanagari matras clear.
export const type = {
  largeTitle: { fontFamily: fonts.heavy, fontSize: 34, lineHeight: 42, color: colors.fg },
  display: { fontFamily: fonts.heavy, fontSize: 34, lineHeight: 42, color: colors.fg },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, color: colors.fg },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, color: colors.fg },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.muted },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  section: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.fg },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.muted },
};

/** Stable avatar colour per name — calm, saturated hues that read on white and ink. */
const AVATAR = ["#3046C5", "#16A34A", "#7C3AED", "#0E7490", "#C2410C", "#BE185D", "#4D7C0F", "#1D4ED8"];
export function avatarColor(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

/** "Hello" in Indian scripts — the home hero cycles through these. */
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
