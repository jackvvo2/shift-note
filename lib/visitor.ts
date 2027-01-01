import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";

export const VISITOR_COOKIE = "shift-note-visitor";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type Visitor = {
  cookieHash: string;
  /** Null when the host sends no address, so strangers never share one counter. */
  ipHash: string | null;
  /** Set when the visitor has no valid cookie yet and needs this one. */
  newCookie: string | null;
};

export function readVisitor(request: NextRequest): Visitor {
  const cookie = request.cookies.get(VISITOR_COOKIE)?.value ?? "";
  const newCookie = UUID.test(cookie) ? null : randomUUID();
  const ip = visitorAddress(request);
  return { cookieHash: hash(newCookie ?? cookie), ipHash: ip ? hash(ip) : null, newCookie };
}

// On the published app the host puts its own proxy addresses in x-forwarded-for, so a
// limit on that header would be shared by every visitor and lock them all out.
function visitorAddress(request: NextRequest): string | null {
  if (process.env.CURSOR_APP_ID?.trim()) return null;
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

/** The caller's own address headers, hashed, to find one that holds the real address. */
export function addressHeaders(request: NextRequest): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  for (const [name, value] of request.headers) {
    const addresses = value.split(/[,;\s"=]+/).filter((part) => isIP(part));
    if (addresses.length > 0) found[name] = addresses.map((address) => hash(address).slice(0, 8));
  }
  return found;
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}
