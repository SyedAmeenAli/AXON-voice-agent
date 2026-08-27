"use client";

import styles from "./Topbar.module.css";
import { StatusIndicator } from "./StatusIndicator";
import { useHealth } from "@/hooks/useHealth";
import { useMobileNav } from "./MobileNavContext";
import { IconButton } from "./Button";

function IconMenu(props: { width: number; height: number }) {
  return (
    <svg width={props.width} height={props.height} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function Topbar({ title }: { title: string }) {
  const { data, loading, error } = useHealth();
  const { toggle } = useMobileNav();

  return (
    <header className={styles.topbar}>
      <div className={styles.left}>
        <IconButton label="Toggle navigation" className={styles.menuBtn} onClick={toggle}>
          <IconMenu width={18} height={18} />
        </IconButton>
        <h1 className={styles.title}>{title}</h1>
      </div>
      <div className={styles.right}>
        {loading && <span className={styles.pending}>Checking backend…</span>}
        {error && (
          <div className={styles.statusLine}>
            <StatusIndicator tone="offline" hideLabel />
            <span className={styles.statusText}>System unreachable</span>
          </div>
        )}
        {data && (
          <>
            <div className={styles.statusLine}>
              <StatusIndicator
                tone={data.providers.telephony === "exotel" && data.providers.voice === "nova" ? "live" : "mock"}
                pulse
                hideLabel
              />
              <span className={styles.statusText}>
                {data.providers.telephony === "exotel" && data.providers.voice === "nova"
                  ? "System operational"
                  : "Development mode"}
              </span>
            </div>
            <span className={styles.divider} aria-hidden />
            <span className={styles.providerLabel}>
              voice: <strong>{data.providers.voice}</strong>
            </span>
            <span className={styles.providerLabel}>
              telephony: <strong>{data.providers.telephony}</strong>
            </span>
          </>
        )}
      </div>
    </header>
  );
}
