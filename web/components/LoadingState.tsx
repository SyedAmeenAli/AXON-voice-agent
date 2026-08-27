import styles from "./LoadingState.module.css";
import { IconSpinner } from "./Icons";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className={styles.wrap} role="status" aria-live="polite">
      <IconSpinner className={styles.spin} width={18} height={18} aria-hidden />
      <span>{label}</span>
    </div>
  );
}
