import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import "./globals.css";

// Mukta (Ek Type, an Indian foundry): Latin and Devanagari designed together.
const mukta = Mukta({
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-mukta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dubash — your voice, their language",
  description:
    "Live-dubbed calls for India. You speak your language, they hear theirs — in 22 Indian languages, with captions.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={mukta.variable}>
      <body>{children}</body>
    </html>
  );
}
