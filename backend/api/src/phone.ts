import { createHash } from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalise a typed/contact phone number to E.164, assuming India when no +code. */
export function normalizePhone(raw: string, defaultCountry: "IN" = "IN"): string | null {
  const parsed = parsePhoneNumberFromString(raw.trim(), defaultCountry);
  return parsed?.isValid() ? parsed.number : null;
}

/** What the phone sends instead of raw contact numbers. Mirrors mobile/src/lib/phone.ts. */
export function hashPhone(e164: string): string {
  return createHash("sha256").update(e164).digest("hex");
}
