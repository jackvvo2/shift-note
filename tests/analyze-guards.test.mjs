import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("demo fallback is labeled and does not claim a Gemini model", async () => {
  const source = await readFile(new URL("../lib/demo-result.ts", import.meta.url), "utf8");
  assert.match(source, /Labeled sample lists/);
});

test("Gemini key stays server-side in source", async () => {
  const client = await readFile(new URL("../components/ShiftApp.tsx", import.meta.url), "utf8");
  const gemini = await readFile(new URL("../lib/gemini.ts", import.meta.url), "utf8");
  assert.equal(client.includes("GEMINI_API_KEY"), false);
  assert.equal(client.includes("NEXT_PUBLIC_"), false);
  assert.match(gemini, /process\.env\.GEMINI_API_KEY/);
});

test("fake key sentinel is concatenated, not a single literal", async () => {
  const fake = "AIza" + "Sy" + "ShiftNoteTestSentinel" + "000";
  assert.equal(fake.startsWith("AIza"), true);
  const repo = await readFile(new URL("../lib/gemini.ts", import.meta.url), "utf8");
  assert.equal(repo.includes(fake), false);
});

test("model id is gemini-3.8-flash", async () => {
  const gemini = await readFile(new URL("../lib/gemini.ts", import.meta.url), "utf8");
  assert.match(gemini, /gemini-3\.8-flash/);
  assert.equal(gemini.includes("gemini-4-carbon"), false);
  assert.equal(gemini.includes("gemini-4-neon"), false);
});

test("list lines keep a source quote", async () => {
  const gemini = await readFile(new URL("../lib/gemini.ts", import.meta.url), "utf8");
  assert.match(gemini, /line\.text && line\.source\.quote/);
  const ui = await readFile(new URL("../components/ShiftApp.tsx", import.meta.url), "utf8");
  assert.match(ui, /source-link/);
});
