// Runs the built app against a fake Gemini. Uses no quota. Needs `npm run build` first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { startFakeGemini } from "./fake-gemini.mjs";

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const FAKE_KEY = ["fake", "key", "for", "tests"].join("-");
const SEEDED_AT = "2027-01-01T19:08:48.000Z";

const gemini = await startFakeGemini();
const env = { ...process.env, GEMINI_API_KEY: FAKE_KEY, GOOGLE_GEMINI_BASE_URL: gemini.url };
delete env.DATABASE_URL;
delete env.CURSOR_APP_ID;
const app = spawn("node", ["node_modules/next/dist/bin/next", "start", "--port", String(PORT)], { env });
let serverLog = "";
app.stdout.on("data", (chunk) => (serverLog += chunk));
app.stderr.on("data", (chunk) => (serverLog += chunk));

let visitor = 0;
const newVisitor = () => ({ ip: `10.0.0.${(visitor += 1)}`, cookie: "" });

async function analyze(fields, ...responses) {
  return analyzeAs(newVisitor(), fields, ...responses);
}

async function analyzeAs(who, fields, ...responses) {
  gemini.state.calls = 0;
  gemini.state.queue = responses;
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  const startedAt = Date.now();
  const response = await fetch(`${BASE}/api/analyze`, {
    method: "POST",
    body: form,
    headers: { "x-forwarded-for": who.ip, cookie: who.cookie },
  });
  who.cookie = response.headers.get("set-cookie")?.split(";")[0] ?? who.cookie;
  const text = await response.text();
  assert.equal(text.includes(FAKE_KEY), false, "the key must not reach the browser");
  assert.equal(Number(response.headers.get("x-gemini-attempts") ?? 0), gemini.state.calls);
  return { status: response.status, body: JSON.parse(text), calls: gemini.state.calls, ms: Date.now() - startedAt };
}

async function check(name, run) {
  await run();
  console.log(`ok - ${name}`);
}

const sample = { sample: "1" };
const upload = { audio: new File([new Uint8Array(2000)], "memo.mp3", { type: "audio/mpeg" }) };

try {
  for (let i = 0; i < 60; i += 1) {
    if (await fetch(`${BASE}/api/status`).then((r) => r.ok, () => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  await check("sample, 429: seeded real result, one call", async () => {
    const r = await analyze(sample, 429);
    assert.equal(r.status, 200);
    assert.equal(r.body.source, "cache");
    assert.deepEqual(r.body.cached, { at: SEEDED_AT, reason: "quota" });
    assert.equal(r.calls, 1);
  });
  await check("sample, 503 twice: cached result after exactly one retry", async () => {
    const r = await analyze(sample, 503, 503);
    assert.deepEqual(r.body.cached, { at: SEEDED_AT, reason: "busy" });
    assert.equal(r.calls, 2);
  });
  await check("upload, 429 and 503: clear error, never the sample's lists", async () => {
    const quota = await analyze(upload, 429);
    assert.equal(quota.status, 429);
    assert.match(quota.body.error, /limit is used up/);
    const busy = await analyze(upload, 503, 503);
    assert.equal(busy.status, 503);
    assert.equal(busy.body.lists, undefined);
  });
  await check("upload success does not replace the saved sample", async () => {
    assert.equal((await analyze(upload, "ok")).body.source, "live");
    assert.equal((await analyze(sample, 429)).body.cached.at, SEEDED_AT);
  });
  await check("sample, bad request or garbled output: error, not the cache", async () => {
    assert.equal((await analyze(sample, 400)).status, 502);
    assert.equal((await analyze(sample, "garbled")).status, 502);
  });
  await check("sample, 503 then success: live, and saved for next time", async () => {
    const r = await analyze(sample, 503, "ok");
    assert.equal(r.body.source, "live");
    assert.equal(r.body.cached, undefined);
    assert.equal(r.calls, 2);
    const next = await analyze(sample, 429);
    assert.equal(next.body.lists.prep[0].text, "FAKE herb oil");
    assert.ok(Date.now() - Date.parse(next.body.cached.at) < 60_000);
  });
  await check("sample, working Gemini: always a new live call, even with a saved result", async () => {
    const r = await analyze(sample, "ok");
    assert.equal(r.body.source, "live");
    assert.equal(r.calls, 1);
  });
  await check("one browser: 3 analyses in 10 minutes, then a friendly message and no Gemini call", async () => {
    const who = newVisitor();
    for (let i = 0; i < 3; i += 1) assert.equal((await analyzeAs(who, sample, "ok")).status, 200);
    const blocked = await analyzeAs(who, sample, "ok");
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /You have used 3 analyses.*about 10 minutes/);
    assert.equal(blocked.body.lists, undefined);
    assert.equal(blocked.calls, 0);
    who.ip = newVisitor().ip;
    assert.equal((await analyzeAs(who, sample, "ok")).calls, 0, "a new address must not reset it");
  });
  await check("one address without cookies: 6 in 10 minutes, also when sent all at once", async () => {
    const { ip } = newVisitor();
    gemini.state.calls = 0;
    gemini.state.queue = [];
    const statuses = await Promise.all(
      Array.from({ length: 12 }, async () => {
        const body = new FormData();
        body.append("sample", "1");
        const headers = { "x-forwarded-for": ip };
        return (await fetch(`${BASE}/api/analyze`, { method: "POST", body, headers })).status;
      }),
    );
    assert.equal(statuses.filter((status) => status === 200).length, 6);
    assert.equal(gemini.state.calls, 6);
  });
  await check("rejected input does not use up a visitor's tries", async () => {
    const who = newVisitor();
    for (let i = 0; i < 5; i += 1) assert.equal((await analyzeAs(who, { x: "1" })).status, 400);
    assert.equal((await analyzeAs(who, sample, "ok")).status, 200);
  });
  await check("sample, hung Gemini: error, not the cache, before the host's 30 s limit", async () => {
    const r = await analyze(sample, "hang");
    assert.equal(r.status, 504);
    assert.equal(r.body.lists, undefined);
    assert.ok(r.ms < 28_000, `${r.ms} ms`);
  });
  await check("empty submission: clear message, no Gemini call", async () => {
    const r = await analyze({ x: "1" });
    assert.equal(r.status, 400);
    assert.equal(r.calls, 0);
  });
  assert.equal(serverLog.includes(FAKE_KEY), false, "the key must not reach the log");
  console.log("all fallback checks passed");
} catch (error) {
  console.error(serverLog.slice(-3000));
  throw error;
} finally {
  app.kill();
  gemini.close();
}
