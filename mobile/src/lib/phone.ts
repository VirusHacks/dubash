import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Contact / typed number -> E.164, assuming India when there's no +code.
 * Must match backend/api/src/phone.ts so hashes line up.
 */
export function normalizePhone(raw: string): string | null {
  const parsed = parsePhoneNumberFromString(raw.trim(), "IN");
  return parsed?.isValid() ? parsed.number : null;
}

/** Unique E.164 numbers from a contact's raw phone entries. */
export function contactNumbers(raw: (string | undefined)[]): string[] {
  const out = new Set<string>();
  for (const r of raw) {
    const n = r ? normalizePhone(r) : null;
    if (n) out.add(n);
  }
  return [...out];
}
