import { createHash, randomUUID } from "node:crypto";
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
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim();
  return { cookieHash: hash(newCookie ?? cookie), ipHash: ip ? hash(ip) : null, newCookie };
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}
