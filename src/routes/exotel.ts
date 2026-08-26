import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env";
import { hasExotelCallCredentials } from "../config/env";
import { ExotelProvider, isValidE164 } from "../telephony/exotel";

const callRequestSchema = z.object({
  phone: z.string().refine(isValidE164, { message: "phone must be E.164, e.g. +919876543210" }),
});

export function buildExotelRouter(env: Env): Router {
  const router = Router();
  const provider = new ExotelProvider(env);

  router.post("/api/calls", async (req, res) => {
    const parsed = callRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") });
      return;
    }

    if (!hasExotelCallCredentials(env)) {
      res.status(503).json({
        ok: false,
        error:
          "Exotel is not fully configured on this server (missing account SID / API key / API token / caller ID / PUBLIC_BASE_URL). No call was placed.",
      });
      return;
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
