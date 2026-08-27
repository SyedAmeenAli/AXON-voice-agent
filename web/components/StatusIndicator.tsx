import styles from "./StatusIndicator.module.css";

type Tone = "live" | "development" | "mock" | "offline" | "error";

const LABEL: Record<Tone, string> = {
  live: "LIVE",
  development: "DEVELOPMENT",
  mock: "MOCK",
  offline: "OFFLINE",
  error: "ERROR",
};

interface StatusIndicatorProps {
  tone: Tone;
  /** Marks an actively-live state (real, connected, in-progress) with a subtle pulse — never a flashing alert. */
  pulse?: boolean;
  /** Hide the uppercase tag text — use when a caller renders its own adjacent label (e.g. Topbar's "System operational"). */
  hideLabel?: boolean;
}

export function StatusIndicator({ tone, pulse = false, hideLabel = false }: StatusIndicatorProps) {
  return (
    <span className={[styles.wrap, styles[tone]].join(" ")}>
      <span className={[styles.dot, pulse ? styles.pulse : ""].join(" ")} aria-hidden />
      {!hideLabel && LABEL[tone]}
    </span>
  );
}
