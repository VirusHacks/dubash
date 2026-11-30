import table from "./languages.json";

export interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  group: "india" | "world";
}

// Identical copy of frontend/web/src/lib/languages.json (enforced by
// backend/translator/tests/test_languages.py).
export const LANGUAGES = table.languages as Language[];
export const INDIAN_LANGUAGES = LANGUAGES.filter((l) => l.group === "india");

export function getLanguage(code: string | undefined): Language | undefined {
  return LANGUAGES.find((l) => l.code === code);
}

export function languageLabel(code: string | undefined): string {
  const l = getLanguage(code);
  if (!l) return code ?? "";
  return l.nativeName && l.nativeName !== l.name ? `${l.name} · ${l.nativeName}` : l.name;
}
