import styles from "./ErrorState.module.css";
import { IconAlert } from "./Icons";
import { Button } from "./Button";

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className={styles.wrap} role="alert">
      <IconAlert className={styles.icon} width={20} height={20} aria-hidden />
      <div className={styles.text}>
        <p className={styles.title}>Something went wrong</p>
        <p className={styles.message}>{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
