import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env";
import { isValidE164 } from "../telephony/exotel";
import { createTelephonyProvider, MissingProviderCredentialsError } from "../voice/provider-factory";

const callRequestSchema = z.object({
  phone: z.string().refine(isValidE164, { message: "phone must be E.164, e.g. +919876543210" }),
});

export function buildExotelRouter(env: Env): Router {
  const router = Router();

  router.post("/api/calls", async (req, res) => {
    const parsed = callRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") });
      return;
    }

    let provider;
    try {
      provider = createTelephonyProvider(env);
    } catch (err) {
      if (err instanceof MissingProviderCredentialsError) {
        res.status(503).json({ ok: false, error: err.message });
        return;
      }
      throw err;
    }

    try {
      const result = await provider.createOutboundCall({ to: parsed.data.phone });
      res.status(202).json({ ok: true, callSid: result.providerCallId, status: result.status });
    } catch (err) {
      const message = env.NODE_ENV === "production" ? "Failed to place call" : (err as Error).message;
      console.error("[POST /api/calls] failed:", (err as Error).message);
      res.status(502).json({ ok: false, error: message });
    }
  });

  router.post("/api/exotel/status", (req, res) => {
    const body = req.body ?? {};
    const callSid = body.CallSid ?? body.call_sid ?? body.Sid ?? "unknown";
    const status = body.Status ?? body.status ?? body.CallStatus ?? "unknown";
    console.log(
      JSON.stringify({
        event: "exotel_status_callback",
        callSid,
        status,
        timestamp: new Date().toISOString(),
      })
    );
    res.status(200).json({ ok: true });
  });

  return router;
}
