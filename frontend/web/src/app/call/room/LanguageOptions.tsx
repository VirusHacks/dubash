import {
  INDIAN_LANGUAGES,
  NATIVE_OPTION,
  WORLD_LANGUAGES,
  languageLabel,
} from "@/lib/languages";

/** <option>s for a language <select>: Indian languages first, then the rest. */
export default function LanguageOptions() {
  return (
    <>
      <optgroup label="Indian languages">
        {INDIAN_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {languageLabel(l)}
          </option>
        ))}
      </optgroup>
      <optgroup label="Other languages">
        {WORLD_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.flag} {languageLabel(l)}
          </option>
        ))}
      </optgroup>
      <option value={NATIVE_OPTION.code}>
        {NATIVE_OPTION.flag} {NATIVE_OPTION.name}
      </option>
    </>
  );
}
