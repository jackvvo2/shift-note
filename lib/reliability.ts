import { errorSignal } from "./tier-signal.ts";

export type FailureReason = "busy" | "quota" | "timeout" | "other";

export class GeminiFailure extends Error {
  reason: FailureReason;
  attempts: number;
  signal: string;

  constructor(reason: FailureReason, attempts: number, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = "GeminiFailure";
    this.reason = reason;
    this.attempts = attempts;
    this.signal = errorSignal(cause);
  }
}

type RetryOptions = {
  budgetMs: number;
  backoffMs: number;
  /** A retry with less time than this left would only end in a timeout. */
  minRetryMs: number;
};

/**
 * Runs one Gemini call and retries it once, only on a 503. A 429 is never retried:
 * the quota is already used up, so a retry only spends more of it.
 */
export async function callOnceWithRetry<T>(
  call: (signal: AbortSignal) => Promise<T>,
  { budgetMs, backoffMs, minRetryMs }: RetryOptions,
): Promise<{ value: T; attempts: number }> {
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), budgetMs);

  try {
    for (let attempts = 1; ; attempts += 1) {
      try {
        return { value: await call(controller.signal), attempts };
      } catch (error) {
        const reason = controller.signal.aborted ? "timeout" : reasonFor(error);
        const delay = backoffMs + Math.random() * backoffMs * 0.5;
        const timeLeft = budgetMs - (Date.now() - startedAt) - delay;
        if (reason !== "busy" || attempts > 1 || timeLeft < minRetryMs) {
          throw new GeminiFailure(reason, attempts, error);
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

function reasonFor(error: unknown): FailureReason {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 429) return "quota";
  if (status === 503) return "busy";
  return "other";
}
