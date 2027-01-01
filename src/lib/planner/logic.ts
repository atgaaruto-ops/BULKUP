import { parseDateKeyToUtcNoon, APP_TIMEZONE } from "@/lib/date";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import type { FoodLogItem } from "@/lib/nutrition/schemas";
import type {
  DailyPlanSummary,
  DayOverviewStats,
  HabitCompletionDocument,
  HabitDocument,
  PlannedMealTask,
} from "./schemas";

const kolkataTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function getKolkataTimeHHMM(date: Date = new Date()): string {
  const formatted = kolkataTimeFormatter.format(date);
  return formatted.startsWith("24:") ? `00:${formatted.slice(3)}` : formatted;
}

export function getWeekdayForDateKey(dateKey: string): number {
  return parseDateKeyToUtcNoon(dateKey).getUTCDay(); // 0=Sun..6=Sat
}

export function sortTasksByTime(tasks: PlannedMealTask[]): PlannedMealTask[] {
  return [...tasks].sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}

export function summarizePlanTasks(
  dateKey: string,
  tasks: PlannedMealTask[],
  customCategories: string[] = []
): DailyPlanSummary {
  let completedCount = 0;
  let pendingCount = 0;
  let skippedCount = 0;
  let rescheduledCount = 0;
  let plannedCalories = 0;
  let plannedProtein = 0;
  let plannedCarbs = 0;
  let plannedFat = 0;

  for (const task of tasks) {
    if (task.status === "completed") completedCount++;
    else if (task.status === "skipped") skippedCount++;
    else if (task.status === "rescheduled") rescheduledCount++;
    else pendingCount++;

    // Only count active planned meals (skip rescheduled-out to avoid double counting!)
    if (task.status !== "rescheduled") {
      plannedCalories += Number(task.estimatedCalories) || 0;
      plannedProtein += Number(task.estimatedProtein) || 0;
      plannedCarbs += Number(task.estimatedCarbs) || 0;
      plannedFat += Number(task.estimatedFat) || 0;
    }
  }

  return {
    dateKey,
    customCategories,
    plannedCalories: Math.round(plannedCalories),
    plannedProtein: Math.round(plannedProtein * 10) / 10,
    plannedCarbs: Math.round(plannedCarbs * 10) / 10,
    plannedFat: Math.round(plannedFat * 10) / 10,
    completedCount,
    pendingCount,
    skippedCount,
    rescheduledCount,
    totalCount: tasks.length,
  };
}

/**
 * Finds the next pending planned meal strictly by scheduled time.
 * Never auto-completes a meal just because its scheduled time has passed!
 */
export function getNextScheduledMeal(
  tasks: PlannedMealTask[],
  currentTimeHHMM: string
): PlannedMealTask | null {
  const pending = sortTasksByTime(tasks).filter((t) => t.status === "pending");
  if (pending.length === 0) return null;
  const upcoming = pending.find((t) => t.scheduledTime >= currentTimeHHMM);
  return upcoming ?? pending[0];
}

export function isHabitScheduledForDate(
  habit: HabitDocument,
  dateKey: string
): boolean {
  if (!habit.active) return false;
  if (habit.recurrenceType === "daily") return true;
  const day = getWeekdayForDateKey(dateKey);
  if (habit.recurrenceType === "weekdays") {
    return day >= 1 && day <= 5;
  }
  return Array.isArray(habit.weekdays) && habit.weekdays.includes(day);
}

export function getHabitCompletionPercent(
  habits: HabitDocument[],
  completions: HabitCompletionDocument[],
  dateKey: string
): { scheduled: number; completed: number; percent: number } {
  const scheduledHabits = habits.filter((h) => isHabitScheduledForDate(h, dateKey));
  if (scheduledHabits.length === 0) {
    return { scheduled: 0, completed: 0, percent: 0 };
  }
  const doneSet = new Set(
    completions
      .filter((c) => c.dateKey === dateKey && c.completed)
      .map((c) => c.habitId)
  );
  const completed = scheduledHabits.filter((h) => doneSet.has(h.id)).length;
  return {
    scheduled: scheduledHabits.length,
    completed,
    percent: Math.round((completed / scheduledHabits.length) * 100),
  };
}

export function computeDayOverview(
  dateKey: string,
  tasks: PlannedMealTask[],
  habits: HabitDocument[],
  completions: HabitCompletionDocument[]
): DayOverviewStats {
  const summary = summarizePlanTasks(dateKey, tasks);
  const activeMealCount = summary.completedCount + summary.pendingCount + summary.skippedCount;
  const habitStats = getHabitCompletionPercent(habits, completions, dateKey);

  const totalActions = activeMealCount + habitStats.scheduled;
  const doneActions = summary.completedCount + habitStats.completed;
  const consistencyPercent =
    totalActions > 0 ? Math.round((doneActions / totalActions) * 100) : 0;

  return {
    dateKey,
    plannedMeals: activeMealCount,
    completedMeals: summary.completedCount,
    pendingMeals: summary.pendingCount,
    skippedMeals: summary.skippedCount,
    rescheduledMeals: summary.rescheduledCount,
    habitScheduled: habitStats.scheduled,
    habitCompleted: habitStats.completed,
    consistencyPercent,
  };
}

/**
 * Reuse Phase 2 deterministic nutrition calculator for planned items & meal templates.
 */
export function computePlannedItemsTotals(items: FoodLogItem[]) {
  const totals = computeLogTotals(items);
  return {
    estimatedCalories: totals.totalCalories,
    estimatedProtein: totals.totalProtein,
    estimatedCarbs: totals.totalCarbs,
    estimatedFat: totals.totalFat,
    estimatedFibre: totals.totalFibre,
  };
}

export function buildCompletionDocId(dateKey: string, habitId: string): string {
  return `${dateKey}_${habitId}`;
}

export function getMealCompletionPercent(tasks: PlannedMealTask[]): number {
  const active = tasks.filter((t) => t.status !== "rescheduled");
  if (active.length === 0) return 0;
  const completed = active.filter((t) => t.status === "completed").length;
  return Math.round((completed / active.length) * 100);
}
