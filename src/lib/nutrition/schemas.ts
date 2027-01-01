import { z } from "zod";

export const MealTypeSchema = z.enum([
  "breakfast",
  "lunch",
  "evening_snack",
  "dinner",
]);

export const ConfidenceSchema = z.enum(["high", "medium", "low"]);

export const VerificationStatusSchema = z.enum([
  "verified",
  "estimate",
  "manual",
]);

export const LogNutritionStatusSchema = z.enum([
  "verified",
  "estimate",
  "mixed",
  "manual",
  "needs_review",
]);

export const DateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

/**
 * Schema for Gemini structured output (food extraction only — NOT macro authority).
 * Never invent missing quantities: quantity and estimatedWeightGrams are nullable.
 */
export const ParsedFoodItemSchema = z.object({
  name: z.string().min(1).max(120),
  quantity: z.number().positive().max(1000).nullable(),
  unit: z.string().min(1).max(40).nullable(),
  estimatedWeightGrams: z.number().positive().max(5000).nullable(),
  preparationMethod: z.string().max(80).nullable().optional(),
  notes: z.string().max(200).nullable().optional(),
  confidence: ConfidenceSchema,
});

export const ParsedMealSchema = z.object({
  mealType: MealTypeSchema,
  items: z.array(ParsedFoodItemSchema).min(1).max(25),
  requiresClarification: z.boolean(),
  clarificationQuestions: z.array(z.string().min(1).max(240)).max(8),
});

export type ParsedFoodItem = z.infer<typeof ParsedFoodItemSchema>;
export type ParsedMeal = z.infer<typeof ParsedMealSchema>;

/**
 * Schema for a confirmed / editable food item inside a saved FoodLog.
 */
export const FoodLogItemSchema = z.object({
  foodName: z.string().trim().min(1, "Food name is required").max(140),
  quantity: z.number().finite().positive("Quantity must be greater than 0").max(1000),
  unit: z.string().trim().min(1).max(40),
  estimatedWeightGrams: z.number().finite().nonnegative().max(5000).nullable(),
  calories: z.number().finite().min(0).max(10000),
  protein: z.number().finite().min(0).max(1000),
  carbs: z.number().finite().min(0).max(1500),
  fat: z.number().finite().min(0).max(1000),
  fibre: z.number().finite().min(0).max(300),
  nutritionSource: z.string().trim().min(1).max(160),
  sourceReference: z.string().trim().max(200).optional(),
  verificationStatus: VerificationStatusSchema.default("manual"),
  confidence: ConfidenceSchema.default("medium"),
  matchedCatalogId: z.string().max(80).nullable().optional(),
  preparationMethod: z.string().max(80).nullable().optional(),
  notes: z.string().max(240).nullable().optional(),
});

export type FoodLogItem = z.infer<typeof FoodLogItemSchema>;

export const FoodLogCreateSchema = z.object({
  mealType: MealTypeSchema,
  description: z.string().trim().max(1000).default(""),
  dateKey: DateKeySchema,
  loggedAt: z.string().optional(),
  items: z.array(FoodLogItemSchema).min(1, "Add at least one food item").max(50),
});

export const FoodLogUpdateSchema = z.object({
  mealType: MealTypeSchema.optional(),
  description: z.string().trim().max(1000).optional(),
  dateKey: DateKeySchema.optional(),
  loggedAt: z.string().optional(),
  items: z.array(FoodLogItemSchema).min(1).max(50).optional(),
});

export type LogNutritionStatus = z.infer<typeof LogNutritionStatusSchema>;

export interface FoodLogDocument {
  id: string;
  mealType: z.infer<typeof MealTypeSchema>;
  description: string;
  loggedAt: string;
  dateKey: string;
  items: FoodLogItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFibre: number;
  nutritionStatus: LogNutritionStatus;
  createdAt: string;
  updatedAt: string;
}

export const ParseFoodRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(2, "Please describe what you ate.")
    .max(600, "Description is too long (max 600 characters)."),
  mealTypeHint: MealTypeSchema.optional(),
  dateKey: DateKeySchema.optional(),
});

export interface ConfirmationItemDraft extends FoodLogItem {
  draftId: string;
  needsQuantityInput: boolean;
  isMatched: boolean;
  standardServingLabel?: string;
}

export interface ParseFoodResponse {
  mealType: z.infer<typeof MealTypeSchema>;
  description: string;
  items: ConfirmationItemDraft[];
  requiresClarification: boolean;
  clarificationQuestions: string[];
  totals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fibre: number;
  };
  nutritionStatus: LogNutritionStatus;
  model: string;
}
