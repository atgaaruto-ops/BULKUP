import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb } from "./client";
import {
  DEFAULT_HABITS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_PROFILE_GOALS,
  type DailyMetrics,
  type HabitKey,
  type MealLog,
  type MealLogInput,
  type UserProfile,
  type WeightLog,
} from "@/lib/types";

function requireDb() {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error(
      "Firebase is not configured yet. Add your NEXT_PUBLIC_FIREBASE_* values to .env.local."
    );
  }
  return db;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createDefaultProfile(email: string, displayName?: string): UserProfile {
  const timestamp = nowIso();
  return {
    displayName: displayName?.trim() || email.split("@")[0] || "Athlete",
    email: email.trim().toLowerCase(),
    heightCm: null,
    weightKg: null,
    targetWeightKg: null,
    dietaryPreference: DEFAULT_PROFILE_GOALS.dietaryPreference,
    currency: DEFAULT_PROFILE_GOALS.currency,
    dailyBudget: null,
    dailyRoutine: null,
    calorieGoal: DEFAULT_PROFILE_GOALS.calorieGoal,
    proteinGoalG: DEFAULT_PROFILE_GOALS.proteinGoalG,
    carbsGoalG: DEFAULT_PROFILE_GOALS.carbsGoalG,
    fatGoalG: DEFAULT_PROFILE_GOALS.fatGoalG,
    hydrationGoalMl: DEFAULT_PROFILE_GOALS.hydrationGoalMl,
    notifications: { ...DEFAULT_NOTIFICATIONS },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = requireDb();
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<UserProfile>;
  return {
    ...createDefaultProfile(data.email || "", data.displayName),
    ...data,
    notifications: {
      ...DEFAULT_NOTIFICATIONS,
      ...(data.notifications || {}),
    },
  };
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName?: string
): Promise<UserProfile> {
  const existing = await getUserProfile(uid);
  if (existing) return existing;
  const db = requireDb();
  const profile = createDefaultProfile(email, displayName);
  await setDoc(doc(db, "users", uid), profile);
  return profile;
}

export async function saveUserProfile(
  uid: string,
  updates: Partial<Omit<UserProfile, "createdAt">>
): Promise<void> {
  const db = requireDb();
  await setDoc(
    doc(db, "users", uid),
    {
      ...updates,
      updatedAt: nowIso(),
    },
    { merge: true }
  );
}

export async function getMealLogsByDate(
  uid: string,
  dateKey: string
): Promise<MealLog[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "mealLogs"),
    where("dateKey", "==", dateKey),
    orderBy("createdAt", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<MealLog, "id">),
  }));
}

export async function getMealLogsInRange(
  uid: string,
  startDateKey: string,
  endDateKey: string
): Promise<MealLog[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "mealLogs"),
    where("dateKey", ">=", startDateKey),
    where("dateKey", "<=", endDateKey),
    orderBy("dateKey", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<MealLog, "id">),
  }));
}

export async function addMealLog(
  uid: string,
  input: MealLogInput
): Promise<MealLog> {
  const db = requireDb();
  const timestamp = nowIso();
  const payload = {
    dateKey: input.dateKey,
    mealType: input.mealType,
    name: input.name.trim(),
    servingSize: input.servingSize.trim(),
    calories: Math.max(0, Number(input.calories) || 0),
    proteinG: Math.max(0, Number(input.proteinG) || 0),
    carbsG: Math.max(0, Number(input.carbsG) || 0),
    fatG: Math.max(0, Number(input.fatG) || 0),
    fiberG: Math.max(0, Number(input.fiberG) || 0),
    notes: (input.notes || "").trim(),
    rawText: (input.rawText || "").trim(),
    source: input.source || "text",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const ref = await addDoc(collection(db, "users", uid, "mealLogs"), payload);
  return { id: ref.id, ...payload };
}

export async function updateMealLog(
  uid: string,
  logId: string,
  updates: Partial<MealLogInput>
): Promise<void> {
  const db = requireDb();
  const sanitized: Record<string, unknown> = { updatedAt: nowIso() };
  if (updates.dateKey !== undefined) sanitized.dateKey = updates.dateKey;
  if (updates.mealType !== undefined) sanitized.mealType = updates.mealType;
  if (updates.name !== undefined) sanitized.name = updates.name.trim();
  if (updates.servingSize !== undefined) sanitized.servingSize = updates.servingSize.trim();
  if (updates.calories !== undefined) sanitized.calories = Math.max(0, Number(updates.calories) || 0);
  if (updates.proteinG !== undefined) sanitized.proteinG = Math.max(0, Number(updates.proteinG) || 0);
  if (updates.carbsG !== undefined) sanitized.carbsG = Math.max(0, Number(updates.carbsG) || 0);
  if (updates.fatG !== undefined) sanitized.fatG = Math.max(0, Number(updates.fatG) || 0);
  if (updates.fiberG !== undefined) sanitized.fiberG = Math.max(0, Number(updates.fiberG) || 0);
  if (updates.notes !== undefined) sanitized.notes = updates.notes.trim();
  if (updates.rawText !== undefined) sanitized.rawText = updates.rawText.trim();
  if (updates.source !== undefined) sanitized.source = updates.source;
  await updateDoc(doc(db, "users", uid, "mealLogs", logId), sanitized);
}

export async function deleteMealLog(uid: string, logId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "mealLogs", logId));
}

export async function getDailyMetrics(
  uid: string,
  dateKey: string,
  fallbackGoalMl: number
): Promise<DailyMetrics> {
  const db = requireDb();
  const snap = await getDoc(doc(db, "users", uid, "dailyMetrics", dateKey));
  if (!snap.exists()) {
    return {
      dateKey,
      hydrationMl: 0,
      hydrationGoalMl: fallbackGoalMl,
      habits: { ...DEFAULT_HABITS },
    };
  }
  const data = snap.data() as Partial<DailyMetrics>;
  return {
    dateKey,
    hydrationMl: Number(data.hydrationMl) || 0,
    hydrationGoalMl: Number(data.hydrationGoalMl) || fallbackGoalMl,
    habits: {
      ...DEFAULT_HABITS,
      ...(data.habits || {}),
    },
    updatedAt: data.updatedAt,
  };
}

export async function getDailyMetricsInRange(
  uid: string,
  startDateKey: string,
  endDateKey: string
): Promise<DailyMetrics[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "dailyMetrics"),
    where("dateKey", ">=", startDateKey),
    where("dateKey", "<=", endDateKey),
    orderBy("dateKey", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Partial<DailyMetrics>;
    return {
      dateKey: d.id,
      hydrationMl: Number(data.hydrationMl) || 0,
      hydrationGoalMl: Number(data.hydrationGoalMl) || 3000,
      habits: {
        ...DEFAULT_HABITS,
        ...(data.habits || {}),
      },
      updatedAt: data.updatedAt,
    };
  });
}

export async function saveHydration(
  uid: string,
  dateKey: string,
  hydrationMl: number,
  hydrationGoalMl: number
): Promise<void> {
  const db = requireDb();
  await setDoc(
    doc(db, "users", uid, "dailyMetrics", dateKey),
    {
      dateKey,
      hydrationMl: Math.max(0, Math.min(20000, Math.round(hydrationMl))),
      hydrationGoalMl: Math.max(500, Math.min(10000, Math.round(hydrationGoalMl))),
      updatedAt: nowIso(),
    },
    { merge: true }
  );
}

export async function saveHabitState(
  uid: string,
  dateKey: string,
  habits: Record<HabitKey, boolean>,
  hydrationGoalMl: number
): Promise<void> {
  const db = requireDb();
  const cleanHabits: Record<HabitKey, boolean> = {
    mealsLogged: Boolean(habits.mealsLogged),
    proteinHit: Boolean(habits.proteinHit),
    waterHit: Boolean(habits.waterHit),
    workoutHit: Boolean(habits.workoutHit),
    sleepHit: Boolean(habits.sleepHit),
  };
  await setDoc(
    doc(db, "users", uid, "dailyMetrics", dateKey),
    {
      dateKey,
      habits: cleanHabits,
      hydrationGoalMl,
      updatedAt: nowIso(),
    },
    { merge: true }
  );
}

export async function getWeightLogs(uid: string): Promise<WeightLog[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "weightLogs"),
    orderBy("dateKey", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<WeightLog, "id">),
  }));
}

export async function addWeightLog(
  uid: string,
  dateKey: string,
  weightKg: number,
  note?: string
): Promise<WeightLog> {
  const db = requireDb();
  const timestamp = nowIso();
  const payload = {
    dateKey,
    weightKg: Math.round(weightKg * 10) / 10,
    note: (note || "").trim(),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const ref = await addDoc(collection(db, "users", uid, "weightLogs"), payload);
  await saveUserProfile(uid, { weightKg: payload.weightKg });
  return { id: ref.id, ...payload };
}

export async function deleteWeightLog(uid: string, entryId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "weightLogs", entryId));
}
