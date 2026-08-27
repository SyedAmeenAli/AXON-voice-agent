import type { TestCallResult } from "@/lib/api";
import styles from "./TestResult.module.css";
import { Badge } from "./Badge";
import { MetricCard } from "./MetricCard";
import { IconCheck, IconX } from "./Icons";

function ms(value: number | null): string {
  return value === null ? "—" : `${value}ms`;
}

export function TestResult({ result }: { result: TestCallResult }) {
  const { metrics } = result;
  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          {result.ok ? (
            <span className={styles.okIcon}>
              <IconCheck width={16} height={16} />
            </span>
          ) : (
            <span className={styles.failIcon}>
              <IconX width={16} height={16} />
            </span>
          )}
          <div>
            <p className={styles.scenario}>{result.scenario}</p>
            <p className={styles.callId}>{result.callId}</p>
          </div>
        </div>
        <Badge tone={result.ok ? "success" : "danger"}>{result.ok ? "Passed" : "Failed"}</Badge>
      </div>

      <div className={styles.metaRow}>
        <span>
          Final state: <strong>{result.finalState}</strong>
        </span>
        <span>
          Media frames: <strong>{result.mediaFramesSent}</strong>
        </span>
        <span>
          Interruptions: <strong>{result.interruptionCount}</strong>
        </span>
      </div>

      <div className={styles.metrics}>
        <MetricCard label="Connection latency" value={metrics.connectionLatencyMs ?? "—"} unit="ms" />
        <MetricCard label="Time to first audio" value={metrics.timeToFirstResponseAudioMs ?? "—"} unit="ms" tone="accent" />
        <MetricCard label="Session duration" value={metrics.sessionDurationMs} unit="ms" />
      </div>

      {result.notes.length > 0 && (
        <div className={styles.notes}>
          <p className={styles.notesTitle}>Notes</p>
          <ul>
            {result.notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <details className={styles.rawDetails}>
        <summary>Raw metrics</summary>
        <pre>{JSON.stringify(metrics, null, 2)}</pre>
      </details>
    </div>
  );
}
