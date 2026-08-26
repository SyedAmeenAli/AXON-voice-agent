import http from "node:http";
import express from "express";
import { env } from "./config/env";
import { healthRouter } from "./routes/health";
import { buildExotelRouter } from "./routes/exotel";
import { attachVoiceWebSocket } from "./voice/websocket";

const app = express();
app.use(express.urlencoded({ extended: false })); // Exotel status callback posts form-encoded
app.use(express.json());

app.use(healthRouter);
app.use(buildExotelRouter(env));

// Never leak stack traces in production responses.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[unhandled]", (err as Error)?.message ?? err);
  res.status(500).json({ ok: false, error: env.NODE_ENV === "production" ? "Internal error" : String(err) });
});

const httpServer = http.createServer(app);
attachVoiceWebSocket(httpServer, env);

httpServer.listen(env.PORT, () => {
  console.log(`voice-agent-platform listening on http://localhost:${env.PORT}`);
  console.log(`WebSocket endpoint: ws://localhost:${env.PORT}/voice/stream`);
  if (!env.PUBLIC_BASE_URL) {
    console.log("PUBLIC_BASE_URL not set — running in local-only mode (no real Exotel calls possible).");
  }
});

process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});
