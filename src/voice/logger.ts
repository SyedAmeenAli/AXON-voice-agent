/** Structured, secret-safe logging. Defense in depth: redacts known-sensitive keys even if a caller slips one in by mistake. */
const FORBIDDEN_KEYS = new Set([
  "awssecretaccesskey",
  "awsaccesskeyid",
  "exotelapikey",
  "exotelapitoken",
  "authorization",
  "apikey",
  "apitoken",
  "secret",
  "password",
  "phone",
  "audio",
  "payload",
  "rawaudio",
]);

function redact(fields: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      safe[key] = "[redacted]";
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  const record = {
    event,
    ...redact(fields),
    timestamp: new Date().toISOString(),
  };
  console.log(JSON.stringify(record));
}
