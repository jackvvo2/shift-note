import type { Review } from "./review";
import type { AnalyzeResponse } from "./types";

// Decisions stay in the owner's own browser: the site is public and has no sign-in,
// so a shared server copy would let one visitor change another's approvals.
const KEY = "shift-note:session:v2";

export type Session = { result: AnalyzeResponse | null; review: Review; sample: boolean };

export function loadSession(): Session | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null") as Session | null;
    return saved?.review?.lines && Array.isArray(saved.review.log) ? saved : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Private browsing can block storage. The page still works until it is closed.
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // See saveSession.
  }
}
