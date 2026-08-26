/** Provider-independent telephony contract. Exotel is the first implementation; Plivo/Twilio can follow later without touching call sites. */
export interface OutboundCallRequest {
  /** Destination phone number, E.164, e.g. +919876543210 */
  to: string;
}

export interface OutboundCallResult {
  providerCallId: string;
  status: string;
}

export interface TelephonyProvider {
  createOutboundCall(req: OutboundCallRequest): Promise<OutboundCallResult>;
}
