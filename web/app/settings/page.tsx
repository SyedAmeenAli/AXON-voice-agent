"use client";

import { AppShell } from "@/components/AppShell";
import { Card, CardHeader } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { useHealth } from "@/hooks/useHealth";
import styles from "./page.module.css";

export default function SettingsPage() {
  const { data } = useHealth();

  return (
    <AppShell title="Settings">
      <div className={styles.layout}>
        <Card>
          <CardHeader title="Telephony" subtitle="Exotel AgentStream configuration." />
          <div className={styles.row}>
            <span>Provider</span>
            <Badge tone={data?.providers.telephony === "exotel" ? "success" : "warning"}>
              {data?.providers.telephony ?? "—"}
            </Badge>
          </div>
          <p className={styles.note}>
            Configured via <code>EXOTEL_*</code> environment variables on the backend. This UI has no write access
            to backend configuration — set them in <code>voice-agent-platform/.env</code>.
          </p>
        </Card>

        <Card>
          <CardHeader title="Voice model" subtitle="Amazon Nova 2 Sonic via AWS Bedrock." />
          <div className={styles.row}>
            <span>Provider</span>
            <Badge tone={data?.providers.voice === "nova" ? "success" : "warning"}>{data?.providers.voice ?? "—"}</Badge>
          </div>
          <p className={styles.note}>
            Configured via <code>AWS_REGION</code>, <code>NOVA_MODEL_ID</code>, and AWS credentials on the backend.
          </p>
        </Card>

        <Card>
          <CardHeader title="Account" subtitle="Not implemented." />
          <p className={styles.note}>No authentication or account management exists yet.</p>
        </Card>
      </div>
    </AppShell>
  );
}
