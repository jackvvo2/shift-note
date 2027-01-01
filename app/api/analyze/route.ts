import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { demoLists } from "@/lib/demo-result";
import {
  analyzeWithGemini,
  geminiConfigured,
  MODEL_ID,
  probeGemini,
  sanitizeGeminiError,
  type MediaPart,
} from "@/lib/gemini";
import {
  AUDIO_TYPES,
  MAX_AUDIO_BYTES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MAX_TOTAL_BYTES,
  PHOTO_TYPES,
} from "@/lib/limits";
import { allowRequest } from "@/lib/rate-limit";
import { RESTAURANT, SAMPLE_PHOTOS } from "@/lib/sample";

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

async function fileToPart(file: File, photoId?: string): Promise<MediaPart> {
  const buffer = Buffer.from(await file.arrayBuffer());
  return {
    mimeType: file.type || "application/octet-stream",
    data: buffer.toString("base64"),
    photoId,
  };
}

async function loadSample(): Promise<{ audio: MediaPart; photos: MediaPart[] }> {
  const dir = path.join(process.cwd(), "public", "sample");
  const audioBytes = await readFile(path.join(dir, "memo.mp3"));
  const photos: MediaPart[] = [];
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
  const probe = String(form.get("probe") || "");
  const note = String(form.get("note") || "").trim();
  let audio: MediaPart | undefined;
  const photos: MediaPart[] = [];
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
        photos.push(await fileToPart(photo, `upload-${index + 1}`));
      }
    }
  } catch {
    return jsonError("Could not read the sample shift files.", 500);
  }

  if (total > MAX_TOTAL_BYTES) {
    return jsonError("Those files together are too large. Remove a photo and try again.", 400);
  }

  if (!audio && photos.length === 0 && !note && probe !== "text") {
    return jsonError("Add a voice memo, a photo, or load the sample shift.", 400);
  }

  if (!geminiConfigured()) {
    return NextResponse.json({
      mode: "demo",
      model: null,
      restaurant: RESTAURANT,
      lists: demoLists(),
      notice:
        "Demo mode: GEMINI_API_KEY is not set on the server. These lists are labeled sample output, not a Gemini result.",
    });
  }

  try {
    if (probe) {
      const prompt =
        probe === "text"
          ? note || "Reply with exactly: SHIFT_NOTE_TEXT_OK"
          : probe === "audio"
            ? "Transcribe this closing memo. Include the sentence about Meyer lemons."
            : probe === "image"
              ? "Read this close sheet photo. What restaurant name is printed at the top?"
              : "You have a voice memo and photos. Name the restaurant, one prep item, and the lime invoice price.";
      const started = Date.now();
      const excerpt = await probeGemini({ audio, photos, note: prompt, prompt });
      return NextResponse.json({
        mode: "live",
        model: MODEL_ID,
        probe,
        ms: Date.now() - started,
        excerpt: excerpt.slice(0, 800),
      });
    }

    const lists = await analyzeWithGemini({ audio, photos, note });
    return NextResponse.json({
      mode: "live",
      model: MODEL_ID,
      restaurant: RESTAURANT,
      lists,
      notice: "Live Gemini result from gemini-3.8-flash. Nothing has been ordered.",
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    const detail = sanitizeGeminiError(error);
    const message = aborted
      ? "Gemini took too long. Try again with a shorter memo or fewer photos."
      : "Gemini could not read this shift. Check the memo and photos, then retry.";
    return NextResponse.json({ error: message, detail }, { status: aborted ? 504 : 502 });
  }
}
