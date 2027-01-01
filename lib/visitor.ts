import { createHash, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

export const VISITOR_COOKIE = "shift-note-visitor";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type Visitor = {
  cookieHash: string;
  /** Set when the visitor has no valid cookie yet and needs this one. */
  newCookie: string | null;
};

// A cookie only: the host passes on its own proxy addresses, not the visitor's, so a limit
// by address would be shared by everyone.
export function readVisitor(request: NextRequest): Visitor {
  const cookie = request.cookies.get(VISITOR_COOKIE)?.value ?? "";
  const newCookie = UUID.test(cookie) ? null : randomUUID();
  return { cookieHash: hash(newCookie ?? cookie), newCookie };
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}
