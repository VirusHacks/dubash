"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  INDIAN_LANGUAGES,
  NATIVE_OPTION,
  WORLD_LANGUAGES,
  getLanguageByCode,
  type Language,
} from "@/lib/languages";
import { Dialog } from "./ui";
import { Icon } from "./Icon";

/**
 * Language sheet: every supported language in its own script first, the English
 * name under it. Same options as before (Indian, other, "no translation");
 * only the presentation changed from a <select>.
 */
export default function LanguagePicker({
  open,
  onClose,
  value,
  onChange,
  title,
  subtitle,
  dark,
}: {
  open: boolean;
  onClose: () => void;
  value: string;
  onChange: (code: string) => void;
  title: string;
  subtitle?: string;
  dark?: boolean;
}) {
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hit = (l: Language) =>
      !q || l.name.toLowerCase().includes(q) || l.nativeName.toLowerCase().includes(q) || l.code === q;
    return [
      { key: "india", title: "Indian languages", items: INDIAN_LANGUAGES.filter(hit) },
      { key: "world", title: "Other languages", items: WORLD_LANGUAGES.filter(hit) },
      {
        key: "native",
        title: "No translation",
        items: !q || "none native original".includes(q) ? [NATIVE_OPTION] : [],
      },
    ].filter((g) => g.items.length > 0);
  }, [query]);

  function pick(code: string) {
    onChange(code);
    setQuery("");
    onClose();
  }

  // Arrow keys move between options, like a native radio group.
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const opts = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>(".lang-option") ?? []);
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    const next = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} subtitle={subtitle} dark={dark}>
      <label className="lang-search">
        <Icon name="search" size={18} />
        <span className="sr-only">Search languages</span>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search, e.g. Tamil or தமிழ்"
          autoComplete="off"
        />
      </label>
      <div ref={listRef} onKeyDown={onKey}>
        {groups.length === 0 && (
          <p className="lang-empty t-secondary">No language matches “{query}”.</p>
        )}
        {groups.map((g) => (
          <section className="lang-group" key={g.key} aria-label={g.title}>
            <h3 className="lang-group-title t-label">{g.title}</h3>
            <div className="lang-list" role="radiogroup" aria-label={g.title}>
              {g.items.map((l) => {
                const selected = l.code === value;
                const showNative = l.nativeName && l.nativeName !== l.name;
                return (
                  <button
                    type="button"
                    key={l.code}
                    role="radio"
                    aria-checked={selected}
                    className="lang-option"
                    onClick={() => pick(l.code)}
                  >
                    <span>
                      <span className="lang-option-native" lang={l.code}>
                        {l.code === NATIVE_OPTION.code ? "Original voices" : showNative ? l.nativeName : l.name}
                      </span>
                      {(showNative || l.code === NATIVE_OPTION.code) && (
                        <span className="lang-option-name" style={{ display: "block" }}>
                          {l.code === NATIVE_OPTION.code ? "Hear everyone untranslated" : l.name}
                        </span>
                      )}
                    </span>
                    <span className="lang-option-check" aria-hidden>
                      <Icon name="check" size={14} strokeWidth={2.5} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

/** Button that looks like a field and opens the picker (pre-call form). */
export function LanguageTrigger({ value, onOpen, id }: { value: string; onOpen: () => void; id?: string }) {
  const l = getLanguageByCode(value);
  const isNative = value === NATIVE_OPTION.code;
  const showNative = l && l.nativeName && l.nativeName !== l.name;
  return (
    <button type="button" id={id} className="picker-trigger" onClick={onOpen} aria-haspopup="dialog">
      <span style={{ minWidth: 0 }}>
        <span className="picker-trigger-native" lang={value}>
          {isNative ? "Original voices" : showNative ? l!.nativeName : (l?.name ?? "Choose a language")}
        </span>
        <span className="picker-trigger-name">
          {isNative ? "No translation" : showNative ? l!.name : "Tap to change"}
        </span>
      </span>
      <Icon name="chevronDown" size={20} className="picker-trigger-chev" />
    </button>
  );
}
