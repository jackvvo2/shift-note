#!/usr/bin/env node
/**
 * Jan 3 go/no-go probe: native audio + image input to gemini-3.8-flash.
 * Reads GEMINI_API_KEY from the environment. Never prints the key.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-3.8-flash";
const root = process.cwd();
const outPath = process.argv[2] || "/tmp/shift-note-gemini-probe.json";

function keyFromEnv() {
  const key = process.env.GEMINI_API_KEY;
  return key && key.trim() ? key.trim() : "";
}

async function inline(file, mimeType) {
  const data = (await readFile(file)).toString("base64");
  return { inlineData: { mimeType, data } };
}

async function runCase(ai, name, parts) {
  const started = Date.now();
  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts }],
      config: { thinkingConfig: { thinkingLevel: "LOW" } },
    });
    const text = (response.text || "").trim();
    return {
      name,
      ok: Boolean(text),
      ms: Date.now() - started,
      excerpt: text.slice(0, 500),
    };
  } catch (error) {
    return {
      name,
      ok: false,
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  const key = keyFromEnv();
  if (!key) {
    const report = {
      model: MODEL,
      ran: false,
      reason: "GEMINI_API_KEY is not set in this environment",
    };
    await writeFile(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    process.exit(2);
  }

  const ai = new GoogleGenAI({ apiKey: key });
  const closeSheet = path.join(root, "public/sample/close-sheet.jpg");
  const invoice = path.join(root, "public/sample/invoice.jpg");
  const memo = path.join(root, "public/sample/memo.mp3");

  const cases = [];
  cases.push(
    await runCase(ai, "text", [
      { text: "Reply with exactly: SHIFT_NOTE_TEXT_OK" },
    ]),
  );
  cases.push(
    await runCase(ai, "image", [
      { text: "Read this close sheet photo. What restaurant name is printed at the top? Reply with the name only." },
      await inline(closeSheet, "image/jpeg"),
    ]),
  );
  cases.push(
    await runCase(ai, "audio", [
      { text: "Transcribe this closing memo. Include the sentence about Meyer lemons." },
      await inline(memo, "audio/mpeg"),
    ]),
  );
  cases.push(
    await runCase(ai, "audio_and_images", [
      {
        text: "You have a voice memo and two photos. Name the restaurant, one prep item, and the lime invoice price.",
      },
      await inline(memo, "audio/mpeg"),
      await inline(closeSheet, "image/jpeg"),
      await inline(invoice, "image/jpeg"),
    ]),
  );

  const imageOk = cases.find((item) => item.name === "image")?.ok;
  const audioOk = cases.find((item) => item.name === "audio")?.ok;
  const comboOk = cases.find((item) => item.name === "audio_and_images")?.ok;
  const report = {
    model: MODEL,
    ran: true,
    goNativeAudio: Boolean(audioOk),
    goNativeImage: Boolean(imageOk),
    goCombined: Boolean(comboOk),
    cases,
  };
  await writeFile(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.goNativeAudio && report.goNativeImage && report.goCombined ? 0 : 1);
}

main();
