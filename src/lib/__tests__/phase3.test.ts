import { describe, expect, it } from "vitest";
import {
  buildCompletionDocId,
  computeDayOverview,
  computePlannedItemsTotals,
  getHabitCompletionPercent,
  getMealCompletionPercent,
  getNextScheduledMeal,
  isHabitScheduledForDate,
  sortTasksByTime,
  summarizePlanTasks,
} from "@/lib/planner/logic";
import {
  HabitInputSchema,
  MealTemplateInputSchema,
  PlannedMealTaskSchema,
  type HabitDocument,
  type PlannedMealTask,
} from "@/lib/planner/schemas";

function makeTask(overrides: Partial<PlannedMealTask>): PlannedMealTask {
  return {
    id: overrides.id || "t-1",
    dateKey: "2027-01-01",
    title: "Breakfast",
    category: "breakfast",
    scheduledTime: "08:30",
    description: "",
    plannedItems: [],
    estimatedCalories: 400,
    estimatedProtein: 18,
    estimatedCarbs: 55,
    estimatedFat: 10,
    estimatedFibre: 5,
    notes: "",
    status: "pending",
    createdAt: "2027-01-01T00:00:00Z",
    updatedAt: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeHabit(overrides: Partial<HabitDocument>): HabitDocument {
  return {
    id: overrides.id || "h-1",
    name: "Drink water",
    description: "",
    icon: "droplets",
    preferredTime: "10:00",
    active: true,
    recurrenceType: "daily",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    createdAt: "2027-01-01T00:00:00Z",
    updatedAt: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("Phase 3 — Daily Planner & Meal Scheduling", () => {
  it("1 & 2. Validates daily plan task schema and sorts timeline by scheduledTime", () => {
    const valid = PlannedMealTaskSchema.parse({
      dateKey: "2027-01-01",
      title: "Paneer lunch",
      category: "lunch",
      scheduledTime: "13:15",
      status: "pending",
    });
    expect(valid.scheduledTime).toBe("13:15");
    expect(valid.status).toBe("pending");

    const invalidTime = PlannedMealTaskSchema.safeParse({
      dateKey: "2027-01-01",
      title: "Late snack",
      category: "evening_snack",
      scheduledTime: "25:99",
    });
    expect(invalidTime.success).toBe(false);

    const sorted = sortTasksByTime([
      makeTask({ id: "3", scheduledTime: "20:30" }),
      makeTask({ id: "1", scheduledTime: "08:00" }),
      makeTask({ id: "2", scheduledTime: "13:00" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["1", "2", "3"]);
  });

  it("3 & 4 & 5. Summarizes completed/pending/skipped/rescheduled without double counting", () => {
    const tasks = [
      makeTask({ id: "1", status: "completed", estimatedCalories: 400, linkedFoodLogId: "log-1" }),
      makeTask({ id: "2", status: "pending", estimatedCalories: 600 }),
      makeTask({ id: "3", status: "skipped", estimatedCalories: 250 }),
      makeTask({
        id: "4",
        status: "rescheduled",
        estimatedCalories: 500,
        rescheduledToDateKey: "2027-01-02",
      }),
    ];

    const summary = summarizePlanTasks("2027-01-01", tasks);
    expect(summary.completedCount).toBe(1);
    expect(summary.pendingCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.rescheduledCount).toBe(1);
    // Rescheduled-out task must NOT count in today's plannedCalories
    expect(summary.plannedCalories).toBe(1250);
    // Active meal completion % = 1 / 3 (completed, pending, skipped)
    expect(getMealCompletionPercent(tasks)).toBe(33);
  });

  it("Never auto-completes past meals when choosing next scheduled meal", () => {
    const tasks = [
      makeTask({ id: "morning", scheduledTime: "08:00", status: "pending" }),
      makeTask({ id: "lunch", scheduledTime: "13:00", status: "pending" }),
    ];
    // At 15:00 IST, morning is still pending — returns earliest pending when all passed
    expect(getNextScheduledMeal(tasks, "15:00")?.id).toBe("morning");
    // At 10:00 IST, next upcoming pending meal is lunch (13:00)
    expect(getNextScheduledMeal(tasks, "10:00")?.id).toBe("lunch");
  });
});

describe("Phase 3 — Habit Tracker & Recurrence", () => {
  it("6 & 7. Evaluates daily, weekday, and custom recurrence schedules accurately", () => {
    // 2027-01-01 is Friday (UTC day = 5)
    // 2027-01-02 is Saturday (UTC day = 6)
    const daily = makeHabit({ id: "d", recurrenceType: "daily" });
    const weekdays = makeHabit({ id: "w", recurrenceType: "weekdays" });
    const mwf = makeHabit({ id: "c", recurrenceType: "custom", weekdays: [1, 3, 5] });
    const paused = makeHabit({ id: "p", active: false });

    expect(isHabitScheduledForDate(daily, "2027-01-01")).toBe(true);
    expect(isHabitScheduledForDate(daily, "2027-01-02")).toBe(true);

    expect(isHabitScheduledForDate(weekdays, "2027-01-01")).toBe(true);
    expect(isHabitScheduledForDate(weekdays, "2027-01-02")).toBe(false);

    expect(isHabitScheduledForDate(mwf, "2027-01-01")).toBe(true);
    expect(isHabitScheduledForDate(mwf, "2027-01-02")).toBe(false);

    expect(isHabitScheduledForDate(paused, "2027-01-01")).toBe(false);

    const parsed = HabitInputSchema.parse({
      name: "Evening walk",
      recurrenceType: "custom",
      weekdays: [1, 3, 5],
    });
    expect(parsed.active).toBe(true);
  });

  it("Computes historical habit completion percent and deterministic doc IDs", () => {
    const habits = [makeHabit({ id: "h1" }), makeHabit({ id: "h2" })];
    const completions = [
      {
        id: buildCompletionDocId("2027-01-01", "h1"),
        habitId: "h1",
        dateKey: "2027-01-01",
        completed: true,
        completedAt: "2027-01-01T08:00:00Z",
        createdAt: "2027-01-01T08:00:00Z",
        updatedAt: "2027-01-01T08:00:00Z",
      },
    ];
    expect(completions[0].id).toBe("2027-01-01_h1");
    expect(getHabitCompletionPercent(habits, completions, "2027-01-01")).toEqual({
      scheduled: 2,
      completed: 1,
      percent: 50,
    });
  });
});

describe("Phase 3 — Meal Templates & Weekly Consistency", () => {
  it("8 & 9. Validates meal templates using Phase 2 FoodLogItem structure", () => {
    const tpl = MealTemplateInputSchema.parse({
      name: "Morning oats & milk",
      category: "breakfast",
      items: [
        {
          foodName: "Oats (Rolled, Dry)",
          quantity: 50,
          unit: "g",
          estimatedWeightGrams: 50,
          calories: 195,
          protein: 6.8,
          carbs: 33.9,
          fat: 3.5,
          fibre: 5.0,
          nutritionSource: "USDA FoodData Central",
          verificationStatus: "verified",
          confidence: "high",
        },
        {
          foodName: "Milk (Toned / 3% Fat)",
          quantity: 250,
          unit: "ml",
          estimatedWeightGrams: 250,
          calories: 150,
          protein: 8.0,
          carbs: 12.0,
          fat: 7.5,
          fibre: 0,
          nutritionSource: "IFCT estimate",
          verificationStatus: "estimate",
          confidence: "high",
        },
      ],
    });

    const totals = computePlannedItemsTotals(tpl.items);
    expect(totals.estimatedCalories).toBe(345);
    expect(totals.estimatedProtein).toBe(14.8);
    expect(totals.estimatedFibre).toBe(5.0);
  });

  it("10. Computes weekly day consistency percentage cleanly", () => {
    const overview = computeDayOverview(
      "2027-01-01",
      [
        makeTask({ id: "m1", status: "completed" }),
        makeTask({ id: "m2", status: "pending" }),
      ],
      [makeHabit({ id: "h1" }), makeHabit({ id: "h2" })],
      [
        {
          id: "2027-01-01_h1",
          habitId: "h1",
          dateKey: "2027-01-01",
          completed: true,
          completedAt: "2027-01-01T08:00:00Z",
          createdAt: "2027-01-01T08:00:00Z",
          updatedAt: "2027-01-01T08:00:00Z",
        },
        {
          id: "2027-01-01_h2",
          habitId: "h2",
          dateKey: "2027-01-01",
          completed: true,
          completedAt: "2027-01-01T09:00:00Z",
          createdAt: "2027-01-01T09:00:00Z",
          updatedAt: "2027-01-01T09:00:00Z",
        },
      ]
    );
    // 1/2 meals + 2/2 habits = 3/4 = 75%
    expect(overview.consistencyPercent).toBe(75);
    expect(overview.plannedMeals).toBe(2);
    expect(overview.completedMeals).toBe(1);
    expect(overview.habitCompleted).toBe(2);
  });
});
