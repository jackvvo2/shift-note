import { NextResponse, type NextRequest } from "next/server";
import { geminiConfigured, MODEL_ID } from "@/lib/gemini";
import { addressHeaders } from "@/lib/visitor";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const live = geminiConfigured();
  return NextResponse.json({
    mode: live ? "live" : "demo",
    model: live ? MODEL_ID : null,
    restaurant: "Marigold Counter",
    addresses: addressHeaders(request),
  });
}
