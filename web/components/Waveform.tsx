import styles from "./Waveform.module.css";
import type { VoiceUiState } from "./VoiceStateIndicator";

const BAR_COUNT = 28;

/**
 * Fixed per-bar height-variance table (0..1), hand-picked literals — NOT
 * computed via Math.sin/Math.random. Trig functions can differ at the ULP
 * level between the server's V8 and the browser's V8, which is enough to
 * produce a React hydration mismatch on a value baked into inline style.
 * A static table is byte-identical on both sides, guaranteed.
 */
const BAR_SEEDS = [
  0.32, 0.71, 0.18, 0.9, 0.44, 0.62, 0.09, 0.77, 0.28, 0.55, 0.83, 0.15, 0.68, 0.37, 0.94, 0.21, 0.58, 0.05, 0.79,
  0.46, 0.63, 0.12, 0.87, 0.34, 0.71, 0.24, 0.59, 0.9,
];

/**
 * CSS-only waveform — no canvas, no JS animation loop, no per-frame rerenders.
 * Each bar is a <span> with a staggered animation-delay; the parent's state
 * class swaps the keyframe/duration, so the whole visual is driven by the
 * stylesheet, not React. Cheap enough to run continuously.
 */
export function Waveform({ state }: { state: VoiceUiState }) {
  const bars = Array.from({ length: BAR_COUNT }, (_, i) => i);

  return (
    <div className={[styles.wrap, styles[state]].join(" ")} role="img" aria-label={`Voice engine state: ${state}`}>
      <div className={styles.bars}>
        {bars.map((i) => (
          <span
            key={i}
            className={styles.bar}
            style={{
              animationDelay: `${(i % 7) * 70}ms`,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ["--bar-seed" as any]: BAR_SEEDS[i % BAR_SEEDS.length],
            }}
          />
        ))}
      </div>
    </div>
  );
}
