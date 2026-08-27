"use client";

import styles from "./Tabs.module.css";

interface TabsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}

/** Segmented-control style tabs — the active pill slides via layout transition on the indicator span. */
export function Tabs<T extends string>({ value, onChange, options }: TabsProps<T>) {
  return (
    <div className={styles.tabs} role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          role="tab"
          aria-selected={opt.value === value}
          className={[styles.tab, opt.value === value ? styles.active : ""].join(" ")}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
