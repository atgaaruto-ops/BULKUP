import { NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { isFirebaseConfigured } from "@/lib/firebase/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "bulkup",
    phase: 1,
    firebase: {
      clientConfigured: isFirebaseConfigured(),
      adminConfigured: isFirebaseAdminConfigured(),
    },
    loggingMode: "text-only",
  });
}
