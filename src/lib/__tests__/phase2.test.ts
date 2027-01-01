import { describe, expect, it } from "vitest";
import {
  buildConfirmationDraft,
  calculateItemNutrition,
  computeLogTotals,
  findCatalogMatch,
} from "@/lib/nutrition/calculator";
import {
  FoodLogCreateSchema,
  FoodLogUpdateSchema,
  ParsedMealSchema,
} from "@/lib/nutrition/schemas";
import {
  getKolkataDateKey,
  getKolkataHour,
  isValidDateKey,
  offsetKolkataDateKey,
} from "@/lib/date";
import { sumFoodLogs } from "@/lib/firebase/food-logs";
import { FoodParseError } from "@/lib/ai/provider";
import { GeminiFoodParserService } from "@/lib/ai/gemini";

describe("Phase 2 — Nutrition Catalog & Calculation Engine", () => {
  it("1. Single food entry calculates deterministically (banana)", () => {
    const draft = calculateItemNutrition(
      {
        name: "Banana",
        quantity: 1,
        unit: "piece",
        estimatedWeightGrams: null,
        confidence: "high",
      },
      0
    );
    expect(draft.isMatched).toBe(true);
    expect(draft.verificationStatus).toBe("verified");
    expect(draft.calories).toBe(105);
    expect(draft.protein).toBe(1.3);
    expect(draft.needsQuantityInput).toBe(false);
  });

  it("2. Multiple food entry aggregates accurately (2 rotis, 1 bowl dal, 1 glass milk)", () => {
    const result = buildConfirmationDraft({
      mealType: "lunch",
      items: [
        { name: "Roti", quantity: 2, unit: "piece", estimatedWeightGrams: null, confidence: "high" },
        { name: "Dal", quantity: 1, unit: "bowl", estimatedWeightGrams: null, confidence: "medium" },
        { name: "Milk", quantity: 1, unit: "glass", estimatedWeightGrams: 250, confidence: "high" },
      ],
      requiresClarification: false,
      clarificationQuestions: [],
    });

    expect(result.items).toHaveLength(3);
    expect(result.totals.calories).toBe(2 * 104 + 165 + 150);
    expect(result.totals.protein).toBeCloseTo(2 * 3.1 + 8.8 + 8.0, 1);
    expect(result.requiresClarification).toBe(false);
    expect(result.nutritionStatus).toBe("estimate");
  });

  it("3. Matches common Indian vegetarian food names & aliases", () => {
    expect(findCatalogMatch("chapati")?.id).toBe("roti-wheat");
    expect(findCatalogMatch("phulka")?.id).toBe("roti-wheat");
    expect(findCatalogMatch("kela")?.id).toBe("banana");
    expect(findCatalogMatch("dahi")?.id).toBe("curd-dahi");
    expect(findCatalogMatch("chana masala")?.id).toBe("chole");
    expect(findCatalogMatch("vegetable pulao")?.id).toBe("veg-pulao");
    expect(findCatalogMatch("masala chai")?.id).toBe("chai-milk-sugar");
    expect(findCatalogMatch("badam")?.id).toBe("almonds");
  });

  it("4. Does NOT invent missing quantities and triggers clarification", () => {
    const result = buildConfirmationDraft({
      mealType: "dinner",
      items: [
        { name: "Dal", quantity: null, unit: "bowl", estimatedWeightGrams: null, confidence: "low" },
      ],
      requiresClarification: false,
      clarificationQuestions: [],
    });

    expect(result.items[0].needsQuantityInput).toBe(true);
    expect(result.items[0].calories).toBe(0);
    expect(result.requiresClarification).toBe(true);
    expect(result.nutritionStatus).toBe("needs_review");
    expect(result.clarificationQuestions.length).toBeGreaterThan(0);
  });

  it("Handles unmatched foods transparently without fabricating macros", () => {
    const draft = calculateItemNutrition(
      {
        name: "Homemade Mystery Mithai",
        quantity: 1,
        unit: "piece",
        estimatedWeightGrams: null,
        confidence: "low",
      },
      0
    );
    expect(draft.isMatched).toBe(false);
    expect(draft.verificationStatus).toBe("manual");
    expect(draft.calories).toBe(0);
    expect(draft.confidence).toBe("low");
  });

  it("Supports unit conversion (2 tbsp peanut butter, 250 ml milk)", () => {
    const pb = calculateItemNutrition(
      { name: "Peanut butter", quantity: 2, unit: "tbsp", estimatedWeightGrams: null, confidence: "high" },
      0
    );
    expect(pb.calories).toBe(188);
    expect(pb.protein).toBe(8);

    const milk = calculateItemNutrition(
      { name: "Milk", quantity: 250, unit: "ml", estimatedWeightGrams: null, confidence: "high" },
      1
    );
    expect(milk.calories).toBe(150);
  });
});

describe("Phase 2 — Zod Schema Validation & Gemini Error Handling", () => {
  it("5. Rejects invalid Gemini structured output", () => {
    const invalid = ParsedMealSchema.safeParse({
      mealType: "brunch", // invalid enum
      items: [], // min 1 required
      requiresClarification: "yes", // wrong type
    });
    expect(invalid.success).toBe(false);
  });

  it("6. Handles missing GEMINI_API_KEY gracefully without crashing", async () => {
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const service = new GeminiFoodParserService();
    await expect(service.parseMealText({ text: "2 rotis" })).rejects.toMatchObject({
      code: "missing_api_key",
      statusCode: 503,
    });
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
  });

  it("Rejects empty input with FoodParseError", async () => {
    const service = new GeminiFoodParserService();
    await expect(service.parseMealText({ text: "   " })).rejects.toBeInstanceOf(
      FoodParseError
    );
  });
});

describe("Phase 2 — Food Log CRUD Validation & Aggregation", () => {
  it("7 & 8 & 9. Validates create/update payloads and recalculates totals deterministically", () => {
    const createPayload = FoodLogCreateSchema.parse({
      mealType: "breakfast",
      description: "2 slices bread with 2 tbsp peanut butter",
      dateKey: "2027-01-01",
      items: [
        {
          foodName: "Bread (Whole Wheat Slice)",
          quantity: 2,
          unit: "slice",
          estimatedWeightGrams: 60,
          calories: 152,
          protein: 7.2,
          carbs: 27.6,
          fat: 2.0,
          fibre: 4.0,
          nutritionSource: "USDA FoodData Central",
          verificationStatus: "verified",
          confidence: "high",
        },
        {
          foodName: "Peanut Butter",
          quantity: 2,
          unit: "tbsp",
          estimatedWeightGrams: 32,
          calories: 188,
          protein: 8.0,
          carbs: 6.4,
          fat: 16.2,
          fibre: 2.0,
          nutritionSource: "USDA FoodData Central",
          verificationStatus: "verified",
          confidence: "high",
        },
      ],
    });

    const totals = computeLogTotals(createPayload.items);
    expect(totals.totalCalories).toBe(340);
    expect(totals.totalProtein).toBe(15.2);
    expect(totals.totalFibre).toBe(6.0);
    expect(totals.nutritionStatus).toBe("verified");

    // Simulate manual edit changing calories
    const edited = FoodLogUpdateSchema.parse({
      items: createPayload.items.map((item, idx) =>
        idx === 0 ? { ...item, calories: 200, verificationStatus: "manual" } : item
      ),
    });
    const newTotals = computeLogTotals(edited.items!);
    expect(newTotals.totalCalories).toBe(388);
    expect(newTotals.nutritionStatus).toBe("mixed");
  });

  it("10. Daily nutrition aggregation avoids double counting", () => {
    const sum = sumFoodLogs([
      {
        id: "log-1",
        mealType: "breakfast",
        description: "Poha",
        loggedAt: "2027-01-01T08:00:00Z",
        dateKey: "2027-01-01",
        items: [{ foodName: "Poha", quantity: 1, unit: "plate", estimatedWeightGrams: 180, calories: 250, protein: 5.5, carbs: 40, fat: 7.5, fibre: 2.8, nutritionSource: "Estimate", verificationStatus: "estimate", confidence: "medium" }],
        totalCalories: 250,
        totalProtein: 5.5,
        totalCarbs: 40,
        totalFat: 7.5,
        totalFibre: 2.8,
        nutritionStatus: "estimate",
        createdAt: "2027-01-01T08:00:00Z",
        updatedAt: "2027-01-01T08:00:00Z",
      },
      {
        id: "log-2",
        mealType: "lunch",
        description: "Dal + rice",
        loggedAt: "2027-01-01T13:00:00Z",
        dateKey: "2027-01-01",
        items: [
          { foodName: "Dal", quantity: 1, unit: "bowl", estimatedWeightGrams: 180, calories: 165, protein: 8.8, carbs: 22.5, fat: 4.2, fibre: 5.2, nutritionSource: "Estimate", verificationStatus: "estimate", confidence: "medium" },
          { foodName: "Rice", quantity: 1, unit: "bowl", estimatedWeightGrams: 150, calories: 195, protein: 4.0, carbs: 42.3, fat: 0.4, fibre: 0.6, nutritionSource: "USDA", verificationStatus: "verified", confidence: "high" },
        ],
        totalCalories: 360,
        totalProtein: 12.8,
        totalCarbs: 64.8,
        totalFat: 4.6,
        totalFibre: 5.8,
        nutritionStatus: "mixed",
        createdAt: "2027-01-01T13:00:00Z",
        updatedAt: "2027-01-01T13:00:00Z",
      },
    ]);

    expect(sum.calories).toBe(610);
    expect(sum.protein).toBeCloseTo(18.3, 1);
    expect(sum.fibre).toBeCloseTo(8.6, 1);
    expect(sum.itemCount).toBe(3);
  });
});

describe("Phase 2 — Asia/Kolkata Date Boundaries", () => {
  it("11. Correctly rolls over date at 00:00 IST (18:30 UTC)", () => {
    // 2026-12-31 18:29:00 UTC === 2026-12-31 23:59:00 IST
    const beforeMidnight = new Date("2026-12-31T18:29:00.000Z");
    expect(getKolkataDateKey(beforeMidnight)).toBe("2026-12-31");
    expect(getKolkataHour(beforeMidnight)).toBe(23);

    // 2026-12-31 18:31:00 UTC === 2027-01-01 00:01:00 IST
    const afterMidnight = new Date("2026-12-31T18:31:00.000Z");
    expect(getKolkataDateKey(afterMidnight)).toBe("2027-01-01");
    expect(getKolkataHour(afterMidnight)).toBe(0);

    expect(offsetKolkataDateKey("2027-01-01", -1)).toBe("2026-12-31");
    expect(isValidDateKey("2027-02-29")).toBe(false);
    expect(isValidDateKey("2027-01-01")).toBe(true);
  });
});
