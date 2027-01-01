import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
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
import { countAnalysis, type RateDecision } from "@/lib/rate-limit";
import { GeminiFailure, type FailureReason } from "@/lib/reliability";
import { RESTAURANT, SAMPLE_PHOTOS } from "@/lib/sample";
import { readSample, saveSample } from "@/lib/sample-cache";
import type { AnalyzeResponse } from "@/lib/types";
import { readVisitor, VISITOR_COOKIE, type Visitor } from "@/lib/visitor";

export const runtime = "nodejs";
export const maxDuration = 60;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/** For checks: how many Gemini requests one click made, and which quota served them. */
function geminiHeaders(attempts: number, signal: string) {
  return { "x-gemini-attempts": String(attempts), "x-gemini-signal": signal };
}

function reply(body: AnalyzeResponse, attempts: number, signal = "none") {
  return NextResponse.json(body, { headers: geminiHeaders(attempts, signal) });
}

const FAILURE_MESSAGES: Record<FailureReason, string> = {
  busy: "Gemini is busy right now, so your notes were not read. Try again in a minute.",
  quota: "The Gemini limit is used up for now, so your notes were not read. Try again later.",
  timeout: "Gemini took too long, so your notes were not read. Try a shorter memo or fewer photos.",
  other: "Gemini could not read this shift. Check the memo and photos, then try again.",
};

function rateLimitMessage({ rule, retryAt }: Extract<RateDecision, { allowed: false }>): string {
  const minutes = Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 60_000));
  const wait =
    minutes < 60
      ? `about ${minutes} minute${minutes === 1 ? "" : "s"}`
      : `about ${Math.ceil(minutes / 60)} hour${minutes <= 60 ? "" : "s"}`;
  const who = rule.by === "cookie" ? "You have" : "Your network has";
  return `${who} used ${rule.max} analyses for now. Everyone shares one small Gemini limit, so please try again in ${wait}.`;
}

/** Only for a live call that Gemini just refused with a 429 or 503. */
async function cachedSample(reason: FailureReason) {
  if (reason !== "busy" && reason !== "quota") return null;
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

export async function POST(request: NextRequest) {
  const visitor = readVisitor(request);
  const response = await analyze(request, visitor);
  if (visitor.newCookie) {
    response.cookies.set(VISITOR_COOKIE, visitor.newCookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
  }
  return response;
}

async function analyze(request: NextRequest, visitor: Visitor): Promise<NextResponse> {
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
        source: "demo",
        model: null,
        restaurant: RESTAURANT,
        lists: demoLists(),
        notice:
          "Demo mode: no Gemini key is set on the server. These lists are labeled sample output, not a Gemini result.",
      },
      0,
    );
  }

  // Counted only now, so a rejected file does not cost the visitor one of their tries.
  const rate = await countAnalysis(visitor);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: rateLimitMessage(rate) },
      {
        status: 429,
        headers: {
          "retry-after": String(Math.max(1, Math.ceil((rate.retryAt.getTime() - Date.now()) / 1000))),
        },
      },
    );
  }

  try {
    const { lists, attempts, signal } = await analyzeWithGemini({ audio, photos });
    if (useSample && countLines(lists) > 0) {
      await saveSample(lists, MODEL_ID).catch((error: unknown) => {
        console.error("sample cache write failed:", error instanceof Error ? error.message : error);
      });
    }
    return reply(
      {
        source: "live",
        model: MODEL_ID,
        restaurant: RESTAURANT,
        lists,
        notice: `Live result from ${MODEL_ID}. Nothing has been ordered.`,
      },
      attempts,
      signal,
    );
  } catch (error) {
    const reason = error instanceof GeminiFailure ? error.reason : "other";
    const attempts = error instanceof GeminiFailure ? error.attempts : 0;
    const signal = error instanceof GeminiFailure ? error.signal : "none";
    console.error(`gemini failed (${reason}, ${attempts} attempts):`, describeGeminiError(error));

    const cached = useSample ? await cachedSample(reason) : null;
    if (cached) {
      return reply(
        {
          source: "cache",
          model: cached.model,
          restaurant: RESTAURANT,
          lists: cached.lists,
          notice: "An earlier live Gemini result for this same sample shift. Nothing has been ordered.",
          cached: { at: cached.capturedAt, reason: cached.reason },
        },
        attempts,
        signal,
      );
    }
    const status = { busy: 503, quota: 429, timeout: 504, other: 502 }[reason];
    return NextResponse.json(
      { error: FAILURE_MESSAGES[reason] },
      { status, headers: geminiHeaders(attempts, signal) },
    );
  }
}
