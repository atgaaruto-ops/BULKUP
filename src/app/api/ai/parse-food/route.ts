import { NextResponse } from "next/server";
import { getFoodParserService, isGeminiConfigured } from "@/lib/ai/gemini";
import { FoodParseError } from "@/lib/ai/provider";
import { buildConfirmationDraft } from "@/lib/nutrition/calculator";
import {
  ParseFoodRequestSchema,
  type ParseFoodResponse,
} from "@/lib/nutrition/schemas";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { verifyBearerToken } from "@/lib/firebase/server-auth";

export async function POST(request: Request) {
  // Enforce authentication when Firebase Admin SDK is configured
  if (isFirebaseAdminConfigured()) {
    const user = await verifyBearerToken(request);
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required to parse food descriptions." },
        { status: 401 }
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const validated = ParseFoodRequestSchema.safeParse(body);
  if (!validated.success) {
    return NextResponse.json(
      {
        error: validated.error.issues[0]?.message || "Invalid food description.",
        issues: validated.error.issues,
      },
      { status: 400 }
    );
  }

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured on the server yet. Add it to .env.local or log items manually below.",
        code: "missing_api_key",
      },
      { status: 503 }
    );
  }

  try {
    const parser = getFoodParserService();
    const { parsed, model } = await parser.parseMealText({
      text: validated.data.text,
      mealTypeHint: validated.data.mealTypeHint,
    });

    const draft = buildConfirmationDraft(parsed);

    const response: ParseFoodResponse = {
      mealType: validated.data.mealTypeHint ?? parsed.mealType,
      description: validated.data.text,
      items: draft.items,
      requiresClarification: draft.requiresClarification,
      clarificationQuestions: draft.clarificationQuestions,
      totals: draft.totals,
      nutritionStatus: draft.nutritionStatus,
      model,
    };

    // Never auto-save AI responses to Firestore — return draft for explicit user confirmation.
    return NextResponse.json(response, { status: 200 });
  } catch (err) {
    if (err instanceof FoodParseError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        error: "Unable to parse food description right now. Please try again or enter manually.",
        code: "upstream_error",
      },
      { status: 500 }
    );
  }
}
