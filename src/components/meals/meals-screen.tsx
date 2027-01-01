"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Pencil,
  UtensilsCrossed,
  LogIn,
  CalendarDays,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  addMealLog,
  deleteMealLog,
  getMealLogsByDate,
  updateMealLog,
} from "@/lib/firebase/firestore";
import {
  MEAL_SECTIONS,
  type MealLog,
  type MealLogInput,
  type MealType,
} from "@/lib/types";
import {
  calcPercent,
  formatDisplayDate,
  formatNumber,
  getOffsetDateKey,
  roundMacro,
  sumMealMacros,
} from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MealItemDialog } from "./meal-item-dialog";

type DayOffset = -1 | 0 | 1;

const DAY_OPTIONS: { offset: DayOffset; label: string }[] = [
  { offset: -1, label: "Yesterday" },
  { offset: 0, label: "Today" },
  { offset: 1, label: "Tomorrow" },
];

export function MealsScreen() {
  const searchParams = useSearchParams();
  const initialMealParam = searchParams.get("meal") as MealType | null;
  const { user, profile, todayKey, refreshTodayData } = useAuth();

  const [dayOffset, setDayOffset] = React.useState<DayOffset>(0);
  const [selectedMeal, setSelectedMeal] = React.useState<MealType | "all">(
    initialMealParam && MEAL_SECTIONS.some((m) => m.id === initialMealParam)
      ? initialMealParam
      : "all"
  );
  const [meals, setMeals] = React.useState<MealLog[]>([]);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogMealType, setDialogMealType] = React.useState<MealType>("breakfast");
  const [editingItem, setEditingItem] = React.useState<MealLog | null>(null);

  const activeDateKey = React.useMemo(
    () => getOffsetDateKey(todayKey, dayOffset),
    [todayKey, dayOffset]
  );

  const loadMeals = React.useCallback(async () => {
    if (!user) {
      setMeals([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await getMealLogsByDate(user.uid, activeDateKey);
      setMeals(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load meals.");
    } finally {
      setLoading(false);
    }
  }, [user, activeDateKey]);

  React.useEffect(() => {
    let cancelled = false;
    if (!user) return;
    getMealLogsByDate(user.uid, activeDateKey)
      .then((items) => {
        if (!cancelled) {
          setMeals(items);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load meals.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeDateKey]);

  const totals = React.useMemo(() => sumMealMacros(meals), [meals]);

  const visibleSections = React.useMemo(
    () =>
      selectedMeal === "all"
        ? MEAL_SECTIONS
        : MEAL_SECTIONS.filter((s) => s.id === selectedMeal),
    [selectedMeal]
  );

  function openAddDialog(mealType: MealType) {
    setEditingItem(null);
    setDialogMealType(mealType);
    setDialogOpen(true);
  }

  function openEditDialog(item: MealLog) {
    setEditingItem(item);
    setDialogMealType(item.mealType);
    setDialogOpen(true);
  }

  async function handleSave(input: MealLogInput, editingId?: string) {
    if (!user) {
      throw new Error("Sign in to save meals.");
    }
    if (editingId) {
      await updateMealLog(user.uid, editingId, input);
    } else {
      await addMealLog(user.uid, input);
    }
    await loadMeals();
    if (activeDateKey === todayKey) {
      await refreshTodayData();
    }
  }

  async function handleDelete(id: string) {
    if (!user) return;
    await deleteMealLog(user.uid, id);
    await loadMeals();
    if (activeDateKey === todayKey) {
      await refreshTodayData();
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
            {formatDisplayDate(activeDateKey)}
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
            Meals
          </h1>
        </div>

        <Link href={`/log?date=${activeDateKey}`}>
          <Button variant="lime" size="sm" className="h-10 px-4 text-[13px]">
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Log Food
          </Button>
        </Link>
      </header>

      {/* Yesterday / Today / Tomorrow Selector (Reference Image 2 lime highlight) */}
      <div className="grid grid-cols-3 gap-2 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
        {DAY_OPTIONS.map((opt) => {
          const active = dayOffset === opt.offset;
          return (
            <button
              key={opt.offset}
              type="button"
              onClick={() => setDayOffset(opt.offset)}
              className={`rounded-[16px] py-2.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                active
                  ? "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_0_20px_rgba(200,241,105,0.2)]"
                  : "text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* 2x2 Macro Summary Grid (Directly inspired by Reference Image 2) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[22px] bg-[var(--accent-lime)] p-4 text-[var(--accent-lime-ink)] shadow-[0_0_30px_rgba(200,241,105,0.16)]">
          <p className="text-xs font-semibold opacity-75">Kcal</p>
          <p className="num-tabular mt-2 text-2xl font-extrabold tracking-[-0.03em]">
            {formatNumber(totals.calories)}
            <span className="ml-1 text-sm font-semibold opacity-65">
              / {formatNumber(profile.calorieGoal)}
            </span>
          </p>
        </div>

        <MacroTile
          label="Protein"
          value={totals.proteinG}
          goal={profile.proteinGoalG}
          color="var(--macro-protein)"
        />
        <MacroTile
          label="Fats"
          value={totals.fatG}
          goal={profile.fatGoalG}
          color="var(--macro-fat)"
        />
        <MacroTile
          label="Carbs"
          value={totals.carbsG}
          goal={profile.carbsGoalG}
          color="var(--macro-carbs)"
        />
      </div>

      {/* Meal Filter Pills */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedMeal("all")}
          className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
            selectedMeal === "all"
              ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          All meals
        </button>
        {MEAL_SECTIONS.map((meta) => (
          <button
            key={meta.id}
            type="button"
            onClick={() => setSelectedMeal(meta.id)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              selectedMeal === meta.id
                ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {meta.shortLabel}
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
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Sign in to view your meals
          </h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
            Your logged breakfasts, lunches, snacks, and dinners are stored privately in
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
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {visibleSections.map((meta) => {
            const items = meals.filter((m) => m.mealType === meta.id);
            const sum = sumMealMacros(items);
            const rdiPct = calcPercent(sum.calories, profile.calorieGoal);

            return (
              <Card key={meta.id} className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {meta.label}
                      </h2>
                      <Badge variant={items.length > 0 ? "lime" : "muted"} className="num-tabular">
                        {formatNumber(sum.calories)} kcal
                      </Badge>
                    </div>
                    <p className="num-tabular mt-1 text-[11px] text-[var(--text-muted)]">
                      {items.length > 0
                        ? `RDI ${rdiPct}% · P ${roundMacro(sum.proteinG)}g · C ${roundMacro(sum.carbsG)}g · F ${roundMacro(sum.fatG)}g`
                        : meta.timeHint}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openAddDialog(meta.id)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>

                {items.length === 0 ? (
                  <div className="px-5 py-6 text-center">
                    <p className="text-xs text-[var(--text-muted)]">
                      No food logged for {meta.label.toLowerCase()} yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {items.map((item) => {
                      const itemRdi = calcPercent(item.calories, profile.calorieGoal);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openEditDialog(item)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03] cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {item.name}
                              </p>
                              <span className="shrink-0 text-xs font-medium text-[var(--text-secondary)]">
                                {item.servingSize}
                              </span>
                            </div>
                            <div className="num-tabular mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                              <span className="font-medium text-[var(--text-secondary)]">
                                RDI {itemRdi}% · {formatNumber(item.calories)} kcal
                              </span>
                              <span>P {roundMacro(item.proteinG)}g</span>
                              <span>C {roundMacro(item.carbsG)}g</span>
                              <span>F {roundMacro(item.fatG)}g</span>
                            </div>
                          </div>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)]">
                            <Pencil className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <MealItemDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultDateKey={activeDateKey}
        defaultMealType={dialogMealType}
        editingItem={editingItem}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
}

function MacroTile({
  label,
  value,
  goal,
  color,
}: {
  label: string;
  value: number;
  goal: number;
  color: string;
}) {
  return (
    <div className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: color }}
        />
      </div>
      <p className="num-tabular mt-2 text-2xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
        {roundMacro(value)}g
        <span className="ml-1 text-sm font-medium text-[var(--text-muted)]">
          / {goal}g
        </span>
      </p>
    </div>
  );
}
