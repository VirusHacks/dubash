"use client";

import { useState } from "react";
import { NATIVE_LANG } from "@/lib/config";
import { getLanguageByCode } from "@/lib/languages";
import LanguagePicker from "@/components/LanguagePicker";
import { Icon } from "@/components/Icon";

/** Compact "Hearing English" chip in the call chrome; opens the language sheet. */
export default function LanguagePill({ value, onChange }: { value: string; onChange: (lang: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = getLanguageByCode(value);
  const label = value === NATIVE_LANG ? "Original voices" : (current?.name ?? "Pick language");

  return (
    <>
      <button
        type="button"
        className="chip chip-glass"
        style={{ height: 44, paddingInline: "14px 12px" }}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Listening language: ${label}. Change`}
      >
        <Icon name="languages" size={18} />
        <span className="chip-prefix">Hearing</span>
        <span>{label}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      <LanguagePicker
        open={open}
        onClose={() => setOpen(false)}
        value={value}
        onChange={onChange}
        title="Hear everyone in"
        subtitle="You speak it too. Everyone else is dubbed into it for you."
        dark
      />
    </>
  );
}
