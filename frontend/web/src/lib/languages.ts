import { NATIVE_LANG } from "./config";
import table from "./languages.json";

export interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  group: "india" | "world" | "native";
  gemini: boolean;
  bhashini: boolean;
  sarvam: { code: string; stt: boolean; tts: boolean } | null;
}

/** Listener's choice for "no translation, hear everyone natively." */
export const NATIVE_OPTION: Language = {
  code: NATIVE_LANG,
  name: "None — Native",
  nativeName: "",
  flag: "👂",
  group: "native",
  gemini: false,
  bhashini: false,
  sarvam: null,
};

// Shared with the agent (backend/translator/src/languages.json — identical copy).
export const SUPPORTED_LANGUAGES = table.languages as Language[];

export const INDIAN_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => l.group === "india");
export const WORLD_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => l.group === "world");

/** Options shown in the pre-flight language picker. */
export const PICKER_LANGUAGES: Language[] = [...SUPPORTED_LANGUAGES, NATIVE_OPTION];

/** Option label, e.g. "Tamil · தமிழ்". */
export function languageLabel(lang: Language): string {
  return lang.nativeName && lang.nativeName !== lang.name
    ? `${lang.name} · ${lang.nativeName}`
    : lang.name;
}

export function getLanguageByCode(code: string): Language | undefined {
  if (code === NATIVE_OPTION.code) return NATIVE_OPTION;
  return SUPPORTED_LANGUAGES.find((lang) => lang.code === code);
}
