/** Dubash design tokens — warm paper chrome, ink call screens, saffron + teal for "two languages". */
export const colors = {
  bg: "#FAF7F2",
  card: "#FFFFFF",
  fg: "#14120F",
  muted: "#6B6560",
  faint: "#A39E97",
  line: "#ECE6DD",
  saffron: "#E8772E",
  saffronSoft: "#FCEBDD",
  teal: "#0D9488",
  tealSoft: "#DDF3F0",
  accept: "#22C55E",
  danger: "#EF4444",
  ink: "#14120F",
  inkSoft: "#22201C",
  onInk: "#FFFFFF",
  onInkMuted: "rgba(255,255,255,0.65)",
  glass: "rgba(255,255,255,0.14)",
  glassStrong: "rgba(255,255,255,0.26)",
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const type = {
  display: { fontSize: 32, fontWeight: "700" as const, letterSpacing: -0.5, color: colors.fg },
  title: { fontSize: 22, fontWeight: "700" as const, color: colors.fg },
  heading: { fontSize: 17, fontWeight: "600" as const, color: colors.fg },
  body: { fontSize: 15, lineHeight: 22, color: colors.muted },
  small: { fontSize: 13, lineHeight: 18, color: colors.muted },
  label: { fontSize: 12, fontWeight: "700" as const, letterSpacing: 0.8, textTransform: "uppercase" as const, color: colors.faint },
};

/** Stable avatar colour per name. */
const AVATAR = ["#E8772E", "#0D9488", "#7C3AED", "#2563EB", "#DB2777", "#CA8A04", "#059669", "#DC2626"];
export function avatarColor(seed: string): string {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}
