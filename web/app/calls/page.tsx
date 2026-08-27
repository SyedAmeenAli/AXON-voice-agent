"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card, CardHeader } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { PhoneInput, makeEmptyPhoneValue, type PhoneInputValue } from "@/components/PhoneInput";
import { IconPhone, IconCheck } from "@/components/Icons";
import { ApiError, placeOutboundCall } from "@/lib/api";
import { toDisplay, toE164 } from "@/lib/phone";
import { useToast } from "@/components/Toast";
import { useHealth } from "@/hooks/useHealth";
import styles from "./page.module.css";

type CallButtonState = "idle" | "submitting" | "success" | "error";

/** Human-readable mapping for the real failure modes of POST /api/calls — never a raw stack trace. */
function describeCallError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 503) {
      return "Exotel isn't connected yet. Configure your telephony provider before placing a real call.";
    }
    if (err.status === 502) {
      return "The call couldn't be placed — the telephony provider reported a failure. Try again in a moment.";
    }
    if (err.status === 0) {
      return "Can't reach the backend — is it running?";
    }
    if (err.status === 400) {
      return err.message; // validation message from the backend's own E.164 check
    }
    return err.message || "Something went wrong placing the call.";
  }
  return "Something went wrong placing the call.";
}

const BUTTON_LABEL: Record<CallButtonState, string> = {
  idle: "Place call",
  submitting: "Connecting…",
  success: "Call initiated",
  error: "Try again",
};

export default function CallsPage() {
  const [phone, setPhone] = useState<PhoneInputValue>(makeEmptyPhoneValue());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [callState, setCallState] = useState<CallButtonState>("idle");
  const { push } = useToast();
  const { data: health } = useHealth();
  const isRealTelephony = health?.providers.telephony === "exotel";

  function openConfirm() {
    if (!phone.valid || callState === "submitting") return;
    setConfirmOpen(true);
  }

  async function confirmAndPlaceCall() {
    if (callState === "submitting") return; // prevent double submission
    setCallState("submitting");
    try {
      const e164 = toE164(phone.rawDigits, phone.country);
      const res = await placeOutboundCall(e164);
      setConfirmOpen(false);
      setCallState("success");
      push(
        "success",
        isRealTelephony
          ? `Call placed — Exotel SID ${res.callSid} (${res.status}).`
          : `Mock call queued — ${res.callSid} (${res.status}). No real phone call was made — TELEPHONY_PROVIDER is "mock".`
      );
      setTimeout(() => setCallState("idle"), 2500);
    } catch (err) {
      setConfirmOpen(false);
      setCallState("error");
      push("error", describeCallError(err));
    }
  }

  const displayNumber = toDisplay(phone.rawDigits, phone.country);

  return (
    <AppShell title="Calls">
      <div className={styles.layout}>
        <Card>
          <CardHeader title="Call history" subtitle="No persistence backend exists yet." />
          <EmptyState
            icon={<IconPhone width={22} height={22} />}
            title="No calls yet"
            description="Connect your telephony provider to start running real voice operations. This page will also need a persistence layer on the backend before history can show here — neither exists today."
            action={
              <Button variant="secondary" disabled title="No backend route exists yet to configure telephony from the UI">
                Configure telephony
              </Button>
            }
          />
        </Card>

        <Card>
          <CardHeader title="Place an outbound call" subtitle="Calls POST /api/calls on the real backend." />
          <div className={styles.form}>
            <PhoneInput value={phone} onChange={setPhone} disabled={callState === "submitting"} />
            {phone.valid && (
              <p className={styles.validConfirm}>
                <IconCheck width={14} height={14} aria-hidden />
                {displayNumber}
              </p>
            )}
            <p className={styles.hint}>
              {isRealTelephony
                ? "This places a real Exotel call — you'll be asked to confirm first."
                : 'Backend is running the mock telephony provider — no real call will be made. Set TELEPHONY_PROVIDER=exotel to go live.'}
            </p>
            <Button
              variant={callState === "error" ? "danger" : "primary"}
              loading={callState === "submitting"}
              disabled={!phone.valid || callState === "submitting"}
              onClick={openConfirm}
            >
              {BUTTON_LABEL[callState]}
            </Button>
          </div>
        </Card>
      </div>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Place call?">
        <div className={styles.confirmBody}>
          <p className={styles.confirmNumber}>{displayNumber}</p>
          <p className={styles.confirmWarning}>
            {isRealTelephony
              ? "An actual phone call will be initiated."
              : "Backend telephony provider is mock — this will not ring a real phone."}
          </p>
          <div className={styles.confirmActions}>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={callState === "submitting"} onClick={confirmAndPlaceCall}>
              Place call
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
