"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card, CardHeader } from "@/components/Card";
import { Button } from "@/components/Button";
import { Badge } from "@/components/Badge";
import { ErrorState } from "@/components/ErrorState";
import { TestResult } from "@/components/TestResult";
import { Waveform } from "@/components/Waveform";
import type { VoiceUiState } from "@/components/VoiceStateIndicator";
import { useTestCall } from "@/hooks/useTestCall";
import { useToast } from "@/components/Toast";
import type { TestCallScenario } from "@/lib/api";
import styles from "./page.module.css";

const SCENARIOS: { value: TestCallScenario; label: string; description: string }[] = [
  { value: "basic", label: "Basic", description: "One turn, caller speaks, agent responds, call ends cleanly." },
  { value: "interruption", label: "Interruption", description: "Caller barges in mid-response — tests the clear/state-reset path." },
  { value: "disconnect", label: "Disconnect", description: "Abrupt WebSocket close mid-turn — tests cleanup, not a crash." },
  { value: "malformed-audio", label: "Malformed audio", description: "Bad base64 + malformed frame — must not crash the session." },
  { value: "slow-response", label: "Slow response", description: "Simulates a slow provider turnaround." },
  { value: "multiple-turns", label: "Multiple turns", description: "Three consecutive listen/respond turns." },
];

const STATE_READOUT: Record<VoiceUiState, string> = {
  idle: "READY",
  connecting: "CONNECTING",
  listening: "LISTENING",
  thinking: "THINKING",
  speaking: "COMPLETE",
  error: "ERROR",
};

export default function VoiceLabPage() {
  const [selected, setSelected] = useState<TestCallScenario>("basic");
  const { run, running, result, error } = useTestCall();
  const { push } = useToast();

  const uiState: VoiceUiState = running ? "connecting" : error ? "error" : result?.ok ? "speaking" : "idle";

  async function handleRun() {
    try {
      const res = await run(selected);
      push(res.ok ? "success" : "error", `Scenario "${res.scenario}" ${res.ok ? "passed" : "did not meet expectations"}.`);
    } catch {
      push("error", "Test call failed to run — see error below.");
    }
  }

  return (
    <AppShell title="Voice Test Lab">
      <div className={styles.banner}>
        <Badge tone="accent">Development Simulation</Badge>
        <p>Uses mock providers. No real phone call is made, no AWS or Exotel request leaves this machine.</p>
      </div>

      {/* Control-room panel — the engine state is the focal point, not a form. */}
      <section className={styles.engine}>
        <span className={styles.engineEyebrow}>AlterX Voice Engine</span>
        <div className={[styles.engineReadout, styles[uiState]].join(" ")}>
          <span className={styles.engineDot} aria-hidden />
          {STATE_READOUT[uiState]}
        </div>
        <div className={styles.waveformWrap}>
          <Waveform state={uiState} />
        </div>
      </section>

      <div className={styles.layout}>
        <Card>
          <CardHeader title="Scenario" subtitle="Runs entirely in-process against the real VoiceSession pipeline." />

          <div className={styles.scenarioList} role="radiogroup" aria-label="Test scenario">
            {SCENARIOS.map((s) => (
              <button
                key={s.value}
                role="radio"
                aria-checked={selected === s.value}
                className={[styles.scenarioOption, selected === s.value ? styles.scenarioActive : ""].join(" ")}
                onClick={() => setSelected(s.value)}
              >
                <span className={styles.scenarioLabel}>{s.label}</span>
                <span className={styles.scenarioDesc}>{s.description}</span>
              </button>
            ))}
          </div>

          <div className={styles.runRow}>
            <Button variant="primary" onClick={handleRun} loading={running}>
              {running ? "Running…" : "Run test simulation"}
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Result" subtitle="Real response from POST /api/dev/test-call." />
          {!result && !error && !running && (
            <p className={styles.placeholder}>Select a scenario and run it to see results here.</p>
          )}
          {running && <p className={styles.placeholder}>Running scenario &ldquo;{selected}&rdquo;…</p>}
          {error && <ErrorState message={error} onRetry={handleRun} />}
          {result && <TestResult result={result} />}
        </Card>
      </div>
    </AppShell>
  );
}
