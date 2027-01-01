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
import { computeLogTotals } from "@/lib/nutrition/calculator";
import type { FoodLogItem } from "@/lib/nutrition/schemas";
import {
  buildCompletionDocId,
  sortTasksByTime,
  summarizePlanTasks,
} from "@/lib/planner/logic";
import {
  HabitInputSchema,
  MealTemplateInputSchema,
  PlannedMealTaskSchema,
  SUGGESTED_DEFAULT_HABITS,
  type DailyPlanSummary,
  type HabitCompletionDocument,
  type HabitDocument,
  type HabitRecurrence,
  type MealTemplateDocument,
  type PlannedMealStatus,
  type PlannedMealTask,
} from "@/lib/planner/schemas";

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

// ===============================================================
// Daily Plans & Planned Meal Tasks
// ===============================================================

export async function getDailyPlan(
  uid: string,
  dateKey: string
): Promise<{ plan: DailyPlanSummary; tasks: PlannedMealTask[] }> {
  const db = requireDb();
  const planRef = doc(db, "users", uid, "dailyPlans", dateKey);
  const [planSnap, tasksSnap] = await Promise.all([
    getDoc(planRef),
    getDocs(
      query(
        collection(db, "users", uid, "dailyPlans", dateKey, "tasks"),
        orderBy("scheduledTime", "asc")
      )
    ),
  ]);

  const tasks: PlannedMealTask[] = sortTasksByTime(
    tasksSnap.docs.map((d) => ({
      ...(d.data() as Omit<PlannedMealTask, "id">),
      id: d.id,
    }))
  );

  const customCategories = planSnap.exists()
    ? ((planSnap.data().customCategories as string[] | undefined) ?? [])
    : [];

  const computed = summarizePlanTasks(dateKey, tasks, customCategories);
  return {
    plan: planSnap.exists()
      ? {
          ...(planSnap.data() as Partial<DailyPlanSummary>),
          ...computed,
        }
      : computed,
    tasks,
  };
}

async function syncPlanSummary(
  uid: string,
  dateKey: string,
  customCategoriesOverride?: string[]
): Promise<DailyPlanSummary> {
  const db = requireDb();
  const planRef = doc(db, "users", uid, "dailyPlans", dateKey);
  const [existingPlan, tasksSnap] = await Promise.all([
    getDoc(planRef),
    getDocs(collection(db, "users", uid, "dailyPlans", dateKey, "tasks")),
  ]);

  const tasks: PlannedMealTask[] = tasksSnap.docs.map((d) => ({
    ...(d.data() as Omit<PlannedMealTask, "id">),
    id: d.id,
  }));

  const customCategories =
    customCategoriesOverride ??
    (existingPlan.exists()
      ? ((existingPlan.data().customCategories as string[] | undefined) ?? [])
      : []);

  const summary = summarizePlanTasks(dateKey, tasks, customCategories);
  const timestamp = nowIso();
  await setDoc(
    planRef,
    {
      ...summary,
      ...(existingPlan.exists() ? {} : { createdAt: timestamp }),
      updatedAt: timestamp,
    },
    { merge: true }
  );
  return summary;
}

export async function addCustomMealCategory(
  uid: string,
  dateKey: string,
  categoryLabel: string
): Promise<string[]> {
  const cleaned = categoryLabel.trim().slice(0, 40);
  if (!cleaned) return [];
  const { plan } = await getDailyPlan(uid, dateKey);
  const slug = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (!slug) return plan.customCategories;
  if (plan.customCategories.includes(slug)) return plan.customCategories;
  const next = [...plan.customCategories, slug].slice(0, 20);
  await syncPlanSummary(uid, dateKey, next);
  return next;
}

export async function addPlannedMealTask(
  uid: string,
  input: {
    dateKey: string;
    title: string;
    category: string;
    scheduledTime: string;
    description?: string;
    plannedItems?: FoodLogItem[];
    estimatedCalories?: number;
    estimatedProtein?: number;
    estimatedCarbs?: number;
    estimatedFat?: number;
    estimatedFibre?: number;
    notes?: string;
    status?: PlannedMealStatus;
    linkedFoodLogId?: string | null;
  }
): Promise<PlannedMealTask> {
  const validated = PlannedMealTaskSchema.parse(input);
  const db = requireDb();
  const timestamp = nowIso();
  const hasItems = validated.plannedItems.length > 0;
  const itemTotals = hasItems ? computeLogTotals(validated.plannedItems) : null;

  const taskCol = collection(db, "users", uid, "dailyPlans", validated.dateKey, "tasks");
  const newRef = doc(taskCol);
  const payload: PlannedMealTask = {
    id: newRef.id,
    dateKey: validated.dateKey,
    title: validated.title,
    category: validated.category,
    scheduledTime: validated.scheduledTime,
    description: validated.description || "",
    plannedItems: validated.plannedItems,
    estimatedCalories: itemTotals ? itemTotals.totalCalories : validated.estimatedCalories,
    estimatedProtein: itemTotals ? itemTotals.totalProtein : validated.estimatedProtein,
    estimatedCarbs: itemTotals ? itemTotals.totalCarbs : validated.estimatedCarbs,
    estimatedFat: itemTotals ? itemTotals.totalFat : validated.estimatedFat,
    estimatedFibre: itemTotals ? itemTotals.totalFibre : validated.estimatedFibre,
    notes: validated.notes || "",
    status: validated.status || "pending",
    rescheduledToDateKey: null,
    linkedFoodLogId: validated.linkedFoodLogId ?? null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await setDoc(newRef, payload);
  await syncPlanSummary(uid, validated.dateKey);
  return payload;
}

export async function updatePlannedMealTask(
  uid: string,
  dateKey: string,
  taskId: string,
  updates: Partial<{
    title: string;
    category: string;
    scheduledTime: string;
    description: string;
    plannedItems: FoodLogItem[];
    estimatedCalories: number;
    estimatedProtein: number;
    estimatedCarbs: number;
    estimatedFat: number;
    estimatedFibre: number;
    notes: string;
    status: PlannedMealStatus;
    rescheduledToDateKey: string | null;
    linkedFoodLogId: string | null;
  }>
): Promise<void> {
  const db = requireDb();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: nowIso(),
  };

  if (updates.plannedItems && updates.plannedItems.length > 0) {
    const totals = computeLogTotals(updates.plannedItems);
    payload.estimatedCalories = totals.totalCalories;
    payload.estimatedProtein = totals.totalProtein;
    payload.estimatedCarbs = totals.totalCarbs;
    payload.estimatedFat = totals.totalFat;
    payload.estimatedFibre = totals.totalFibre;
  }

  await updateDoc(doc(db, "users", uid, "dailyPlans", dateKey, "tasks", taskId), payload);
  await syncPlanSummary(uid, dateKey);
}

export async function deletePlannedMealTask(
  uid: string,
  dateKey: string,
  taskId: string
): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "dailyPlans", dateKey, "tasks", taskId));
  await syncPlanSummary(uid, dateKey);
}

/**
 * Reschedules a meal explicitly to a target date/time:
 * - Marks original task as `rescheduled` with `rescheduledToDateKey`
 * - Creates a fresh `pending` task on the target date (never duplicates nutrition!).
 */
export async function reschedulePlannedMealTask(
  uid: string,
  task: PlannedMealTask,
  targetDateKey: string,
  targetTime: string
): Promise<PlannedMealTask> {
  const created = await addPlannedMealTask(uid, {
    dateKey: targetDateKey,
    title: task.title,
    category: task.category,
    scheduledTime: targetTime,
    description: task.description,
    plannedItems: task.plannedItems,
    estimatedCalories: task.estimatedCalories,
    estimatedProtein: task.estimatedProtein,
    estimatedCarbs: task.estimatedCarbs,
    estimatedFat: task.estimatedFat,
    estimatedFibre: task.estimatedFibre,
    notes: task.notes,
    status: "pending",
    linkedFoodLogId: null,
  });

  if (targetDateKey !== task.dateKey) {
    await updatePlannedMealTask(uid, task.dateKey, task.id, {
      status: "rescheduled",
      rescheduledToDateKey: targetDateKey,
    });
  } else {
    // Same-day time change updates in place without duplicating
    await deletePlannedMealTask(uid, targetDateKey, created.id);
    await updatePlannedMealTask(uid, task.dateKey, task.id, {
      scheduledTime: targetTime,
      status: "pending",
    });
    return { ...task, scheduledTime: targetTime, status: "pending" };
  }

  return created;
}

export async function getTasksForDateKeys(
  uid: string,
  dateKeys: string[]
): Promise<Record<string, PlannedMealTask[]>> {
  const results = await Promise.all(
    dateKeys.map(async (dk) => {
      const { tasks } = await getDailyPlan(uid, dk);
      return [dk, tasks] as const;
    })
  );
  return Object.fromEntries(results);
}

// ===============================================================
// Habits & Historical Completions
// ===============================================================

export async function getHabits(uid: string): Promise<HabitDocument[]> {
  const db = requireDb();
  const snap = await getDocs(collection(db, "users", uid, "habits"));
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<HabitDocument, "id">),
    id: d.id,
  }));
}

export async function seedDefaultHabitsIfEmpty(uid: string): Promise<HabitDocument[]> {
  const existing = await getHabits(uid);
  if (existing.length > 0) return existing;

  const db = requireDb();
  const timestamp = nowIso();
  const created: HabitDocument[] = [];
  for (const h of SUGGESTED_DEFAULT_HABITS) {
    const docData: HabitDocument = {
      ...h,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await setDoc(doc(db, "users", uid, "habits", h.id), docData);
    created.push(docData);
  }
  return created;
}

export async function createHabit(
  uid: string,
  input: {
    name: string;
    description?: string;
    icon?: string;
    preferredTime?: string | null;
    active?: boolean;
    recurrenceType: HabitRecurrence;
    weekdays?: number[];
  }
): Promise<HabitDocument> {
  const validated = HabitInputSchema.parse(input);
  const db = requireDb();
  const timestamp = nowIso();
  const newRef = doc(collection(db, "users", uid, "habits"));
  const docData: HabitDocument = {
    id: newRef.id,
    name: validated.name,
    description: validated.description || "",
    icon: validated.icon || "check",
    preferredTime: validated.preferredTime || null,
    active: validated.active ?? true,
    recurrenceType: validated.recurrenceType,
    weekdays:
      validated.recurrenceType === "daily"
        ? [0, 1, 2, 3, 4, 5, 6]
        : validated.recurrenceType === "weekdays"
          ? [1, 2, 3, 4, 5]
          : validated.weekdays,
    isDefault: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await setDoc(newRef, docData);
  return docData;
}

export async function updateHabit(
  uid: string,
  habitId: string,
  updates: Partial<Omit<HabitDocument, "id" | "createdAt">>
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, "users", uid, "habits", habitId), {
    ...updates,
    updatedAt: nowIso(),
  });
}

export async function deleteHabit(uid: string, habitId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "habits", habitId));
}

export async function getHabitCompletionsInRange(
  uid: string,
  startDateKey: string,
  endDateKey: string
): Promise<HabitCompletionDocument[]> {
  const db = requireDb();
  const q = query(
    collection(db, "users", uid, "habitCompletions"),
    where("dateKey", ">=", startDateKey),
    where("dateKey", "<=", endDateKey)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<HabitCompletionDocument, "id">),
    id: d.id,
  }));
}

export async function setHabitCompletion(
  uid: string,
  habitId: string,
  dateKey: string,
  completed: boolean
): Promise<HabitCompletionDocument> {
  const db = requireDb();
  const id = buildCompletionDocId(dateKey, habitId);
  const ref = doc(db, "users", uid, "habitCompletions", id);
  const existing = await getDoc(ref);
  const timestamp = nowIso();
  const payload: HabitCompletionDocument = {
    id,
    habitId,
    dateKey,
    completed,
    completedAt: completed ? timestamp : null,
    createdAt: existing.exists()
      ? ((existing.data().createdAt as string) || timestamp)
      : timestamp,
    updatedAt: timestamp,
  };
  await setDoc(ref, payload);
  return payload;
}

// ===============================================================
// Reusable Meal Templates
// ===============================================================

export async function getMealTemplates(uid: string): Promise<MealTemplateDocument[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, "users", uid, "mealTemplates"), orderBy("name", "asc"))
  );
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<MealTemplateDocument, "id">),
    id: d.id,
  }));
}

export async function createMealTemplate(
  uid: string,
  input: {
    name: string;
    category: string;
    description?: string;
    items: FoodLogItem[];
  }
): Promise<MealTemplateDocument> {
  const validated = MealTemplateInputSchema.parse(input);
  const db = requireDb();
  const timestamp = nowIso();
  const totals = computeLogTotals(validated.items);
  const ref = await addDoc(collection(db, "users", uid, "mealTemplates"), {
    name: validated.name,
    category: validated.category,
    description: validated.description || "",
    items: validated.items,
    totalCalories: totals.totalCalories,
    totalProtein: totals.totalProtein,
    totalCarbs: totals.totalCarbs,
    totalFat: totals.totalFat,
    totalFibre: totals.totalFibre,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  await updateDoc(ref, { id: ref.id });
  return {
    id: ref.id,
    name: validated.name,
    category: validated.category,
    description: validated.description || "",
    items: validated.items,
    totalCalories: totals.totalCalories,
    totalProtein: totals.totalProtein,
    totalCarbs: totals.totalCarbs,
    totalFat: totals.totalFat,
    totalFibre: totals.totalFibre,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function updateMealTemplate(
  uid: string,
  templateId: string,
  input: {
    name: string;
    category: string;
    description?: string;
    items: FoodLogItem[];
  }
): Promise<void> {
  const validated = MealTemplateInputSchema.parse(input);
  const db = requireDb();
  const totals = computeLogTotals(validated.items);
  await updateDoc(doc(db, "users", uid, "mealTemplates", templateId), {
    name: validated.name,
    category: validated.category,
    description: validated.description || "",
    items: validated.items,
    totalCalories: totals.totalCalories,
    totalProtein: totals.totalProtein,
    totalCarbs: totals.totalCarbs,
    totalFat: totals.totalFat,
    totalFibre: totals.totalFibre,
    updatedAt: nowIso(),
  });
}

export async function deleteMealTemplate(uid: string, templateId: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "mealTemplates", templateId));
}
