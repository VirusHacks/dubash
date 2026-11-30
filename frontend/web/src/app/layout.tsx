import type { Metadata, Viewport } from "next";
import {
  Manrope,
  Noto_Sans_Arabic,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Ol_Chiki,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";
import "./tokens.css";
import "./globals.css";

// One typeface: Manrope. Indian scripts fall back to the matching Noto family.
// The Noto files are not preloaded; each carries a unicode-range, so a browser
// downloads one only when text in that script is on screen.
const manrope = Manrope({ subsets: ["latin", "latin-ext"], variable: "--font-manrope", display: "swap" });
const deva = Noto_Sans_Devanagari({ display: "swap", preload: false, variable: "--font-deva" });
const beng = Noto_Sans_Bengali({ display: "swap", preload: false, variable: "--font-beng" });
const taml = Noto_Sans_Tamil({ display: "swap", preload: false, variable: "--font-taml" });
const telu = Noto_Sans_Telugu({ display: "swap", preload: false, variable: "--font-telu" });
const knda = Noto_Sans_Kannada({ display: "swap", preload: false, variable: "--font-knda" });
const mlym = Noto_Sans_Malayalam({ display: "swap", preload: false, variable: "--font-mlym" });
const gujr = Noto_Sans_Gujarati({ display: "swap", preload: false, variable: "--font-gujr" });
const guru = Noto_Sans_Gurmukhi({ display: "swap", preload: false, variable: "--font-guru" });
const orya = Noto_Sans_Oriya({ display: "swap", preload: false, variable: "--font-orya" });
const arab = Noto_Sans_Arabic({ display: "swap", preload: false, variable: "--font-arab" });
const olck = Noto_Sans_Ol_Chiki({ display: "swap", preload: false, variable: "--font-olck" });

const fontVars = [manrope, deva, beng, taml, telu, knda, mlym, gujr, guru, orya, arab, olck].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: "Dubash — Your voice. Their language.",
  description:
    "Live-dubbed calls for India. You speak your language, they hear theirs, across 22 Indian languages, with captions and a summary of what you agreed.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1C18" },
  ],
  viewportFit: "cover",
  // Android Chrome: shrink the layout when the keyboard opens, so the chat
  // composer stays above it.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
