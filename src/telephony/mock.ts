import { randomUUID } from "node:crypto";
import type { OutboundCallRequest, OutboundCallResult, TelephonyProvider } from "./interface";
import { isValidE164 } from "./exotel";

/** LOCAL MOCK — deterministic, offline. Never contacts Exotel or any network. */
export class MockTelephonyProvider implements TelephonyProvider {
  async createOutboundCall(req: OutboundCallRequest): Promise<OutboundCallResult> {
    if (!isValidE164(req.to)) {
      throw new Error(`Invalid destination phone number: ${req.to}`);
    }
    return {
      providerCallId: `mock-call-${randomUUID()}`,
      status: "queued",
    };
  }
}
