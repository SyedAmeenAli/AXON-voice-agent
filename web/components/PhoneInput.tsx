"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./PhoneInput.module.css";
import { COUNTRIES, DEFAULT_COUNTRY, digitsOnly, formatNationalNumber, validateNationalNumber, type Country } from "@/lib/phone";
import { IconChevronLeft } from "./Icons";

export interface PhoneInputValue {
  country: Country;
  rawDigits: string;
  valid: boolean;
}

interface PhoneInputProps {
  value: PhoneInputValue;
  onChange: (value: PhoneInputValue) => void;
  disabled?: boolean;
}

/**
 * Premium phone entry: flag + dial-code selector (extensible via lib/phone.ts's
 * COUNTRIES list) + a national-number field that accepts loose input
 * ("9876543210", "98765 43210", "98765-43210") and displays it grouped.
 * Validation runs client-side, before any API call — see lib/phone.ts.
 */
export function PhoneInput({ value, onChange, disabled }: PhoneInputProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const validation = validateNationalNumber(value.rawDigits, value.country);
  const touched = value.rawDigits.length > 0;
  const showError = touched && !validation.valid && validation.error !== null;

  useEffect(() => {
    if (!dropdownOpen) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setDropdownOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setDropdownOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [dropdownOpen]);

  function selectCountry(country: Country) {
    onChange({ country, rawDigits: digitsOnly(value.rawDigits).slice(0, country.nsnLength), valid: false });
    setDropdownOpen(false);
  }

  function handleNumberChange(raw: string) {
    const digits = digitsOnly(raw).slice(0, value.country.nsnLength);
    const v = validateNationalNumber(digits, value.country);
    onChange({ country: value.country, rawDigits: digits, valid: v.valid });
  }

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor="phone-national">
        Phone number
      </label>
      <div
        ref={rootRef}
        className={[styles.wrap, showError ? styles.invalid : "", disabled ? styles.disabled : ""].join(" ")}
      >
        <button
          type="button"
          className={styles.countryBtn}
          onClick={() => setDropdownOpen((o) => !o)}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={dropdownOpen}
        >
          <span className={styles.flag} aria-hidden>
            {value.country.flag}
          </span>
          <span className={styles.dialCode}>+{value.country.dialCode}</span>
          <IconChevronLeft width={12} height={12} className={styles.caret} />
        </button>

        <span className={styles.divider} aria-hidden />

        <input
          id="phone-national"
          className={styles.numberInput}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder={value.country.placeholder}
          value={formatNationalNumber(value.rawDigits, value.country)}
          onChange={(e) => handleNumberChange(e.target.value)}
          disabled={disabled}
          aria-invalid={showError}
          aria-describedby={showError ? "phone-error" : undefined}
        />

        {dropdownOpen && (
          <ul className={styles.dropdown} role="listbox">
            {COUNTRIES.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.code === value.country.code}
                  className={styles.dropdownItem}
                  onClick={() => selectCountry(c)}
                >
                  <span aria-hidden>{c.flag}</span>
                  <span className={styles.dropdownName}>{c.name}</span>
                  <span className={styles.dropdownCode}>+{c.dialCode}</span>
                </button>
              </li>
            ))}
            {COUNTRIES.length === 1 && (
              <li className={styles.dropdownNote}>More countries coming soon</li>
            )}
          </ul>
        )}
      </div>

      {showError && (
        <span id="phone-error" className={styles.errorText} role="alert">
          {validation.error}
        </span>
      )}
    </div>
  );
}

export function makeEmptyPhoneValue(country: Country = DEFAULT_COUNTRY): PhoneInputValue {
  return { country, rawDigits: "", valid: false };
}
