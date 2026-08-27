"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Card, CardHeader } from "@/components/Card";
import { StatusIndicator } from "@/components/StatusIndicator";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { LoadingState } from "@/components/LoadingState";
import { ErrorState } from "@/components/ErrorState";
import { useHealth } from "@/hooks/useHealth";
import styles from "./page.module.css";

export default function DashboardPage() {
  const { data, loading, error } = useHealth();
  const isLive = data?.providers.telephony === "exotel" && data?.providers.voice === "nova";

  return (
    <AppShell title="Dashboard">
      {/* PRIMARY — one hero panel, not a fourth identical card. */}
      <section className={styles.hero}>
        <div className={styles.heroHeader}>
          <span className={styles.heroEyebrow}>Voice Operations</span>
          {!loading && !error && <StatusIndicator tone={isLive ? "live" : "mock"} pulse />}
        </div>

        {loading && <LoadingState label="Checking backend…" />}
        {error && <ErrorState message={`Backend unreachable: ${error}`} />}

        {data && (
          <>
            <p className={styles.heroState}>{isLive ? "Live" : "Development"}</p>
            <p className={styles.heroSub}>
              {isLive
                ? "Exotel and Nova 2 Sonic are both configured — this backend can place real calls."
                : "Running on mock providers — nothing here reaches AWS or Exotel."}
            </p>

            <div className={styles.heroStats}>
              <div className={styles.heroStat}>
                <span className={styles.heroStatLabel}>Environment</span>
                <span className={styles.heroStatValue}>{data.mode}</span>
              </div>
              <div className={styles.heroStat}>
                <span className={styles.heroStatLabel}>Telephony</span>
                <span className={styles.heroStatValue}>
                  {data.providers.telephony}
                  <Badge tone={data.providers.telephony === "exotel" ? "success" : "warning"}>
                    {data.providers.telephony === "exotel" ? "connected" : "mock"}
                  </Badge>
                </span>
              </div>
              <div className={styles.heroStat}>
                <span className={styles.heroStatLabel}>Voice model</span>
                <span className={styles.heroStatValue}>
                  {data.providers.voice}
                  <Badge tone={data.providers.voice === "nova" ? "success" : "warning"}>
                    {data.providers.voice === "nova" ? "connected" : "mock"}
                  </Badge>
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* TERTIARY — asymmetric: Voice Test Lab gets more visual weight, it's the one real interactive feature today. */}
      <div className={styles.grid}>
        <Card interactive className={styles.wide}>
          <CardHeader title="Voice Test Lab" subtitle="Run a fully offline simulated call against the real session pipeline." />
          <p className={styles.cardText}>
            Exercises the actual <code>VoiceSession</code>, state machine, and audio pipeline — no phone, no AWS,
            no cost.
          </p>
          <Link href="/voice-lab">
            <Button variant="primary">Open Voice Test Lab</Button>
          </Link>
        </Card>

        <Card interactive>
          <CardHeader title="Real calls" subtitle="Requires Exotel + AWS Bedrock." />
          <p className={styles.cardText}>
            Not yet connected. Configure Exotel KYC and Bedrock model access, then set{" "}
            <code>TELEPHONY_PROVIDER=exotel</code>.
          </p>
          <Link href="/calls">
            <Button variant="secondary">View Calls</Button>
          </Link>
        </Card>

        <Card interactive>
          <CardHeader title="Agents" subtitle="Visual foundation only." />
          <p className={styles.cardText}>Configuration UI exists; the backend has no agent data model yet.</p>
          <Link href="/agents">
            <Button variant="secondary">View Agents</Button>
          </Link>
        </Card>
      </div>
    </AppShell>
  );
}
