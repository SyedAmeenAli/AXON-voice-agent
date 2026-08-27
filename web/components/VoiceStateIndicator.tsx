import styles from "./VoiceStateIndicator.module.css";
import { IconMic } from "./Icons";

export type VoiceUiState = "idle" | "connecting" | "listening" | "thinking" | "speaking" | "error";

const LABEL: Record<VoiceUiState, string> = {
  idle: "Idle",
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  error: "Error",
};

/** Small animated state chip + waveform used in the Voice Test Lab. */
export function VoiceStateIndicator({ state }: { state: VoiceUiState }) {
  return (
    <div className={[styles.wrap, styles[state]].join(" ")}>
      <span className={styles.iconWrap}>
        <IconMic width={14} height={14} />
      </span>
      <span className={styles.label}>{LABEL[state]}</span>
      <span className={styles.bars} aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={styles.bar} style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </span>
    </div>
  );
}
