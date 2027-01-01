type Loose = Record<string, unknown> | null | undefined;

/**
 * What Gemini said about the quota or tier that served a call, for checking which plan
 * the key is on. Built only from the parts named here, so nothing else from an upstream
 * message can reach the browser.
 */
export function successSignal(response: unknown): string {
  const usage = (response as { usageMetadata?: Loose } | null)?.usageMetadata;
  const headers = (response as { sdkHttpResponse?: { headers?: Loose } } | null)?.sdkHttpResponse?.headers;
  const parts = [
    ["service-tier", usage?.serviceTier],
    ["traffic-type", usage?.trafficType],
    ...Object.entries(headers ?? {}).filter(([name]) => /^x-(gemini|ratelimit)-/i.test(name)),
  ];
  return parts
    .filter(([, value]) => typeof value === "string" && /^[\w.-]{1,40}$/.test(value))
    .map(([name, value]) => `${name}=${value}`)
    .join("; ") || "none";
}

export function errorSignal(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  const message = error instanceof Error ? error.message : "";
  const metrics = new Set(message.match(/generate_content_[a-z_]{1,60}/g) ?? []);
  return [`status=${typeof status === "number" ? status : "none"}`, ...[...metrics].map((m) => `quota=${m}`)].join("; ");
}
