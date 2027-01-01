import { NextResponse } from "next/server";
import { geminiConfigured, MODEL_ID } from "@/lib/gemini";

export const runtime = "nodejs";

export async function GET() {
  const live = geminiConfigured();
  return NextResponse.json({
    mode: live ? "live" : "demo",
    model: live ? MODEL_ID : null,
    restaurant: "Marigold Counter",
  });
}
