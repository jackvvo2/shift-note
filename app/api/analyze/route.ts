import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { demoLists } from "@/lib/demo-result";
import {
  analyzeWithGemini,
  describeGeminiError,
  geminiConfigured,
  MODEL_ID,
  type MediaPart,
  type PhotoPart,
} from "@/lib/gemini";
import {
  AUDIO_TYPES,
  MAX_AUDIO_BYTES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MAX_TOTAL_BYTES,
  PHOTO_TYPES,
} from "@/lib/limits";
import { countLines } from "@/lib/normalize";
import { allowRequest } from "@/lib/rate-limit";
import { GeminiFailure, type FailureReason } from "@/lib/reliability";
import { RESTAURANT, SAMPLE_PHOTOS } from "@/lib/sample";
import { readSample, saveSample } from "@/lib/sample-cache";
import type { AnalyzeResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function reply(body: AnalyzeResponse, attempts: number) {
  // Lets a test count how many quota-spending Gemini requests one click made.
  return NextResponse.json(body, { headers: { "x-gemini-attempts": String(attempts) } });
}

const FAILURE_MESSAGES: Record<FailureReason, string> = {
  busy: "Gemini is busy right now, so your notes were not read. Try again in a minute.",
  quota: "The free Gemini limit is used up for now, so your notes were not read. Try again later.",
  timeout: "Gemini took too long, so your notes were not read. Try a shorter memo or fewer photos.",
  other: "Gemini could not read this shift. Check the memo and photos, then try again.",
};

async function cachedSample(reason: FailureReason) {
  if (reason === "other") return null;
  try {
    const cached = await readSample();
    return cached ? { ...cached, reason } : null;
  } catch (error) {
    console.error("sample cache read failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

async function fileToPart(file: File): Promise<MediaPart> {
  const buffer = Buffer.from(await file.arrayBuffer());
  return {
    mimeType: file.type || "application/octet-stream",
    data: buffer.toString("base64"),
  };
}

async function loadSample(): Promise<{ audio: MediaPart; photos: PhotoPart[] }> {
  const dir = path.join(process.cwd(), "public", "sample");
  const audioBytes = await readFile(path.join(dir, "memo.mp3"));
  const photos: PhotoPart[] = [];
  for (const photo of SAMPLE_PHOTOS) {
    const bytes = await readFile(path.join(dir, photo.file));
    photos.push({
      mimeType: "image/jpeg",
      data: bytes.toString("base64"),
      photoId: photo.id,
    });
  }
  return {
    audio: {
      mimeType: "audio/mpeg",
      data: audioBytes.toString("base64"),
    },
    photos,
  };
}

export async function POST(request: Request) {
  if (!allowRequest(clientKey(request))) {
    return jsonError("Too many analyze requests. Wait a few minutes and try again.", 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Add a voice memo, a photo, or load the sample shift.", 400);
  }

  const useSample = String(form.get("sample") || "") === "1";
  let audio: MediaPart | undefined;
  const photos: PhotoPart[] = [];
  let total = 0;

  try {
    if (useSample) {
      const sample = await loadSample();
      audio = sample.audio;
      photos.push(...sample.photos);
    } else {
      const audioFile = form.get("audio");
      if (audioFile instanceof File && audioFile.size > 0) {
        if (!AUDIO_TYPES.has(audioFile.type) && audioFile.type !== "") {
          return jsonError("That audio type is not supported. Use wav, mp3, m4a, ogg, or webm.", 400);
        }
        if (audioFile.size > MAX_AUDIO_BYTES) {
          return jsonError("The voice memo is too large. Keep it under 8 MB.", 400);
        }
        total += audioFile.size;
        audio = await fileToPart(audioFile);
        if (!audio.mimeType || audio.mimeType === "application/octet-stream") {
          audio.mimeType = "audio/webm";
        }
      }

      const photoFiles = form.getAll("photos").filter((item): item is File => item instanceof File);
      if (photoFiles.length > MAX_PHOTOS) {
        return jsonError("Add at most 4 photos.", 400);
      }
      for (const [index, photo] of photoFiles.entries()) {
        if (photo.size === 0) continue;
        if (!PHOTO_TYPES.has(photo.type) && photo.type !== "") {
          return jsonError("Photos must be JPEG, PNG, WebP, or HEIC.", 400);
        }
        if (photo.size > MAX_PHOTO_BYTES) {
          return jsonError("A photo is too large. Keep each photo under 6 MB.", 400);
        }
        total += photo.size;
        const part = await fileToPart(photo);
        photos.push({
          ...part,
          mimeType: photo.type || "image/jpeg",
          photoId: `upload-${index + 1}`,
        });
      }
    }
  } catch {
    return jsonError("Could not read those files. Try adding them again.", 500);
  }

  if (total > MAX_TOTAL_BYTES) {
    return jsonError("Those files together are too large. Remove a photo and try again.", 400);
  }

  if (!audio && photos.length === 0) {
    return jsonError("Add a voice memo, a photo, or load the sample shift.", 400);
  }

  if (!geminiConfigured()) {
    return reply(
      {
        mode: "demo",
        model: null,
        restaurant: RESTAURANT,
        lists: demoLists(),
        notice:
          "Demo mode: no Gemini key is set on the server. These lists are labeled sample output, not a Gemini result.",
      },
      0,
    );
  }

  try {
    const { lists, attempts } = await analyzeWithGemini({ audio, photos });
    if (useSample && countLines(lists) > 0) {
      await saveSample(lists, MODEL_ID).catch((error: unknown) => {
        console.error("sample cache write failed:", error instanceof Error ? error.message : error);
      });
    }
    return reply(
      {
        mode: "live",
        model: MODEL_ID,
        restaurant: RESTAURANT,
        lists,
        notice: `Live result from ${MODEL_ID}. Nothing has been ordered.`,
      },
      attempts,
    );
  } catch (error) {
    const reason = error instanceof GeminiFailure ? error.reason : "other";
    const attempts = error instanceof GeminiFailure ? error.attempts : 0;
    console.error(`gemini failed (${reason}, ${attempts} attempts):`, describeGeminiError(error));

    const cached = useSample ? await cachedSample(reason) : null;
    if (cached) {
      return reply(
        {
          mode: "cached",
          model: cached.model,
          restaurant: RESTAURANT,
          lists: cached.lists,
          notice: "An earlier live Gemini result for this same sample shift. Nothing has been ordered.",
          cached: { at: cached.capturedAt, reason: cached.reason },
        },
        attempts,
      );
    }
    const status = { busy: 503, quota: 429, timeout: 504, other: 502 }[reason];
    return NextResponse.json(
      { error: FAILURE_MESSAGES[reason] },
      { status, headers: { "x-gemini-attempts": String(attempts) } },
    );
  }
}
