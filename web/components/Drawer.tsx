"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import styles from "./Drawer.module.css";
import { IconButton } from "./Button";
import { IconX } from "./Icons";

export function Drawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className={styles.backdrop} onMouseDown={onClose} role="presentation">
      <aside
        className={styles.drawer}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <IconX width={16} height={16} />
          </IconButton>
        </div>
        <div className={styles.body}>{children}</div>
      </aside>
    </div>
  );
}
