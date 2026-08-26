import type { Server as HttpServer } from "node:http";
import { WebSocketServer } from "ws";
import type { Env } from "../config/env";
import { VoiceSession } from "./session";

/** Attaches the Exotel AgentStream WebSocket endpoint (/voice/stream) to an existing HTTP server. */
export function attachVoiceWebSocket(httpServer: HttpServer, env: Env): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: "/voice/stream" });

  wss.on("connection", (ws) => {
    console.log("[voice/stream] Exotel connection opened");
    new VoiceSession(ws, env);
  });

  wss.on("error", (err) => {
    console.error("[voice/stream] WebSocketServer error:", err.message);
  });

  return wss;
}
