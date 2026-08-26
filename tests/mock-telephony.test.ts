import { describe, expect, it } from "vitest";
import { MockTelephonyProvider } from "../src/telephony/mock";

describe("MockTelephonyProvider", () => {
  it("returns a deterministic-shaped result without any network call", async () => {
    const provider = new MockTelephonyProvider();
    const result = await provider.createOutboundCall({ to: "+919876543210" });
    expect(result.providerCallId).toMatch(/^mock-call-/);
    expect(result.status).toBe("queued");
  });

  it("rejects an invalid phone number", async () => {
    const provider = new MockTelephonyProvider();
    await expect(provider.createOutboundCall({ to: "not-a-number" })).rejects.toThrow(/Invalid destination/);
  });
});
