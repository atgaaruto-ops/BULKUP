import type { ParsedMeal } from "@/lib/nutrition/schemas";
import type { MealType } from "@/lib/types";

export type FoodParseErrorCode =
  | "missing_api_key"
  | "timeout"
  | "invalid_response"
  | "upstream_error"
  | "empty_input";

export class FoodParseError extends Error {
  readonly code: FoodParseErrorCode;
  readonly statusCode: number;

  constructor(code: FoodParseErrorCode, message: string, statusCode = 500) {
    super(message);
    this.name = "FoodParseError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface FoodParseInput {
  text: string;
  mealTypeHint?: MealType;
  timeoutMs?: number;
}

export interface FoodParseOutput {
  parsed: ParsedMeal;
  model: string;
}

/**
 * Abstraction for swapping AI providers or models without modifying API routes or UI.
 */
export interface FoodParserService {
  parseMealText(input: FoodParseInput): Promise<FoodParseOutput>;
}
