import test from "node:test";
import assert from "node:assert/strict";
import { errorSignal, successSignal } from "../lib/tier-signal.ts";

test("a quota error names its quota and nothing else from the message", () => {
  const secret = "AIza" + "Sy" + "NotARealKey";
  const error = Object.assign(
    new Error(`key=${secret} metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20`),
    { status: 429 },
  );
  assert.equal(errorSignal(error), "status=429; quota=generate_content_free_tier_requests");
});

test("a success reports only tier fields", () => {
  const response = {
    usageMetadata: { serviceTier: "standard", totalTokenCount: 5 },
    sdkHttpResponse: { headers: { "x-gemini-service-tier": "standard", server: "x", "set-cookie": "a=b" } },
  };
  assert.equal(successSignal(response), "service-tier=standard; x-gemini-service-tier=standard");
  assert.equal(successSignal({}), "none");
});
