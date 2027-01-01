import { NextResponse, type NextRequest } from "next/server";
import { geminiConfigured, MODEL_ID } from "@/lib/gemini";
import { readVisitor } from "@/lib/visitor";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const live = geminiConfigured();
  return NextResponse.json({
    mode: live ? "live" : "demo",
    model: live ? MODEL_ID : null,
    restaurant: "Marigold Counter",
    // Shows each caller only their own value, to confirm that the host passes on real
    // visitor addresses. If it did not, every visitor would share one rate limit.
    network: readVisitor(request).ipHash?.slice(0, 8) ?? null,
  });
}
