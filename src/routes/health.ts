import { Router } from "express";
import type { Env } from "../config/env";

export function healthRouter(env: Env): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "voice-agent-platform",
      mode: env.NODE_ENV,
      providers: {
        telephony: env.TELEPHONY_PROVIDER,
        voice: env.VOICE_PROVIDER,
      },
    });
  });

  return router;
}
