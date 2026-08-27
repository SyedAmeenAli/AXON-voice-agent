"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card, CardHeader } from "@/components/Card";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";
import { Modal } from "@/components/Modal";
import { Input } from "@/components/Input";
import { EmptyState } from "@/components/EmptyState";
import { IconBot } from "@/components/Icons";
import styles from "./page.module.css";

const FIELD_GROUPS = [
  { title: "Identity", fields: ["Name", "Description"] },
  { title: "Goal", fields: ["Primary objective"] },
  { title: "Personality", fields: ["Tone", "System instructions"] },
  { title: "Voice", fields: ["Voice ID", "Language"] },
  { title: "Tools", fields: ["checkAvailability", "bookAppointment", "transferCall"] },
];

/** Purely illustrative — labeled PREVIEW everywhere, never presented as a real, persisted agent. */
const PREVIEW_AGENTS = [
  { name: "Front Desk", objective: "Qualify inbound leads and book a callback", voice: "matthew", language: "en-IN" },
  { name: "Collections", objective: "Confirm payment status and next steps", voice: "amy", language: "hi-IN" },
  { name: "Support Triage", objective: "Route the caller to the right team", voice: "olivia", language: "en-IN" },
];

export default function AgentsPage() {
  const [open, setOpen] = useState(false);

  return (
    <AppShell title="Agents">
      <div className={styles.header}>
        <p className={styles.subtitle}>
          Visual foundation only. <Badge tone="warning">Not connected</Badge> — the backend has no agent data
          model or persistence yet; nothing here can be saved.
        </p>
        <Button variant="primary" onClick={() => setOpen(true)}>
          New agent
        </Button>
      </div>

      <div className={styles.previewGrid}>
        {PREVIEW_AGENTS.map((agent) => (
          <Card key={agent.name} interactive className={styles.agentCard}>
            <div className={styles.agentCardTop}>
              <span className={styles.agentAvatar} aria-hidden>
                {agent.name.charAt(0)}
              </span>
              <Badge tone="warning">Preview</Badge>
            </div>
            <p className={styles.agentName}>{agent.name}</p>
            <p className={styles.agentObjective}>{agent.objective}</p>
            <div className={styles.agentMeta}>
              <span>
                Voice <strong>{agent.voice}</strong>
              </span>
              <span>
                Language <strong>{agent.language}</strong>
              </span>
            </div>
          </Card>
        ))}
      </div>
      <p className={styles.previewNote}>
        Example layout only — illustrates the planned agent structure. No agent above is real or persisted.
      </p>

      <Card>
        <EmptyState
          icon={<IconBot width={22} height={22} />}
          title="No agents exist"
          description="Agent creation isn't wired to a backend yet. This preview shows the planned configuration structure — nothing typed here persists."
        />
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="New agent — preview only">
        <div className={styles.disabledNotice}>
          <Badge tone="warning">Feature unavailable</Badge>
          <p>No backend endpoint exists to create or store agents. This form is a visual preview of the planned structure.</p>
        </div>
        <div className={styles.groups}>
          {FIELD_GROUPS.map((group) => (
            <div key={group.title} className={styles.group}>
              <p className={styles.groupTitle}>{group.title}</p>
              {group.fields.map((field) => (
                <Input key={field} label={field} placeholder={field} disabled />
              ))}
            </div>
          ))}
        </div>
        <Button variant="primary" disabled className={styles.saveBtn}>
          Save agent (unavailable)
        </Button>
      </Modal>
    </AppShell>
  );
}
