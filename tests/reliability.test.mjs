import test from "node:test";
import assert from "node:assert/strict";
import { callOnceWithRetry } from "../lib/reliability.ts";

const options = { budgetMs: 1000, backoffMs: 5, minRetryMs: 10 };
const failure = (status) => Object.assign(new Error(`status ${status}`), { status });

/** Fails with each status in turn, then succeeds. */
function upstream(...statuses) {
  let calls = 0;
  return async () => {
    const status = statuses[calls++];
    if (status) throw failure(status);
    return "ok";
  };
}

test("one 503 is retried and can succeed", async () => {
  assert.deepEqual(await callOnceWithRetry(upstream(503), options), { value: "ok", attempts: 2 });
});

test("a second 503 stops there", async () => {
  await assert.rejects(callOnceWithRetry(upstream(503, 503), options), { reason: "busy", attempts: 2 });
});

test("429 is never retried", async () => {
  await assert.rejects(callOnceWithRetry(upstream(429), options), { reason: "quota", attempts: 1 });
});

test("a 429 after a 503 is reported as quota", async () => {
  await assert.rejects(callOnceWithRetry(upstream(503, 429), options), { reason: "quota", attempts: 2 });
});

test("other errors are not retried", async () => {
  await assert.rejects(callOnceWithRetry(upstream(400), options), { reason: "other", attempts: 1 });
});

test("a hung call ends at the time budget", async () => {
  const hang = (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
  await assert.rejects(callOnceWithRetry(hang, { ...options, budgetMs: 30 }), {
    reason: "timeout",
    attempts: 1,
  });
});

test("no retry starts when too little time is left", async () => {
  await assert.rejects(callOnceWithRetry(upstream(503), { ...options, minRetryMs: 5000 }), {
    reason: "busy",
    attempts: 1,
  });
});
