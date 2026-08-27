import type { SelectHTMLAttributes } from "react";
import styles from "./Select.module.css";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function Select({ label, id, className, children, ...rest }: SelectProps) {
  const selectId = id ?? rest.name;
  return (
    <div className={styles.field}>
      {label && (
        <label className={styles.label} htmlFor={selectId}>
          {label}
        </label>
      )}
      <div className={styles.wrap}>
        <select id={selectId} className={[styles.select, className].filter(Boolean).join(" ")} {...rest}>
          {children}
        </select>
      </div>
    </div>
  );
}
