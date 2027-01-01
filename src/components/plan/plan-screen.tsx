"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Plus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  SkipForward,
  CalendarClock,
  Pencil,
  Sparkles,
  Bookmark,
  UtensilsCrossed,
  LogIn,
  ArrowRight,
  ChevronRight,
  Droplets,
  Moon,
  Scale,
  Dumbbell,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  addCustomMealCategory,
  addPlannedMealTask,
  createHabit,
  createMealTemplate,
  deleteHabit,
  deleteMealTemplate,
  deletePlannedMealTask,
  getDailyPlan,
  getHabitCompletionsInRange,
  getTasksForDateKeys,
  getMealTemplates,
  reschedulePlannedMealTask,
  seedDefaultHabitsIfEmpty,
  setHabitCompletion,
  updateHabit,
  updateMealTemplate,
  updatePlannedMealTask,
} from "@/lib/firebase/planner";
import {
  computeDayOverview,
  getHabitCompletionPercent,
  getKolkataTimeHHMM,
  getMealCompletionPercent,
  getNextScheduledMeal,
  isHabitScheduledForDate,
} from "@/lib/planner/logic";
import {
  formatMealCategoryLabel,
  type DailyPlanSummary,
  type DayOverviewStats,
  type HabitCompletionDocument,
  type HabitDocument,
  type MealTemplateDocument,
  type PlannedMealTask,
} from "@/lib/planner/schemas";
import {
  formatKolkataCompactDate,
  formatKolkataDisplayDate,
  getKolkataDateRangeKeys,
  offsetKolkataDateKey,
} from "@/lib/date";
import { formatNumber, roundMacro } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PlannedMealDialog } from "./planned-meal-dialog";
import { HabitDialog } from "./habit-dialog";
import { TemplateDialog } from "./template-dialog";

type PlanTab = "daily" | "weekly" | "library";

const emptySubscribe = () => () => {};

function useCurrentKolkataTime(): string {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => getKolkataTimeHHMM(new Date()),
    () => "09:00"
  );
}

function HabitIcon({ name }: { name: string }) {
  switch (name) {
    case "clock":
      return <Clock className="h-4 w-4" />;
    case "utensils":
      return <UtensilsCrossed className="h-4 w-4" />;
    case "droplets":
      return <Droplets className="h-4 w-4" />;
    case "moon":
      return <Moon className="h-4 w-4" />;
    case "scale":
      return <Scale className="h-4 w-4" />;
    case "dumbbell":
      return <Dumbbell className="h-4 w-4" />;
    default:
      return <Check className="h-4 w-4" />;
  }
}

export function PlanScreen() {
  const router = useRouter();
  const { user, todayKey } = useAuth();
  const currentTime = useCurrentKolkataTime();

  const [tab, setTab] = React.useState<PlanTab>("daily");
  const [activeDateKey, setActiveDateKey] = React.useState(todayKey);

  const [plan, setPlan] = React.useState<DailyPlanSummary | null>(null);
  const [tasks, setTasks] = React.useState<PlannedMealTask[]>([]);
  const [habits, setHabits] = React.useState<HabitDocument[]>([]);
  const [completions, setCompletions] = React.useState<HabitCompletionDocument[]>([]);
  const [templates, setTemplates] = React.useState<MealTemplateDocument[]>([]);
  const [weeklyStats, setWeeklyStats] = React.useState<DayOverviewStats[]>([]);

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Dialog states
  const [mealDialogOpen, setMealDialogOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<PlannedMealTask | null>(null);
  const [completeChoiceTask, setCompleteChoiceTask] = React.useState<PlannedMealTask | null>(null);
  const [rescheduleTask, setRescheduleTask] = React.useState<PlannedMealTask | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState(todayKey);
  const [rescheduleTime, setRescheduleTime] = React.useState("13:00");
  const [habitDialogOpen, setHabitDialogOpen] = React.useState(false);
  const [editingHabit, setEditingHabit] = React.useState<HabitDocument | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<MealTemplateDocument | null>(null);

  const loadData = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const weekEnd = offsetKolkataDateKey(activeDateKey, 3);
      const weekKeys = getKolkataDateRangeKeys(weekEnd, 7);

      const [dayRes, userHabits, userTemplates, weekCompletions, weekTasksMap] =
        await Promise.all([
          getDailyPlan(user.uid, activeDateKey),
          seedDefaultHabitsIfEmpty(user.uid),
          getMealTemplates(user.uid),
          getHabitCompletionsInRange(user.uid, weekKeys[0], weekKeys[weekKeys.length - 1]),
          getTasksForDateKeys(user.uid, weekKeys),
        ]);

      setPlan(dayRes.plan);
      setTasks(dayRes.tasks);
      setHabits(userHabits);
      setTemplates(userTemplates);
      setCompletions(weekCompletions);

      setWeeklyStats(
        weekKeys.map((dk) =>
          computeDayOverview(dk, weekTasksMap[dk] || [], userHabits, weekCompletions)
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load daily plan.");
    } finally {
      setLoading(false);
    }
  }, [user, activeDateKey]);

  React.useEffect(() => {
    let cancelled = false;
    if (!user) return;
    const weekEnd = offsetKolkataDateKey(activeDateKey, 3);
    const weekKeys = getKolkataDateRangeKeys(weekEnd, 7);

    Promise.all([
      getDailyPlan(user.uid, activeDateKey),
      seedDefaultHabitsIfEmpty(user.uid),
      getMealTemplates(user.uid),
      getHabitCompletionsInRange(user.uid, weekKeys[0], weekKeys[weekKeys.length - 1]),
      getTasksForDateKeys(user.uid, weekKeys),
    ])
      .then(([dayRes, userHabits, userTemplates, weekCompletions, weekTasksMap]) => {
        if (cancelled) return;
        setPlan(dayRes.plan);
        setTasks(dayRes.tasks);
        setHabits(userHabits);
        setTemplates(userTemplates);
        setCompletions(weekCompletions);
        setWeeklyStats(
          weekKeys.map((dk) =>
            computeDayOverview(dk, weekTasksMap[dk] || [], userHabits, weekCompletions)
          )
        );
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load daily plan.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, activeDateKey]);

  const yesterdayKey = offsetKolkataDateKey(todayKey, -1);
  const tomorrowKey = offsetKolkataDateKey(todayKey, 1);

  const activeTasks = tasks.filter((t) => t.status !== "rescheduled");
  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const pendingCount = tasks.filter((t) => t.status === "pending").length;
  const skippedCount = tasks.filter((t) => t.status === "skipped").length;
  const completionPct = getMealCompletionPercent(tasks);
  const nextMeal = getNextScheduledMeal(tasks, currentTime);

  const scheduledHabitsToday = habits.filter((h) =>
    isHabitScheduledForDate(h, activeDateKey)
  );
  const habitSummary = getHabitCompletionPercent(habits, completions, activeDateKey);

  function isHabitDone(habitId: string): boolean {
    return completions.some(
      (c) => c.dateKey === activeDateKey && c.habitId === habitId && c.completed
    );
  }

  async function handleToggleHabit(habit: HabitDocument) {
    if (!user) return;
    const currentlyDone = isHabitDone(habit.id);
    await setHabitCompletion(user.uid, habit.id, activeDateKey, !currentlyDone);
    await loadData();
  }

  async function handleMarkCompletedOnly(task: PlannedMealTask) {
    if (!user) return;
    await updatePlannedMealTask(user.uid, task.dateKey, task.id, {
      status: "completed",
    });
    setCompleteChoiceTask(null);
    await loadData();
  }

  function handleLogEatenFromTask(task: PlannedMealTask) {
    const prefillText =
      task.plannedItems.length > 0
        ? task.plannedItems
            .map((i) => `${i.quantity} ${i.unit} ${i.foodName}`)
            .join(", ")
        : task.title;
    const params = new URLSearchParams({
      meal: ["breakfast", "lunch", "evening_snack", "dinner"].includes(task.category)
        ? task.category
        : "lunch",
      date: task.dateKey,
      planTaskId: task.id,
      planDate: task.dateKey,
      prefill: prefillText,
    });
    setCompleteChoiceTask(null);
    router.push(`/log?${params.toString()}`);
  }

  async function handleSkipTask(task: PlannedMealTask) {
    if (!user) return;
    await updatePlannedMealTask(user.uid, task.dateKey, task.id, {
      status: task.status === "skipped" ? "pending" : "skipped",
    });
    await loadData();
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !rescheduleTask) return;
    await reschedulePlannedMealTask(user.uid, rescheduleTask, rescheduleDate, rescheduleTime);
    setRescheduleTask(null);
    await loadData();
  }

  async function handleAddTemplateToPlan(tpl: MealTemplateDocument) {
    if (!user) return;
    const defaultTime: Record<string, string> = {
      breakfast: "08:30",
      lunch: "13:00",
      evening_snack: "17:00",
      dinner: "20:30",
    };
    await addPlannedMealTask(user.uid, {
      dateKey: activeDateKey,
      title: tpl.name,
      category: tpl.category,
      scheduledTime: defaultTime[tpl.category] || "12:00",
      description: tpl.description,
      plannedItems: tpl.items,
      estimatedCalories: tpl.totalCalories,
      estimatedProtein: tpl.totalProtein,
      estimatedCarbs: tpl.totalCarbs,
      estimatedFat: tpl.totalFat,
      estimatedFibre: tpl.totalFibre,
      status: "pending",
    });
    setTab("daily");
    await loadData();
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
            {formatKolkataDisplayDate(activeDateKey)} (IST)
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
            Daily Plan
          </h1>
        </div>

        <Button
          variant="lime"
          size="sm"
          className="h-10 px-4 text-[13px]"
          disabled={!user}
          onClick={() => {
            setEditingTask(null);
            setMealDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Add Meal
        </Button>
      </header>

      {/* Date Selector: Yesterday / Today / Tomorrow + Date Picker */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid flex-1 grid-cols-3 gap-2 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 min-w-[240px]">
          {[
            { key: yesterdayKey, label: "Yesterday" },
            { key: todayKey, label: "Today" },
            { key: tomorrowKey, label: "Tomorrow" },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setActiveDateKey(opt.key)}
              className={`rounded-[16px] py-2 text-xs font-semibold transition-all cursor-pointer ${
                activeDateKey === opt.key
                  ? "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_0_20px_rgba(200,241,105,0.2)]"
                  : "text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Input
          type="date"
          value={activeDateKey}
          onChange={(e) => {
            if (e.target.value) setActiveDateKey(e.target.value);
          }}
          aria-label="Select plan date"
          className="h-12 w-[160px] rounded-[20px] text-xs"
        />
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        {(
          [
            { id: "daily", label: "Daily Timeline" },
            { id: "weekly", label: "Weekly View" },
            { id: "library", label: "Habits & Templates" },
          ] as { id: PlanTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === item.id
                ? "bg-[var(--accent-lime-muted)] text-[var(--accent-lime)] border border-[var(--border-strong)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-3 text-xs text-[#ff9b9b]">
          {error}
        </div>
      )}

      {!user ? (
        <Card className="flex flex-col items-center justify-center p-10 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]">
            <CalendarDays className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Sign in to plan your meals &amp; habits
          </h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
            Your daily schedules, custom habits, and reusable meal templates save privately in
            Cloud Firestore.
          </p>
          <Link href="/login" className="mt-5">
            <Button variant="lime" size="sm">
              <LogIn className="h-3.5 w-3.5" />
              Sign in
            </Button>
          </Link>
        </Card>
      ) : loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-52 w-full" />
        </div>
      ) : (
        <>
          {/* TAB 1: DAILY TIMELINE */}
          {tab === "daily" && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-[22px] bg-[var(--accent-lime)] p-4 text-[var(--accent-lime-ink)]">
                  <p className="text-xs font-semibold opacity-75">Meal Completion</p>
                  <p className="num-tabular mt-1.5 text-2xl font-extrabold">
                    {completionPct}%
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium opacity-75">
                    {completedCount} of {activeTasks.length} meals
                  </p>
                </div>

                <StatTile label="Pending" value={pendingCount} hint="Still scheduled" />
                <StatTile label="Skipped" value={skippedCount} hint="No penalty" />
                <StatTile
                  label="Habits"
                  value={`${habitSummary.completed}/${habitSummary.scheduled}`}
                  hint={`${habitSummary.percent}% today`}
                />
              </div>

              {/* Upcoming Meal Spotlight */}
              {nextMeal && (
                <Card className="border-[var(--border-strong)] bg-[var(--accent-lime-muted)]/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]">
                        <Clock className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
                          Next scheduled meal · {nextMeal.scheduledTime}
                        </p>
                        <p className="text-sm font-bold text-[var(--text-primary)]">
                          {nextMeal.title}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant="lime"
                      size="sm"
                      onClick={() => setCompleteChoiceTask(nextMeal)}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      Complete
                    </Button>
                  </div>
                </Card>
              )}

              {/* Planned Nutrition Hint */}
              {plan && plan.plannedCalories > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Planned nutrition (separate from consumed food logs):
                  </span>
                  <span className="num-tabular font-semibold text-[var(--text-primary)]">
                    {formatNumber(plan.plannedCalories)} kcal · P{" "}
                    {roundMacro(plan.plannedProtein)}g · C{" "}
                    {roundMacro(plan.plannedCarbs)}g · F {roundMacro(plan.plannedFat)}g
                  </span>
                </div>
              )}

              {/* Meal Timeline */}
              {tasks.length === 0 ? (
                <Card className="p-8 text-center">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    No meals scheduled for {formatKolkataCompactDate(activeDateKey)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Add a meal or reuse one of your saved meal templates.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                      variant="lime"
                      size="sm"
                      onClick={() => {
                        setEditingTask(null);
                        setMealDialogOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add meal
                    </Button>
                    {templates.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setTab("library")}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        Use template
                      </Button>
                    )}
                  </div>
                </Card>
              ) : (
                <div className="space-y-3">
                  {tasks.map((task) => {
                    const isDone = task.status === "completed";
                    const isSkipped = task.status === "skipped";
                    const isRescheduled = task.status === "rescheduled";

                    return (
                      <Card
                        key={task.id}
                        className={`p-4 transition-colors ${
                          isDone
                            ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)]/25"
                            : isRescheduled || isSkipped
                              ? "opacity-75"
                              : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span className="num-tabular mt-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
                              {task.scheduledTime}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                                  {task.title}
                                </h3>
                                <Badge variant="muted">
                                  {formatMealCategoryLabel(task.category)}
                                </Badge>
                                <Badge
                                  variant={
                                    isDone
                                      ? "lime"
                                      : isSkipped || isRescheduled
                                        ? "outline"
                                        : "default"
                                  }
                                >
                                  {task.status}
                                </Badge>
                                {task.linkedFoodLogId && (
                                  <Link href="/meals">
                                    <Badge variant="lime">Logged</Badge>
                                  </Link>
                                )}
                              </div>
                              {task.description && (
                                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                  {task.description}
                                </p>
                              )}
                              {task.estimatedCalories > 0 && (
                                <p className="num-tabular mt-1 text-[11px] text-[var(--text-muted)]">
                                  Planned est: {formatNumber(task.estimatedCalories)} kcal · P{" "}
                                  {roundMacro(task.estimatedProtein)}g
                                </p>
                              )}
                              {isRescheduled && task.rescheduledToDateKey && (
                                <p className="mt-1 text-[11px] text-amber-300">
                                  Moved to {formatKolkataCompactDate(task.rescheduledToDateKey)}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isRescheduled && (
                              <>
                                <Button
                                  variant={isDone ? "secondary" : "outline"}
                                  size="sm"
                                  onClick={() =>
                                    isDone
                                      ? updatePlannedMealTask(
                                          user.uid,
                                          task.dateKey,
                                          task.id,
                                          { status: "pending" }
                                        ).then(loadData)
                                      : setCompleteChoiceTask(task)
                                  }
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  {isDone ? "Undo" : "Done"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleSkipTask(task)}
                                  title={isSkipped ? "Restore to pending" : "Skip meal"}
                                >
                                  <SkipForward className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setRescheduleTask(task);
                                    setRescheduleDate(offsetKolkataDateKey(task.dateKey, 1));
                                    setRescheduleTime(task.scheduledTime);
                                  }}
                                  title="Reschedule"
                                >
                                  <CalendarClock className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingTask(task);
                                setMealDialogOpen(true);
                              }}
                              title="Edit meal"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* Daily Habits Checklist */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[var(--accent-lime)]" />
                    Today&apos;s Habits
                  </CardTitle>
                  <Badge variant="default" className="num-tabular">
                    {habitSummary.completed}/{habitSummary.scheduled} ({habitSummary.percent}%)
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-lime)] transition-all duration-500"
                      style={{ width: `${habitSummary.percent}%` }}
                    />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    {scheduledHabitsToday.map((habit) => {
                      const done = isHabitDone(habit.id);
                      return (
                        <button
                          key={habit.id}
                          type="button"
                          onClick={() => handleToggleHabit(habit)}
                          className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                            done
                              ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-white/15"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {done ? (
                              <CheckCircle2 className="h-4 w-4 text-[var(--accent-lime)]" />
                            ) : (
                              <Circle className="h-4 w-4 text-[var(--text-muted)]" />
                            )}
                            <div>
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {habit.name}
                              </p>
                              {habit.preferredTime && (
                                <p className="text-[10px] text-[var(--text-muted)]">
                                  Preferred {habit.preferredTime}
                                </p>
                              )}
                            </div>
                          </div>
                          <HabitIcon name={habit.icon} />
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 2: WEEKLY OVERVIEW */}
          {tab === "weekly" && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {weeklyStats.map((day) => {
                const isToday = day.dateKey === todayKey;
                const isSelected = day.dateKey === activeDateKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => {
                      setActiveDateKey(day.dateKey);
                      setTab("daily");
                    }}
                    className={`rounded-[22px] border p-4 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {formatKolkataCompactDate(day.dateKey)}
                      </span>
                      {isToday && <Badge variant="lime">Today</Badge>}
                    </div>

                    <p className="num-tabular mt-3 text-2xl font-bold text-[var(--accent-lime)]">
                      {day.consistencyPercent}%
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Consistency</p>

                    <div className="num-tabular mt-3 space-y-1 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
                      <div className="flex justify-between">
                        <span>Meals</span>
                        <span>
                          {day.completedMeals}/{day.plannedMeals}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Habits</span>
                        <span>
                          {day.habitCompleted}/{day.habitScheduled}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 3: HABITS & MEAL TEMPLATES */}
          {tab === "library" && (
            <div className="space-y-5">
              {/* Habits Manager */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Custom &amp; Default Habits</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingHabit(null);
                      setHabitDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New habit
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {habits.map((habit) => (
                    <div
                      key={habit.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]">
                          <HabitIcon name={habit.icon} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {habit.name}
                            </p>
                            {!habit.active && <Badge variant="muted">Paused</Badge>}
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {habit.recurrenceType}
                            {habit.preferredTime ? ` · ${habit.preferredTime}` : ""}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingHabit(habit);
                          setHabitDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Meal Templates Manager */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>Reusable Meal Templates</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingTemplate(null);
                      setTemplateDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New template
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {templates.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                      No templates saved yet. Save your go-to meals here for one-tap scheduling.
                    </p>
                  ) : (
                    templates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {tpl.name}
                            </p>
                            <Badge variant="muted">
                              {formatMealCategoryLabel(tpl.category)}
                            </Badge>
                          </div>
                          <p className="num-tabular mt-1 text-[11px] text-[var(--text-secondary)]">
                            {formatNumber(tpl.totalCalories)} kcal · P{" "}
                            {roundMacro(tpl.totalProtein)}g · {tpl.items.length} items
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="lime"
                            size="sm"
                            onClick={() => handleAddTemplateToPlan(tpl)}
                          >
                            Add to {formatKolkataCompactDate(activeDateKey)}
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingTemplate(tpl);
                              setTemplateDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* Dialog: Completion 2-option choice */}
      <Dialog
        open={Boolean(completeChoiceTask)}
        onOpenChange={(open) => {
          if (!open) setCompleteChoiceTask(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Complete planned meal</DialogTitle>
            <DialogDescription>
              Keep planned meals and actual food logs separate — no automatic double counting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5">
            <Button
              variant="secondary"
              className="w-full justify-between"
              onClick={() =>
                completeChoiceTask && handleMarkCompletedOnly(completeChoiceTask)
              }
            >
              <span>Mark meal completed only</span>
              <Check className="h-4 w-4 text-[var(--accent-lime)]" />
            </Button>
            <Button
              variant="lime"
              className="w-full justify-between"
              onClick={() =>
                completeChoiceTask && handleLogEatenFromTask(completeChoiceTask)
              }
            >
              <span>Log what was eaten</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Reschedule */}
      <Dialog
        open={Boolean(rescheduleTask)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTask(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reschedule meal</DialogTitle>
            <DialogDescription>
              Move &ldquo;{rescheduleTask?.title}&rdquo; to another date or time.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="resch-date">New date</Label>
              <Input
                id="resch-date"
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="resch-time">New time (IST)</Label>
              <Input
                id="resch-time"
                type="time"
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRescheduleTask(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="lime" size="sm">
                Reschedule
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add / Edit Planned Meal */}
      <PlannedMealDialog
        open={mealDialogOpen}
        onOpenChange={setMealDialogOpen}
        dateKey={activeDateKey}
        customCategories={plan?.customCategories ?? []}
        editingTask={editingTask}
        onCreateCategory={async (label) => {
          if (!user) return;
          await addCustomMealCategory(user.uid, activeDateKey, label);
          await loadData();
        }}
        onSave={async (payload) => {
          if (!user) return;
          if (editingTask) {
            await updatePlannedMealTask(user.uid, editingTask.dateKey, editingTask.id, payload);
          } else {
            await addPlannedMealTask(user.uid, { dateKey: activeDateKey, ...payload });
          }
          await loadData();
        }}
        onSaveAsTemplate={async (tplPayload) => {
          if (!user) return;
          await createMealTemplate(user.uid, tplPayload);
          await loadData();
        }}
        onDelete={async (taskId) => {
          if (!user || !editingTask) return;
          await deletePlannedMealTask(user.uid, editingTask.dateKey, taskId);
          await loadData();
        }}
      />

      {/* Dialog: Create / Edit Habit */}
      <HabitDialog
        open={habitDialogOpen}
        onOpenChange={setHabitDialogOpen}
        editingHabit={editingHabit}
        onSave={async (payload) => {
          if (!user) return;
          if (editingHabit) {
            await updateHabit(user.uid, editingHabit.id, payload);
          } else {
            await createHabit(user.uid, payload);
          }
          await loadData();
        }}
        onDelete={async (habitId) => {
          if (!user) return;
          await deleteHabit(user.uid, habitId);
          await loadData();
        }}
      />

      {/* Dialog: Create / Edit Template */}
      <TemplateDialog
        open={templateDialogOpen}
        onOpenChange={setTemplateDialogOpen}
        editingTemplate={editingTemplate}
        onSave={async (payload) => {
          if (!user) return;
          if (editingTemplate) {
            await updateMealTemplate(user.uid, editingTemplate.id, payload);
          } else {
            await createMealTemplate(user.uid, payload);
          }
          await loadData();
        }}
        onDelete={async (tplId) => {
          if (!user) return;
          await deleteMealTemplate(user.uid, tplId);
          await loadData();
        }}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint: string;
}) {
  return (
    <div className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
      <p className="num-tabular mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}
