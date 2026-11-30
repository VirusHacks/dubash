"use client";

import { getLanguageByCode, languageLabel } from "@/lib/languages";
import LanguageOptions from "./LanguageOptions";
import { ChevronDownIcon } from "./icons";

export default function LanguagePill({
  value,
  onChange,
}: {
  value: string;
  onChange: (lang: string) => void;
}) {
  const current = getLanguageByCode(value);

  return (
    <label className="lang-pill">
      <span className="lang-pill-prefix">Lang</span>
      <span className="lang-pill-flag" aria-hidden>
        {current?.flag ?? "🌐"}
      </span>
      <span className="lang-pill-name">{current ? languageLabel(current) : "Pick language"}</span>
      <span className="lang-pill-chevron" aria-hidden>
        <ChevronDownIcon />
      </span>
      <select
        className="lang-pill-select"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Listening language"
      >
        <LanguageOptions />
      </select>
    </label>
  );
}
