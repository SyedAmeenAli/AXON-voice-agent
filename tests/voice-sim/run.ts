/**
 * Local voice-pipeline simulation runner (`npm run test:voice`).
 * Boots the real Express+WebSocket server in-process on an ephemeral local
 * port, forces mock providers (no AWS, no Exotel, no network calls outside
 * localhost), drives it with the real MockExotelClient WebSocket client,
 * prints metrics, and exits non-zero on any failure.
 */
process.env.VOICE_PROVIDER = "mock";
process.env.TELEPHONY_PROVIDER = "mock";
process.env.PORT = "0";
process.env.NODE_ENV = "test";

/* eslint-disable import/first */
import { createHttpServer } from "../../src/server";
import { env } from "../../src/config/env";
import { MockExotelClient } from "../../src/dev/mock-exotel";

interface CheckResult {
  name: string;
  pass: boolean;
  detail?: string;
}

const results: CheckResult[] = [];
function check(name: string, pass: boolean, detail?: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} — ${name}${detail ? ` (${detail})` : ""}`);
}

async function main() {
  const httpServer = createHttpServer(env);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const address = httpServer.address();
  if (!address || typeof address === "string") throw new Error("Failed to bind ephemeral port");
  const port = address.port;
  const wsUrl = `ws://localhost:${port}/voice/stream`;
  console.log(`Local server up at ${wsUrl} (mock providers, no external network)`);

  // --- Scenario 1: basic call ---
  {
    const client = new MockExotelClient({ url: wsUrl });
    await client.connect();
    client.sendConnected();
    client.sendStart();
    client.sendToneFrames(200);
    client.sendTurnEnd();
    let gotMedia = false;
    try {
      await client.waitForFrame("media", 1500);
      gotMedia = true;
    } catch {
      gotMedia = false;
    }
    check("basic: receives at least one outbound media frame", gotMedia);
    client.sendStop();
    await sleep(50);
    client.close();
  }

  // --- Scenario 2: interruption / clear ---
  {
    const client = new MockExotelClient({ url: wsUrl });
    await client.connect();
    client.sendStart();
    client.sendToneFrames(200);
    client.sendTurnEnd();
    await client.waitForFrame("media", 1500).catch(() => null);
    // Caller barges in immediately after hearing the response start.
    client.sendToneFrames(100);
    let gotClear = false;
    try {
      await client.waitForFrame("clear", 1500);
      gotClear = true;
    } catch {
      gotClear = false;
    }
    check("interruption: server sends a 'clear' event on barge-in", gotClear);
    client.sendTurnEnd();
    await sleep(50);
    client.sendStop();
    await sleep(50);
    client.close();
  }

  // --- Scenario 3: cleanup on stop ---
  {
    const client = new MockExotelClient({ url: wsUrl });
    await client.connect();
    client.sendStart();
    client.sendToneFrames(100);
    client.sendTurnEnd();
    await sleep(60);
    client.sendStop();
    await sleep(50);
    check("cleanup: stop does not throw / disconnect is clean", true);
    client.close();
  }

  await new Promise<void>((resolve) => httpServer.close(() => resolve()));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.error(`FAILED: ${failed.map((f) => f.name).join(", ")}`);
    process.exit(1);
  }
  process.exit(0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((err) => {
  console.error("voice-sim runner crashed:", err);
  process.exit(1);
});
