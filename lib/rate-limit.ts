import { sql } from "./db";
import { RATE_LIMITS, type RateRule } from "./limits";
import type { Visitor } from "./visitor";

export type RateDecision = { allowed: true } | { allowed: false; rule: RateRule; retryAt: Date };

const memory = new Map<string, { used: number; expiresAt: number }>();

/** Counts one analysis against every rule, stopping at the first one that is used up. */
export async function countAnalysis(visitor: Visitor): Promise<RateDecision> {
  for (const rule of RATE_LIMITS) {
    const who = rule.by === "cookie" ? visitor.cookieHash : visitor.ipHash;
    if (!who) continue;
    const key = `${rule.by}:${rule.windowMs}:${who}`;
    const blockedUntil = await takeStored(key, rule).catch((error: unknown) => {
      // Without the database the limit still holds within this server process.
      console.error("rate limit store failed:", error instanceof Error ? error.message : error);
      return takeInMemory(key, rule);
    });
    if (blockedUntil) return { allowed: false, rule, retryAt: blockedUntil };
  }
  return { allowed: true };
}

/** Returns null when the use was counted, or the time the limit ends. */
async function takeStored(key: string, rule: RateRule): Promise<Date | null> {
  await sql("delete from rate_limits where expires_at <= now()");
  // A single statement, so requests sent at the same moment cannot pass the limit together.
  const taken = await sql(
    `insert into rate_limits as r (key, used, expires_at)
     values ($1, 1, now() + $2::int * interval '1 millisecond')
     on conflict (key) do update set used = r.used + 1 where r.used < $3::int
     returning used`,
    [key, rule.windowMs, rule.max],
  );
  if (taken.length > 0) return null;
  const [row] = await sql<{ expires_at: string | Date }>(
    "select expires_at from rate_limits where key = $1",
    [key],
  );
  return row ? new Date(row.expires_at) : new Date();
}

function takeInMemory(key: string, rule: RateRule): Date | null {
  const now = Date.now();
  const current = memory.get(key);
  if (!current || current.expiresAt <= now) {
    memory.set(key, { used: 1, expiresAt: now + rule.windowMs });
    return null;
  }
  if (current.used >= rule.max) return new Date(current.expiresAt);
  current.used += 1;
  return null;
}
