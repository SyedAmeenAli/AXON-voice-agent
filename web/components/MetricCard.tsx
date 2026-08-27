"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MetricCard.module.css";

/** Animates a numeric value change — respects prefers-reduced-motion via the CSS duration token being zeroed. */
function useAnimatedNumber(target: number, durationMs = 400): number {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    const to = target;
    if (from === to) return;

    const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setValue(to);
      fromRef.current = to;
      return;
    }

    const start = performance.now();
    let raf: number;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return value;
}

export function MetricCard({
  label,
  value,
  unit,
  tone = "neutral",
}: {
  label: string;
  value: number | string;
  unit?: string;
  tone?: "neutral" | "accent";
}) {
  const isNumeric = typeof value === "number";
  const animated = useAnimatedNumber(isNumeric ? (value as number) : 0);

  return (
    <div className={styles.card}>
      <span className={styles.label}>{label}</span>
      <span className={[styles.value, tone === "accent" ? styles.accent : ""].join(" ")}>
        {isNumeric ? animated : value}
        {unit && <span className={styles.unit}>{unit}</span>}
      </span>
    </div>
  );
}
