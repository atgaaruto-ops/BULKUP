import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb } from "./client";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import {
  FoodLogCreateSchema,
  FoodLogUpdateSchema,
  type FoodLogDocument,
  type FoodLogItem,
} from "@/lib/nutrition/schemas";
import type { MealType } from "@/lib/types";

function requireDb() {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error(
      "Firebase is not configured yet. Add NEXT_PUBLIC_FIREBASE_* values to .env.local."
    );
  }
  return db;
}

function nowIso(): string {
  return new Date().toISOString();
}

export async function getFoodLogsByDate(
  uid: string,
  dateKey: string
): Promise<FoodLogDocument[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "foodLogs"),
    where("dateKey", "==", dateKey),
    orderBy("loggedAt", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<FoodLogDocument, "id">),
    id: d.id,
  }));
}

export async function getFoodLogsInRange(
  uid: string,
  startDateKey: string,
  endDateKey: string
): Promise<FoodLogDocument[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "foodLogs"),
    where("dateKey", ">=", startDateKey),
    where("dateKey", "<=", endDateKey),
    orderBy("dateKey", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<FoodLogDocument, "id">),
    id: d.id,
  }));
}

export async function createFoodLog(
  uid: string,
  input: {
    mealType: MealType;
    description: string;
    dateKey: string;
    loggedAt?: string;
    items: FoodLogItem[];
  }
): Promise<FoodLogDocument> {
  const parsed = FoodLogCreateSchema.parse(input);
  const db = requireDb();
  const timestamp = nowIso();
  const totals = computeLogTotals(parsed.items);

  const payload: Omit<FoodLogDocument, "id"> = {
    mealType: parsed.mealType,
    description: parsed.description,
    loggedAt: parsed.loggedAt || timestamp,
    dateKey: parsed.dateKey,
    items: parsed.items,
    totalCalories: totals.totalCalories,
    totalProtein: totals.totalProtein,
    totalCarbs: totals.totalCarbs,
    totalFat: totals.totalFat,
    totalFibre: totals.totalFibre,
    nutritionStatus: totals.nutritionStatus,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const ref = await addDoc(collection(db, "users", uid, "foodLogs"), payload);
  return { id: ref.id, ...payload };
}

export async function updateFoodLog(
  uid: string,
  logId: string,
  input: {
    mealType?: MealType;
    description?: string;
    dateKey?: string;
    loggedAt?: string;
    items?: FoodLogItem[];
  }
): Promise<void> {
  const parsed = FoodLogUpdateSchema.parse(input);
  const db = requireDb();
  const payload: Record<string, unknown> = {
    updatedAt: nowIso(),
  };

  if (parsed.mealType !== undefined) payload.mealType = parsed.mealType;
  if (parsed.description !== undefined) payload.description = parsed.description;
  if (parsed.dateKey !== undefined) payload.dateKey = parsed.dateKey;
  if (parsed.loggedAt !== undefined) payload.loggedAt = parsed.loggedAt;
  if (parsed.items !== undefined) {
    const totals = computeLogTotals(parsed.items);
    payload.items = parsed.items;
    payload.totalCalories = totals.totalCalories;
    payload.totalProtein = totals.totalProtein;
    payload.totalCarbs = totals.totalCarbs;
    payload.totalFat = totals.totalFat;
    payload.totalFibre = totals.totalFibre;
    payload.nutritionStatus = totals.nutritionStatus;
  }

  await updateDoc(doc(db, "users", uid, "foodLogs", logId), payload);
}

export async function deleteFoodLog(uid: string, logId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "foodLogs", logId));
}

export function sumFoodLogs(logs: FoodLogDocument[]) {
  return logs.reduce(
    (acc, log) => ({
      calories: acc.calories + (Number(log.totalCalories) || 0),
      protein: acc.protein + (Number(log.totalProtein) || 0),
      carbs: acc.carbs + (Number(log.totalCarbs) || 0),
      fat: acc.fat + (Number(log.totalFat) || 0),
      fibre: acc.fibre + (Number(log.totalFibre) || 0),
      itemCount: acc.itemCount + (log.items?.length || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, itemCount: 0 }
  );
}
