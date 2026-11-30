"use client";

import { useEffect, useState } from "react";

// "Hello" in Indian scripts — the landing page's one moving element.
const GREETINGS = [
  { text: "नमस्ते", lang: "Hindi" },
  { text: "வணக்கம்", lang: "Tamil" },
  { text: "నమస్కారం", lang: "Telugu" },
  { text: "ನಮಸ್ಕಾರ", lang: "Kannada" },
  { text: "নমস্কার", lang: "Bengali" },
  { text: "നമസ്കാരം", lang: "Malayalam" },
  { text: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", lang: "Punjabi" },
  { text: "નમસ્તે", lang: "Gujarati" },
  { text: "नमस्कार", lang: "Marathi" },
  { text: "ନମସ୍କାର", lang: "Odia" },
  { text: "আদাব", lang: "Bengali (Adab)" },
  { text: "آداب", lang: "Urdu" },
];

export default function Greeting() {
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setInterval(() => {
      if (reduce) return setI((n) => (n + 1) % GREETINGS.length);
      setVisible(false);
      setTimeout(() => {
        setI((n) => (n + 1) % GREETINGS.length);
        setVisible(true);
      }, 300);
    }, 2600);
    return () => clearInterval(t);
  }, []);

  const g = GREETINGS[i];
  return (
    <div aria-label="Hello in Indian languages">
      <div className="lp-greet" style={{ opacity: visible ? 1 : 0 }}>
        {g.text}
      </div>
      <div className="lp-greet-caption" style={{ opacity: visible ? 1 : 0 }}>
        Hello in {g.lang}
      </div>
    </div>
  );
}
