"use client";

import { useState } from "react";
import { INDIAN_LANGUAGES, WORLD_LANGUAGES } from "@/lib/languages";

const INDIAN = INDIAN_LANGUAGES.filter((l) => l.code !== "en");

/**
 * Pick a language, see it in its own script and which engines serve it. The
 * coverage is read straight from languages.json, the table the translator uses.
 */
export default function LanguageExplorer() {
  const [code, setCode] = useState("ta");
  const l = INDIAN.find((x) => x.code === code) ?? INDIAN[0];
  const auto = l.gemini ? "Gemini Live" : "Bhashini";

  return (
    <div className="lp-explorer">
      <div className="lp-explorer-stage" aria-live="polite">
        <span className="t-label">In its own script</span>
        <p className="lp-explorer-native" lang={l.code} key={l.code}>
          {l.nativeName}
        </p>
        <p className="lp-explorer-name">{l.name}</p>
        <dl className="lp-explorer-facts">
          <div>
            <dt>Auto mode uses</dt>
            <dd>
              {auto}
              <span>{l.gemini ? "Dubs while you speak" : "Speaks after each pause"}</span>
            </dd>
          </div>
          <div>
            <dt>Also available</dt>
            <dd>
              {[l.gemini && "Bhashini", l.sarvam && "Sarvam"].filter(Boolean).join(" · ") || "—"}
              <span>{l.sarvam?.tts ? "Sarvam has a voice for it" : "Sarvam gives captions for it"}</span>
            </dd>
          </div>
        </dl>
      </div>
      <div className="lp-explorer-list" role="radiogroup" aria-label="Indian languages">
        {INDIAN.map((x) => (
          <button
            key={x.code}
            type="button"
            role="radio"
            aria-checked={x.code === code}
            className="lp-explorer-chip"
            onClick={() => setCode(x.code)}
          >
            <span lang={x.code}>{x.nativeName}</span>
            <small>{x.name}</small>
          </button>
        ))}
      </div>
      <p className="lp-explorer-foot t-secondary">
        Plus English and {WORLD_LANGUAGES.length} world languages, from Spanish to Japanese, through Gemini Live.
      </p>
    </div>
  );
}
