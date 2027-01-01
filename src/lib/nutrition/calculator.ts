import {
  INDIAN_VEG_FOOD_CATALOG,
  type FoodCatalogEntry,
} from "./catalog";
import type {
  ConfirmationItemDraft,
  FoodLogItem,
  LogNutritionStatus,
  ParsedFoodItem,
  ParsedMeal,
} from "./schemas";

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round0(value: number): number {
  return Math.round(value);
}

function normalizeFoodText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularizeToken(token: string): string {
  if (token.length > 3 && token.endsWith("es")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

function normalizeUnit(unit: string | null | undefined): string {
  if (!unit) return "";
  const u = unit.toLowerCase().trim();
  const aliases: Record<string, string> = {
    pcs: "piece",
    pc: "piece",
    pieces: "piece",
    nos: "piece",
    no: "piece",
    bowls: "bowl",
    katoris: "katori",
    cups: "cup",
    glasses: "glass",
    plates: "plate",
    slices: "slice",
    grams: "g",
    gram: "g",
    gms: "g",
    gm: "g",
    mls: "ml",
    millilitre: "ml",
    milliliter: "ml",
    tablespoon: "tbsp",
    tablespoons: "tbsp",
    teaspoon: "tsp",
    teaspoons: "tsp",
    litre: "l",
    liter: "l",
    handfuls: "handful",
    roti: "piece",
    rotis: "piece",
    chapati: "piece",
    chapatis: "piece",
    idlis: "piece",
    dosas: "piece",
    bananas: "piece",
    apples: "piece",
  };
  return aliases[u] || u;
}

/**
 * Deterministic catalog matcher prioritizing exact/alias matches, then token overlap.
 */
export function findCatalogMatch(rawName: string): FoodCatalogEntry | null {
  const query = normalizeFoodText(rawName);
  if (!query) return null;

  // 1. Exact name or alternate name match
  for (const entry of INDIAN_VEG_FOOD_CATALOG) {
    const names = [entry.foodName, ...entry.alternateNames].map(normalizeFoodText);
    if (names.some((n) => n === query)) {
      return entry;
    }
  }

  // 2. Substring match on longer aliases
  let bestSubstring: { entry: FoodCatalogEntry; score: number } | null = null;
  for (const entry of INDIAN_VEG_FOOD_CATALOG) {
    const names = [entry.foodName, ...entry.alternateNames].map(normalizeFoodText);
    for (const n of names) {
      if (n.length >= 3 && (query.includes(n) || n.includes(query))) {
        const score = n.length / Math.max(query.length, n.length);
        if (!bestSubstring || score > bestSubstring.score) {
          bestSubstring = { entry, score };
        }
      }
    }
  }
  if (bestSubstring && bestSubstring.score >= 0.45) {
    return bestSubstring.entry;
  }

  // 3. Singularized token overlap
  const queryTokens = new Set(query.split(" ").map(singularizeToken).filter(Boolean));
  let bestTokenMatch: { entry: FoodCatalogEntry; score: number } | null = null;
  for (const entry of INDIAN_VEG_FOOD_CATALOG) {
    const names = [entry.foodName, ...entry.alternateNames];
    for (const n of names) {
      const candidateTokens = normalizeFoodText(n)
        .split(" ")
        .map(singularizeToken)
        .filter(Boolean);
      if (candidateTokens.length === 0) continue;
      let hits = 0;
      for (const ct of candidateTokens) {
        if (queryTokens.has(ct)) hits++;
      }
      if (hits === 0) continue;
      const score = hits / candidateTokens.length;
      if (score >= 0.6 && (!bestTokenMatch || score > bestTokenMatch.score)) {
        bestTokenMatch = { entry, score };
      }
    }
  }

  return bestTokenMatch?.entry ?? null;
}

/**
 * Resolves total estimated weight in grams for a given quantity + unit against a catalog entry.
 */
export function resolveServingWeightGrams(
  entry: FoodCatalogEntry,
  quantity: number,
  unit: string,
  explicitWeightGrams: number | null
): { grams: number; usedUnitConversion: boolean } {
  if (explicitWeightGrams !== null && explicitWeightGrams > 0) {
    return { grams: round1(explicitWeightGrams), usedUnitConversion: false };
  }

  const normalizedUnit = normalizeUnit(unit);
  const stdUnit = normalizeUnit(entry.servingUnit);

  if (normalizedUnit && normalizedUnit === stdUnit) {
    const ratio = quantity / entry.standardServingSize;
    return { grams: round1(entry.servingWeightGrams * ratio), usedUnitConversion: true };
  }

  if (normalizedUnit && entry.unitWeightGrams?.[normalizedUnit] !== undefined) {
    return {
      grams: round1(entry.unitWeightGrams[normalizedUnit] * quantity),
      usedUnitConversion: true,
    };
  }

  // Fallback to standard serving unit weight (marked lower confidence upstream)
  const ratio = quantity / entry.standardServingSize;
  return { grams: round1(entry.servingWeightGrams * ratio), usedUnitConversion: false };
}

/**
 * Deterministic nutrition calculation for a single parsed food item.
 * Never invents missing quantities — returns zeros and flags needsQuantityInput.
 */
export function calculateItemNutrition(
  parsed: ParsedFoodItem,
  index: number
): ConfirmationItemDraft {
  const match = findCatalogMatch(parsed.name);
  const needsQuantityInput = parsed.quantity === null || parsed.quantity <= 0;
  const safeQuantity = needsQuantityInput ? 1 : parsed.quantity!;
  const resolvedUnit = normalizeUnit(parsed.unit) || match?.servingUnit || "serving";

  const baseDraft: ConfirmationItemDraft = {
    draftId: `item-${index}-${Date.now()}`,
    foodName: match ? match.foodName : parsed.name.trim(),
    quantity: safeQuantity,
    unit: resolvedUnit,
    estimatedWeightGrams: parsed.estimatedWeightGrams ?? null,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fibre: 0,
    nutritionSource: "Unmatched — manual nutrition required",
    sourceReference: undefined,
    verificationStatus: "manual",
    confidence: needsQuantityInput ? "low" : parsed.confidence,
    matchedCatalogId: match?.id ?? null,
    preparationMethod: parsed.preparationMethod ?? null,
    notes: parsed.notes ?? null,
    needsQuantityInput,
    isMatched: Boolean(match),
    standardServingLabel: match
      ? `${match.standardServingSize} ${match.servingUnit} (${match.servingWeightGrams}g)`
      : undefined,
  };

  if (!match) {
    return {
      ...baseDraft,
      confidence: "low",
    };
  }

  if (needsQuantityInput) {
    return {
      ...baseDraft,
      nutritionSource: `${match.source} (quantity needed)`,
      sourceReference: match.sourceReference,
      verificationStatus: match.verificationStatus,
      confidence: "low",
    };
  }

  const { grams } = resolveServingWeightGrams(
    match,
    safeQuantity,
    resolvedUnit,
    parsed.estimatedWeightGrams ?? null
  );
  const scale = grams / match.servingWeightGrams;

  return {
    ...baseDraft,
    estimatedWeightGrams: grams,
    calories: round0(match.calories * scale),
    protein: round1(match.protein * scale),
    carbs: round1(match.carbs * scale),
    fat: round1(match.fat * scale),
    fibre: round1(match.fibre * scale),
    nutritionSource: match.source,
    sourceReference: match.sourceReference,
    verificationStatus: match.verificationStatus,
    confidence: parsed.confidence,
  };
}

/**
 * Pure deterministic sum across confirmed food items.
 */
export function computeLogTotals(items: FoodLogItem[]): {
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFibre: number;
  nutritionStatus: LogNutritionStatus;
} {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let fibre = 0;

  let verifiedCount = 0;
  let estimateCount = 0;
  let manualCount = 0;

  for (const item of items) {
    calories += Number(item.calories) || 0;
    protein += Number(item.protein) || 0;
    carbs += Number(item.carbs) || 0;
    fat += Number(item.fat) || 0;
    fibre += Number(item.fibre) || 0;

    if (item.verificationStatus === "verified") verifiedCount++;
    else if (item.verificationStatus === "estimate") estimateCount++;
    else manualCount++;
  }

  let nutritionStatus: LogNutritionStatus = "manual";
  if (items.length === 0) {
    nutritionStatus = "needs_review";
  } else if (verifiedCount === items.length) {
    nutritionStatus = "verified";
  } else if (estimateCount === items.length) {
    nutritionStatus = "estimate";
  } else if (manualCount === items.length) {
    nutritionStatus = "manual";
  } else {
    nutritionStatus = "mixed";
  }

  return {
    totalCalories: round0(calories),
    totalProtein: round1(protein),
    totalCarbs: round1(carbs),
    totalFat: round1(fat),
    totalFibre: round1(fibre),
    nutritionStatus,
  };
}

export function buildConfirmationDraft(parsed: ParsedMeal) {
  const items = parsed.items.map((item, idx) => calculateItemNutrition(item, idx));
  const extraQuestions: string[] = [];

  for (const item of items) {
    if (item.needsQuantityInput) {
      extraQuestions.push(
        `How much ${item.foodName.toLowerCase()} did you have? Please confirm the quantity and unit.`
      );
    } else if (!item.isMatched) {
      extraQuestions.push(
        `"${item.foodName}" wasn't found in the catalog — please enter its nutrition values.`
      );
    }
  }

  const allQuestions = Array.from(
    new Set([...parsed.clarificationQuestions, ...extraQuestions])
  );
  const requiresClarification = parsed.requiresClarification || extraQuestions.length > 0;
  const computed = computeLogTotals(items);

  return {
    items,
    requiresClarification,
    clarificationQuestions: allQuestions,
    totals: {
      calories: computed.totalCalories,
      protein: computed.totalProtein,
      carbs: computed.totalCarbs,
      fat: computed.totalFat,
      fibre: computed.totalFibre,
    },
    nutritionStatus: requiresClarification ? "needs_review" : computed.nutritionStatus,
  };
}
