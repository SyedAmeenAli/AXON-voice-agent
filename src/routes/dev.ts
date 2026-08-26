import { Router } from "express";
import { z } from "zod";
import type { Env } from "../config/env";
import { runTestCallScenario, type TestCallScenario } from "../voice/test-scenarios";

const SCENARIOS: TestCallScenario[] = [
  "basic",
  "interruption",
  "disconnect",
  "malformed-audio",
  "slow-response",
  "multiple-turns",
];

const requestSchema = z.object({
  scenario: z.enum(SCENARIOS as [TestCallScenario, ...TestCallScenario[]]),
});

/**
 * Local-only test-call endpoint. Drives a full VoiceSession entirely
 * in-process against a FakeWebSocket + MockVoiceProvider — this NEVER
 * touches Exotel or AWS, regardless of how VOICE_PROVIDER/TELEPHONY_PROVIDER
 * are configured on this server.
 */
export function buildDevRouter(env: Env): Router {
  const router = Router();

  router.post("/api/dev/test-call", async (req, res) => {
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: `Invalid scenario. Supported: ${SCENARIOS.join(", ")}`,
      });
      return;
    }

    try {
      const result = await runTestCallScenario(env, parsed.data.scenario);
      res.status(200).json(result);
    } catch (err) {
      res.status(500).json({ ok: false, error: (err as Error).message });
    }
  });

  return router;
}
