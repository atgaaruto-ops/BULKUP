import { GoogleGenAI, Type } from "@google/genai";
import { ParsedMealSchema } from "@/lib/nutrition/schemas";
import {
  FoodParseError,
  type FoodParseInput,
  type FoodParseOutput,
  type FoodParserService,
} from "./provider";

const DEFAULT_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
const DEFAULT_TIMEOUT_MS = 15_000;

const SYSTEM_INSTRUCTION = `You are a structured food extraction assistant for BULKUP, an Indian vegetarian nutrition tracking app.

Your ONLY job is to extract structured food items from the user's natural language description.

STRICT RULES:
1. DO NOT invent missing quantities or weights. If the user does not specify a quantity (e.g. "had dal and rice"), set quantity to null and set requiresClarification to true with a short, specific clarification question.
2. Only populate estimatedWeightGrams when the user explicitly provides a gram/ml weight (e.g. "250 ml milk" -> 250, "100g paneer" -> 100). Otherwise set estimatedWeightGrams to null.
3. Preserve common Indian food names cleanly (e.g. "Roti", "Dal", "Poha", "Upma", "Idli", "Dosa", "Chole", "Rajma", "Khichdi", "Vegetable Pulao", "Curd", "Paneer", "Chai").
4. Extract preparationMethod when stated (e.g. "with sugar", "boiled", "roasted", "tadka").
5. Infer mealType from context or use the provided hint. Valid values: breakfast, lunch, evening_snack, dinner.
6. Keep unit concise (piece, bowl, katori, cup, glass, plate, slice, tbsp, tsp, g, ml, handful).
7. Do NOT calculate calories or macros. Return JSON matching the exact schema.`;

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    mealType: {
      type: Type.STRING,
      enum: ["breakfast", "lunch", "evening_snack", "dinner"],
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          quantity: { type: Type.NUMBER, nullable: true },
          unit: { type: Type.STRING, nullable: true },
          estimatedWeightGrams: { type: Type.NUMBER, nullable: true },
          preparationMethod: { type: Type.STRING, nullable: true },
          notes: { type: Type.STRING, nullable: true },
          confidence: {
            type: Type.STRING,
            enum: ["high", "medium", "low"],
          },
        },
        required: ["name", "quantity", "unit", "estimatedWeightGrams", "confidence"],
      },
    },
    requiresClarification: { type: Type.BOOLEAN },
    clarificationQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["mealType", "items", "requiresClarification", "clarificationQuestions"],
};

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && !key.startsWith("your_"));
}

export class GeminiFoodParserService implements FoodParserService {
  private readonly model: string;

  constructor(model: string = DEFAULT_MODEL) {
    this.model = model;
  }

  async parseMealText(input: FoodParseInput): Promise<FoodParseOutput> {
    const text = input.text.trim();
    if (!text) {
      throw new FoodParseError("empty_input", "Please describe what you ate.", 400);
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey.startsWith("your_")) {
      throw new FoodParseError(
        "missing_api_key",
        "GEMINI_API_KEY is not configured on the server. Add it to .env.local to enable AI meal parsing.",
        503
      );
    }

    const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const ai = new GoogleGenAI({ apiKey });

    const userPrompt = input.mealTypeHint
      ? `Meal hint: ${input.mealTypeHint}\nUser input: "${text}"`
      : `User input: "${text}"`;

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(
          new FoodParseError(
            "timeout",
            "Gemini took too long to parse this meal. Please try again or enter items manually.",
            504
          )
        );
      }, timeoutMs);
    });

    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: this.model,
          contents: userPrompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
        timeoutPromise,
      ]);

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new FoodParseError(
          "invalid_response",
          "Gemini returned an empty response. Please try again.",
          502
        );
      }

      let json: unknown;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new FoodParseError(
          "invalid_response",
          "Gemini returned malformed JSON. Please try again or log manually.",
          502
        );
      }

      const validated = ParsedMealSchema.safeParse(json);
      if (!validated.success) {
        throw new FoodParseError(
          "invalid_response",
          "Gemini response did not match the expected meal schema.",
          502
        );
      }

      return {
        parsed: validated.data,
        model: this.model,
      };
    } catch (err) {
      if (err instanceof FoodParseError) {
        throw err;
      }
      throw new FoodParseError(
        "upstream_error",
        err instanceof Error
          ? `AI parsing failed: ${err.message}`
          : "AI parsing failed due to an unexpected error.",
        502
      );
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  }
}

export function getFoodParserService(): FoodParserService {
  return new GeminiFoodParserService(process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL);
}
