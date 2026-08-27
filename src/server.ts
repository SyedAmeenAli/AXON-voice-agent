import http from "node:http";
import express from "express";
import type { Env } from "./config/env";
import { env as defaultEnv } from "./config/env";
import { healthRouter } from "./routes/health";
import { buildExotelRouter } from "./routes/exotel";
import { buildDevRouter } from "./routes/dev";
import { attachVoiceWebSocket } from "./voice/websocket";

/** Builds the Express app. Exported (not just executed at module load) so tests and the voice-sim runner can boot the real app without a second copy of the wiring. */
export function createApp(env: Env) {
  const app = express();

  // Minimal, dev-only CORS for the web/ frontend (runs on a different port).
  // No new dependency for two headers. Production should front this with a
  // real reverse proxy / explicit origin allowlist — this is intentionally
  // permissive only outside production.
  app.use((req, res, next) => {
    if (env.NODE_ENV !== "production") {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.urlencoded({ extended: false })); // Exotel status callback posts form-encoded
  app.use(express.json());

  app.use(healthRouter(env));
  app.use(buildExotelRouter(env));
  app.use(buildDevRouter(env));

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[unhandled]", (err as Error)?.message ?? err);
    res.status(500).json({ ok: false, error: env.NODE_ENV === "production" ? "Internal error" : String(err) });
  });

  return app;
}

/** Builds the HTTP server + WebSocket gateway, but does not call .listen(). */
export function createHttpServer(env: Env): http.Server {
  const app = createApp(env);
  const httpServer = http.createServer(app);
  attachVoiceWebSocket(httpServer, env);
  return httpServer;
}

function main(): void {
  const env = defaultEnv;
  const httpServer = createHttpServer(env);

  httpServer.listen(env.PORT, () => {
    console.log(`voice-agent-platform listening on http://localhost:${env.PORT}`);
    console.log(`WebSocket endpoint: ws://localhost:${env.PORT}/voice/stream`);
    console.log(`Providers: voice=${env.VOICE_PROVIDER} telephony=${env.TELEPHONY_PROVIDER}`);
    if (env.VOICE_PROVIDER === "mock" && env.TELEPHONY_PROVIDER === "mock") {
      console.log("Running fully offline (mock providers) — no AWS, no Exotel, no cost.");
    }
    if (!env.PUBLIC_BASE_URL && env.TELEPHONY_PROVIDER === "exotel") {
      console.log("PUBLIC_BASE_URL not set — no real Exotel calls possible until it is.");
    }
  });

  process.on("unhandledRejection", (reason) => {
    console.error("[unhandledRejection]", reason);
  });
}

// Only auto-start when run directly (`node dist/server.js` / `tsx src/server.ts`),
// never when imported by tests or the voice-sim runner.
if (require.main === module) {
  main();
}
