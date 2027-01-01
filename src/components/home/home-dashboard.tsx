"use client";

import * as React from "react";
import Link from "next/link";
import {
  Flame,
  Plus,
  ChevronRight,
  Droplets,
  Minus,
  Check,
  Wheat,
  Dumbbell,
  CircleDot,
  Leaf,
  CheckCircle2,
  Circle,
  UtensilsCrossed,
  LogIn,
  CalendarDays,
  Clock,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  getDailyPlan,
  getHabitCompletionsInRange,
  getHabits,
} from "@/lib/firebase/planner";
import {
  getHabitCompletionPercent,
  getKolkataTimeHHMM,
  getNextScheduledMeal,
} from "@/lib/planner/logic";
import type {
  DailyPlanSummary,
  HabitCompletionDocument,
  HabitDocument,
  PlannedMealTask,
} from "@/lib/planner/schemas";
import {
  HABIT_DEFINITIONS,
  MEAL_SECTIONS,
  type HabitKey,
} from "@/lib/types";
import { sumFoodLogs } from "@/lib/firebase/food-logs";
import { formatKolkataDisplayDate, getKolkataHour } from "@/lib/date";
import {
  calcPercent,
  clampPercent,
  formatNumber,
  getGreeting,
  roundMacro,
} from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CalorieRing } from "./calorie-ring";

const emptySubscribe = () => () => {};

function useClientGreeting(): string {
  const hour = React.useSyncExternalStore(
    emptySubscribe,
    () => getKolkataHour(new Date()),
    () => 9
  );
  return getGreeting(hour);
}

export function HomeDashboard() {
  const greeting = useClientGreeting();
  const {
    user,
    profile,
    todayKey,
    todayFoodLogs,
    todayMetrics,
    authLoading,
    dataLoading,
    setTodayHydration,
    toggleTodayHabit,
  } = useAuth();
  const [hydrationBusy, setHydrationBusy] = React.useState(false);
  const [habitBusy, setHabitBusy] = React.useState<HabitKey | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [todayPlan, setTodayPlan] = React.useState<DailyPlanSummary | null>(null);
  const [planTasks, setPlanTasks] = React.useState<PlannedMealTask[]>([]);
  const [plannerHabits, setPlannerHabits] = React.useState<HabitDocument[]>([]);
  const [plannerCompletions, setPlannerCompletions] = React.useState<HabitCompletionDocument[]>([]);

  const currentTimeHHMM = React.useSyncExternalStore(
    emptySubscribe,
    () => getKolkataTimeHHMM(new Date()),
    () => "09:00"
  );

  React.useEffect(() => {
    let cancelled = false;
    if (!user) return;
    Promise.all([
      getDailyPlan(user.uid, todayKey),
      getHabits(user.uid),
      getHabitCompletionsInRange(user.uid, todayKey, todayKey),
    ])
      .then(([res, h, c]) => {
        if (!cancelled) {
          setTodayPlan(res.plan);
          setPlanTasks(res.tasks);
          setPlannerHabits(h);
          setPlannerCompletions(c);
        }
      })
      .catch(() => {
        // Non-fatal: planner summary card degrades cleanly
      });
    return () => {
      cancelled = true;
    };
  }, [user, todayKey]);

  const nextScheduledMeal = React.useMemo(
    () => getNextScheduledMeal(planTasks, currentTimeHHMM),
    [planTasks, currentTimeHHMM]
  );
  const plannerHabitSummary = React.useMemo(
    () => getHabitCompletionPercent(plannerHabits, plannerCompletions, todayKey),
    [plannerHabits, plannerCompletions, todayKey]
  );

  const totals = React.useMemo(() => sumFoodLogs(todayFoodLogs), [todayFoodLogs]);
  const caloriePct = clampPercent(totals.calories, profile.calorieGoal);

  const completedHabits = React.useMemo(
    () =>
      HABIT_DEFINITIONS.filter((h) => todayMetrics.habits[h.key]).length,
    [todayMetrics.habits]
  );
  const habitPct = Math.round((completedHabits / HABIT_DEFINITIONS.length) * 100);
  const hydrationPct = clampPercent(
    todayMetrics.hydrationMl,
    profile.hydrationGoalMl
  );

  const mealBuckets = React.useMemo(() => {
    return MEAL_SECTIONS.map((meta) => {
      const logs = todayFoodLogs.filter((m) => m.mealType === meta.id);
      const sum = sumFoodLogs(logs);
      return { meta, logs, sum };
    });
  }, [todayFoodLogs]);

  async function handleHydrationChange(deltaMl: number) {
    if (!user) return;
    setActionError(null);
    setHydrationBusy(true);
    try {
      await setTodayHydration(todayMetrics.hydrationMl + deltaMl);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update hydration."
      );
    } finally {
      setHydrationBusy(false);
    }
  }

  async function handleToggleHabit(key: HabitKey) {
    if (!user) return;
    setActionError(null);
    setHabitBusy(key);
    try {
      await toggleTodayHabit(key);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update habit."
      );
    } finally {
      setHabitBusy(null);
    }
  }

  const firstName =
    profile.displayName?.trim().split(" ")[0] ||
    user?.displayName?.split(" ")[0] ||
    "there";

  if (authLoading || dataLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header: Greeting & Current Date */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span>{formatKolkataDisplayDate(todayKey)} (IST)</span>
            <span className="h-1 w-1 rounded-full bg-[var(--text-muted)]" />
            <span className="inline-flex items-center gap-1 text-[var(--accent-lime)]">
              <Leaf className="h-3 w-3" />
              {profile.dietaryPreference.replace("_", " ")}
            </span>
          </div>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
            {greeting}, {firstName}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {!user && (
            <Link href="/login">
              <Button variant="secondary" size="sm">
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </Button>
            </Link>
          )}
          <Link href="/log">
            <Button variant="lime" size="sm" className="h-10 px-4 text-[13px]">
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Log Food
            </Button>
          </Link>
        </div>
      </header>

      {actionError && (
        <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-3 text-xs text-[#ff9b9b]">
          {actionError}
        </div>
      )}

      {/* Goal Banner (inspired by Image 1 top card) */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-lime-muted)] text-[var(--accent-lime)] border border-[var(--border-strong)]">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Today&apos;s Calorie Goal
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="num-tabular text-[32px] font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                  {formatNumber(profile.calorieGoal)}
                </span>
                <span className="text-sm font-medium text-[var(--text-muted)]">
                  kcal
                </span>
              </div>
            </div>
          </div>

          <Link href="/profile">
            <Button variant="outline" size="sm" className="rounded-full px-4">
              Edit Goal
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>

        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-[var(--accent-lime)] transition-all duration-700"
              style={{ width: `${caloriePct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-lime)]" />
              {!user
                ? "Sign in to sync your daily logs"
                : todayFoodLogs.length === 0
                  ? "No meals logged yet today"
                  : `${caloriePct}% of daily target reached`}
            </span>
            <span className="num-tabular font-semibold text-[var(--text-primary)]">
              {formatNumber(totals.calories)} / {formatNumber(profile.calorieGoal)}
            </span>
          </div>
        </div>
      </Card>

      {/* Daily Nutrition Summary: Ring + Macro Cards */}
      <Card className="overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]">
              <Leaf className="h-3.5 w-3.5" />
            </span>
            Nutrition
          </CardTitle>
          <Link
            href="/meals"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-lime)]"
          >
            Details <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-6 pt-2 lg:flex-row lg:items-center lg:gap-8">
            <CalorieRing consumed={totals.calories} goal={profile.calorieGoal} />

            <div className="grid w-full flex-1 grid-cols-3 gap-3">
              <MacroCard
                label="Protein"
                value={totals.protein}
                goal={profile.proteinGoalG}
                color="var(--macro-protein)"
                icon={<Dumbbell className="h-3.5 w-3.5" />}
              />
              <MacroCard
                label="Carbs"
                value={totals.carbs}
                goal={profile.carbsGoalG}
                color="var(--macro-carbs)"
                icon={<Wheat className="h-3.5 w-3.5" />}
              />
              <MacroCard
                label="Fats"
                value={totals.fat}
                goal={profile.fatGoalG}
                color="var(--macro-fat)"
                icon={<CircleDot className="h-3.5 w-3.5" />}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-surface-elevated)] px-4 py-3 border border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-secondary)]">Fibre logged</span>
              <span className="num-tabular text-sm font-semibold text-[var(--text-primary)]">
                {roundMacro(totals.fibre)} g
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-surface-elevated)] px-4 py-3 border border-[var(--border-subtle)]">
              <span className="text-xs text-[var(--text-secondary)]">Food items</span>
              <span className="num-tabular text-sm font-semibold text-[var(--accent-lime)]">
                {totals.itemCount}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Today's Meal Plan Summary (Phase 3 — clearly separate from consumed food logs) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--accent-lime)]" />
            Today&apos;s Meal Plan
          </CardTitle>
          <Link
            href="/plan"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-lime)] hover:text-[var(--accent-lime-bright)]"
          >
            Open planner <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Next scheduled
              </p>
              {nextScheduledMeal ? (
                <>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
                    {nextScheduledMeal.scheduledTime}
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {nextScheduledMeal.title}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {user ? "No pending meals planned" : "Sign in to schedule"}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Meals status
              </p>
              <p className="num-tabular mt-1 text-lg font-bold text-[var(--text-primary)]">
                {todayPlan?.completedCount ?? 0} done
                <span className="ml-2 text-xs font-medium text-[var(--text-secondary)]">
                  · {todayPlan?.pendingCount ?? 0} pending
                </span>
              </p>
              {todayPlan && todayPlan.plannedCalories > 0 && (
                <p className="num-tabular mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Planned est: {formatNumber(todayPlan.plannedCalories)} kcal
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Planner habits
              </p>
              <p className="num-tabular mt-1 text-lg font-bold text-[var(--accent-lime)]">
                {plannerHabitSummary.scheduled > 0
                  ? `${plannerHabitSummary.completed}/${plannerHabitSummary.scheduled}`
                  : "—"}
              </p>
              <p className="num-tabular text-[11px] text-[var(--text-muted)]">
                {plannerHabitSummary.scheduled > 0
                  ? `${plannerHabitSummary.percent}% completed today`
                  : "Set up habits in Plan"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Today's Meal Checklist */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <UtensilsCrossed className="h-4 w-4 text-[var(--accent-lime)]" />
            Today&apos;s Meals
          </CardTitle>
          <Link
            href="/meals"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-lime)] hover:text-[var(--accent-lime-bright)]"
          >
            View all <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {mealBuckets.map(({ meta, logs, sum }) => {
              const hasItems = logs.length > 0;
              return (
                <Link
                  key={meta.id}
                  href={hasItems ? `/meals?meal=${meta.id}` : `/log?meal=${meta.id}`}
                  className={`group flex flex-col justify-between rounded-[20px] border p-4 transition-all duration-150 ${
                    hasItems
                      ? "border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-surface-muted)]"
                      : "border-dashed border-white/15 bg-white/[0.02] hover:border-[var(--border-strong)] hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {meta.shortLabel}
                    </span>
                    {hasItems ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-white/15 text-[var(--text-muted)] group-hover:border-[var(--accent-lime)] group-hover:text-[var(--accent-lime)]">
                        <Plus className="h-3 w-3" />
                      </span>
                    )}
                  </div>

                  <div className="mt-5">
                    {hasItems ? (
                      <>
                        <p className="num-tabular text-lg font-bold text-[var(--text-primary)]">
                          {formatNumber(sum.calories)}
                          <span className="ml-1 text-[11px] font-medium text-[var(--text-muted)]">
                            kcal
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {sum.itemCount} {sum.itemCount === 1 ? "item" : "items"} ·{" "}
                          {roundMacro(sum.protein)}g P
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
                          Add meal
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {meta.timeHint}
                        </p>
                      </>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Bottom 2-Column Row: Hydration + Habit Summary */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Hydration Card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--macro-water)]/15 text-[var(--macro-water)]">
                <Droplets className="h-4 w-4" />
              </span>
              Hydration
            </CardTitle>
            <Badge variant="default" className="num-tabular">
              {hydrationPct}%
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="num-tabular text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                  {(todayMetrics.hydrationMl / 1000).toFixed(2)}
                </span>
                <span className="ml-1.5 text-sm text-[var(--text-muted)]">L</span>
              </div>
              <span className="num-tabular text-xs text-[var(--text-secondary)]">
                Goal {(profile.hydrationGoalMl / 1000).toFixed(1)} L
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-[var(--macro-water)] transition-all duration-500"
                style={{ width: `${hydrationPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!user || hydrationBusy || todayMetrics.hydrationMl <= 0}
                onClick={() => handleHydrationChange(-250)}
              >
                <Minus className="h-3.5 w-3.5" />
                250 ml
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!user || hydrationBusy}
                onClick={() => handleHydrationChange(250)}
              >
                <Plus className="h-3.5 w-3.5" />
                250 ml
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!user || hydrationBusy}
                onClick={() => handleHydrationChange(500)}
              >
                <Plus className="h-3.5 w-3.5" />
                500 ml
              </Button>
            </div>
            {!user && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Sign in to log and sync water intake.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Daily Habit Summary */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              Daily Habits
            </CardTitle>
            <Badge variant={completedHabits === HABIT_DEFINITIONS.length ? "lime" : "default"} className="num-tabular">
              {completedHabits} / {HABIT_DEFINITIONS.length}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-[var(--accent-lime)] transition-all duration-500"
                style={{ width: `${habitPct}%` }}
              />
            </div>

            <div className="space-y-1.5 pt-1">
              {HABIT_DEFINITIONS.map((habit) => {
                const done = todayMetrics.habits[habit.key];
                return (
                  <button
                    key={habit.key}
                    type="button"
                    disabled={!user || habitBusy === habit.key}
                    onClick={() => handleToggleHabit(habit.key)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                      done
                        ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-white/15"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-lime)]" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      )}
                      <span
                        className={`text-xs font-medium ${
                          done
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {habit.label}
                      </span>
                    </div>
                    {done && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-lime)]">
                        Done
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MacroCard({
  label,
  value,
  goal,
  color,
  icon,
}: {
  label: string;
  value: number;
  goal: number;
  color: string;
  icon: React.ReactNode;
}) {
  const pct = calcPercent(value, goal);
  const clamped = Math.min(100, pct);
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 text-center">
      <span
        className="num-tabular text-lg font-bold tracking-[-0.02em]"
        style={{ color }}
      >
        {pct}%
      </span>
      <span className="mt-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
        {label}
      </span>
      <span className="num-tabular mt-1 text-sm font-semibold text-[var(--text-primary)]">
        {roundMacro(value)}g
      </span>
      <span className="num-tabular text-[10px] text-[var(--text-muted)]">
        / {goal}g
      </span>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
      <div
        className="mt-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.05]"
        style={{ color }}
      >
        {icon}
      </div>
    </div>
  );
}
