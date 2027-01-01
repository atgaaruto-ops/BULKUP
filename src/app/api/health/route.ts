import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { isFirebaseConfigured } from "@/lib/firebase/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "bulkup",
    phase: 2,
    timezone: "Asia/Kolkata",
    firebase: {
      clientConfigured: isFirebaseConfigured(),
      adminConfigured: isFirebaseAdminConfigured(),
    },
    ai: {
      provider: "gemini",
      configured: isGeminiConfigured(),
      model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    },
    loggingMode: "text-only",
  });
}
