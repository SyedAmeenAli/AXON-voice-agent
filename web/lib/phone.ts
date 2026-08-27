/**
 * Country-aware phone formatting/validation for the frontend only.
 * The backend contract is untouched — it always receives plain E.164
 * (`+919876543210`), never a formatted/spaced string. See src/telephony/exotel.ts
 * `isValidE164` for the backend's own check; this is a stricter *frontend*
 * UX layer on top, not a replacement.
 */

export interface Country {
  /** ISO 3166-1 alpha-2, also the React key. */
  code: string;
  name: string;
  flag: string;
  dialCode: string; // e.g. "91"
  /** National significant number length, e.g. India mobile = 10 digits. */
  nsnLength: number;
  /** First-digit validation for the national number, e.g. Indian mobiles start 6-9. */
  firstDigitPattern: RegExp;
  placeholder: string;
}

/**
 * Deliberately minimal — this project targets India first (see docs/DECISIONS.md).
 * Add more entries here later; every consumer (PhoneInput, validation, formatting)
 * reads from this list, so adding a country is a one-line addition, not a rewrite.
 */
export const COUNTRIES: Country[] = [
  {
    code: "IN",
    name: "India",
    flag: "🇮🇳",
    dialCode: "91",
    nsnLength: 10,
    firstDigitPattern: /^[6-9]/,
    placeholder: "98765 43210",
  },
];

export const DEFAULT_COUNTRY = COUNTRIES[0];

/** Strip everything but digits — spaces, dashes, parens, whatever the user typed. */
export function digitsOnly(input: string): string {
  return input.replace(/\D/g, "");
}

/** Group raw national digits for display, e.g. "9876543210" -> "98765 43210" (India: 5+5). */
export function formatNationalNumber(rawDigits: string, country: Country): string {
  const digits = digitsOnly(rawDigits).slice(0, country.nsnLength);
  if (country.code === "IN" && digits.length > 5) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return digits;
}

export interface PhoneValidation {
  valid: boolean;
  /** Reason a non-empty, non-valid number is invalid — null when valid or empty. */
  error: string | null;
}

export function validateNationalNumber(rawDigits: string, country: Country): PhoneValidation {
  const digits = digitsOnly(rawDigits);
  if (digits.length === 0) {
    return { valid: false, error: null }; // empty isn't "invalid", just incomplete
  }
  if (digits.length < country.nsnLength) {
    return { valid: false, error: `Enter all ${country.nsnLength} digits.` };
  }
  if (digits.length > country.nsnLength) {
    return { valid: false, error: `${country.name} mobile numbers are ${country.nsnLength} digits.` };
  }
  if (!country.firstDigitPattern.test(digits)) {
    return { valid: false, error: `Not a valid ${country.name} mobile number.` };
  }
  return { valid: true, error: null };
}

/** The exact string the backend expects: +<dialCode><digits>, no separators. */
export function toE164(rawDigits: string, country: Country): string {
  return `+${country.dialCode}${digitsOnly(rawDigits)}`;
}

/** Human-readable display form: "+91 98765 43210". */
export function toDisplay(rawDigits: string, country: Country): string {
  const formatted = formatNationalNumber(rawDigits, country);
  return formatted ? `+${country.dialCode} ${formatted}` : `+${country.dialCode}`;
}
