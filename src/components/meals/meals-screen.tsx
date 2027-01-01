"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  UtensilsCrossed,
  LogIn,
  CalendarDays,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  deleteFoodLog,
  getFoodLogsByDate,
  sumFoodLogs,
  updateFoodLog,
} from "@/lib/firebase/food-logs";
import type { FoodLogDocument, FoodLogItem } from "@/lib/nutrition/schemas";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import { MEAL_SECTIONS, type MealType } from "@/lib/types";
import { formatKolkataDisplayDate, offsetKolkataDateKey } from "@/lib/date";
import { formatNumber, roundMacro } from "@/lib/utils";
import { Card } from "@/components/ui/card";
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

export function MealsScreen() {
  const searchParams = useSearchParams();
  const initialMealParam = searchParams.get("meal") as MealType | null;
  const { user, profile, todayKey, refreshTodayData } = useAuth();

  const [activeDateKey, setActiveDateKey] = React.useState(todayKey);
  const [selectedMeal, setSelectedMeal] = React.useState<MealType | "all">(
    initialMealParam && MEAL_SECTIONS.some((m) => m.id === initialMealParam)
      ? initialMealParam
      : "all"
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [logs, setLogs] = React.useState<FoodLogDocument[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [editingLog, setEditingLog] = React.useState<FoodLogDocument | null>(null);
  const [deletingLog, setDeletingLog] = React.useState<FoodLogDocument | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  const reload = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const items = await getFoodLogsByDate(user.uid, activeDateKey);
      setLogs(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load food history.");
    } finally {
      setLoading(false);
    }
  }, [user, activeDateKey]);

  React.useEffect(() => {
    let cancelled = false;
    if (!user) return;
    getFoodLogsByDate(user.uid, activeDateKey)
      .then((items) => {
        if (!cancelled) {
          setLogs(items);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load food history.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeDateKey]);

  const yesterdayKey = offsetKolkataDateKey(todayKey, -1);
  const tomorrowKey = offsetKolkataDateKey(todayKey, 1);

  const dayTotals = React.useMemo(() => sumFoodLogs(logs), [logs]);

  const filteredLogs = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (selectedMeal !== "all" && log.mealType !== selectedMeal) return false;
      if (!q) return true;
      if (log.description.toLowerCase().includes(q)) return true;
      return log.items.some((item) => item.foodName.toLowerCase().includes(q));
    });
  }, [logs, selectedMeal, searchQuery]);

  const visibleSections = React.useMemo(
    () =>
      selectedMeal === "all"
        ? MEAL_SECTIONS
        : MEAL_SECTIONS.filter((s) => s.id === selectedMeal),
    [selectedMeal]
  );

  async function handleConfirmDelete() {
    if (!user || !deletingLog) return;
    setDeleteBusy(true);
    try {
      await deleteFoodLog(user.uid, deletingLog.id);
      setDeletingLog(null);
      await reload();
      if (activeDateKey === todayKey) {
        await refreshTodayData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete food log.");
    } finally {
      setDeleteBusy(false);
    }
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
            Meals &amp; History
          </h1>
        </div>

        <Link href={`/log?date=${activeDateKey}`}>
          <Button variant="lime" size="sm" className="h-10 px-4 text-[13px]">
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Log Food
          </Button>
        </Link>
      </header>

      {/* Date Selector: Yesterday / Today / Tomorrow + Calendar picker */}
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
          aria-label="Pick date"
          className="h-12 w-[160px] rounded-[20px] text-xs"
        />
      </div>

      {/* 2x2 Macro Summary Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[22px] bg-[var(--accent-lime)] p-4 text-[var(--accent-lime-ink)] shadow-[0_0_30px_rgba(200,241,105,0.16)]">
          <p className="text-xs font-semibold opacity-75">Kcal</p>
          <p className="num-tabular mt-2 text-2xl font-extrabold tracking-[-0.03em]">
            {formatNumber(dayTotals.calories)}
            <span className="ml-1 text-sm font-semibold opacity-65">
              / {formatNumber(profile.calorieGoal)}
            </span>
          </p>
        </div>
        <MacroTile
          label="Protein"
          value={dayTotals.protein}
          goal={profile.proteinGoalG}
          color="var(--macro-protein)"
        />
        <MacroTile
          label="Fats"
          value={dayTotals.fat}
          goal={profile.fatGoalG}
          color="var(--macro-fat)"
        />
        <MacroTile
          label="Carbs"
          value={dayTotals.carbs}
          goal={profile.carbsGoalG}
          color="var(--macro-carbs)"
        />
      </div>

      {/* Search + Meal Filter Pills */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            All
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

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search food history..."
            className="h-10 rounded-full pl-9 text-xs"
          />
        </div>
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
            Sign in to view your food history
          </h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
            Your confirmed meal logs persist privately in Cloud Firestore under your account.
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
            const sectionLogs = filteredLogs.filter((l) => l.mealType === meta.id);
            const sum = sumFoodLogs(sectionLogs);

            return (
              <Card key={meta.id} className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {meta.label}
                      </h2>
                      <Badge
                        variant={sectionLogs.length > 0 ? "lime" : "muted"}
                        className="num-tabular"
                      >
                        {formatNumber(sum.calories)} kcal
                      </Badge>
                    </div>
                    <p className="num-tabular mt-1 text-[11px] text-[var(--text-muted)]">
                      {sectionLogs.length > 0
                        ? `P ${roundMacro(sum.protein)}g · C ${roundMacro(sum.carbs)}g · F ${roundMacro(sum.fat)}g · Fibre ${roundMacro(sum.fibre)}g`
                        : meta.timeHint}
                    </p>
                  </div>

                  <Link href={`/log?meal=${meta.id}&date=${activeDateKey}`}>
                    <Button variant="outline" size="sm">
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </Link>
                </div>

                {sectionLogs.length === 0 ? (
                  <div className="px-5 py-6 text-center text-xs text-[var(--text-muted)]">
                    No food logged for {meta.label.toLowerCase()} on this date.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {sectionLogs.map((log) => (
                      <div key={log.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-[var(--text-primary)]">
                                {log.description || log.items.map((i) => i.foodName).join(", ")}
                              </p>
                              <Badge variant="muted">{log.nutritionStatus}</Badge>
                            </div>
                            <p className="num-tabular text-[11px] text-[var(--text-secondary)]">
                              {formatNumber(log.totalCalories)} kcal · P{" "}
                              {roundMacro(log.totalProtein)}g · C{" "}
                              {roundMacro(log.totalCarbs)}g · F{" "}
                              {roundMacro(log.totalFat)}g · Fibre{" "}
                              {roundMacro(log.totalFibre)}g
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingLog(log)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent-lime)] cursor-pointer"
                              aria-label="Edit log"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingLog(log)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#ff6b6b]/40 hover:text-[#ff8787] cursor-pointer"
                              aria-label="Delete log"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {log.items.map((item, idx) => (
                            <span
                              key={`${log.id}-item-${idx}`}
                              className="num-tabular rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                            >
                              {item.quantity} {item.unit} {item.foodName} ·{" "}
                              {formatNumber(item.calories)} kcal
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Edit Food Log Dialog */}
      <EditFoodLogDialog
        log={editingLog}
        onClose={() => setEditingLog(null)}
        onSave={async (updated) => {
          if (!user || !editingLog) return;
          await updateFoodLog(user.uid, editingLog.id, updated);
          setEditingLog(null);
          await reload();
          if (activeDateKey === todayKey) {
            await refreshTodayData();
          }
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingLog)}
        onOpenChange={(open) => {
          if (!open) setDeletingLog(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete food log?</DialogTitle>
            <DialogDescription>
              This removes the entry from Firestore and recalculates your daily nutrition
              totals immediately.
            </DialogDescription>
          </DialogHeader>
          <p className="mb-4 text-xs text-[var(--text-secondary)]">
            {deletingLog?.description ||
              deletingLog?.items.map((i) => i.foodName).join(", ")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeletingLog(null)}
              disabled={deleteBusy}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmDelete}
              disabled={deleteBusy}
            >
              {deleteBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete log
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditFoodLogDialog({
  log,
  onClose,
  onSave,
}: {
  log: FoodLogDocument | null;
  onClose: () => void;
  onSave: (updates: { mealType: MealType; items: FoodLogItem[] }) => Promise<void>;
}) {
  return (
    <Dialog
      open={Boolean(log)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit food log</DialogTitle>
          <DialogDescription>
            Adjust items, quantities, or nutrition values. Totals recalculate on save.
          </DialogDescription>
        </DialogHeader>
        {log && (
          <EditFoodLogForm key={log.id} log={log} onClose={onClose} onSave={onSave} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditFoodLogForm({
  log,
  onClose,
  onSave,
}: {
  log: FoodLogDocument;
  onClose: () => void;
  onSave: (updates: { mealType: MealType; items: FoodLogItem[] }) => Promise<void>;
}) {
  const [mealType, setMealType] = React.useState<MealType>(log.mealType);
  const [items, setItems] = React.useState<FoodLogItem[]>(
    log.items.map((item) => ({ ...item }))
  );
  const [saving, setSaving] = React.useState(false);

  const totals = React.useMemo(() => computeLogTotals(items), [items]);

  function updateItem(idx: number, patch: Partial<FoodLogItem>) {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch, verificationStatus: "manual" } : item))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ mealType, items });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {MEAL_SECTIONS.map((meta) => (
          <button
            key={meta.id}
            type="button"
            onClick={() => setMealType(meta.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              mealType === meta.id
                ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
            }`}
          >
            {meta.shortLabel}
          </button>
        ))}
      </div>

      <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-6 gap-2">
              <div className="col-span-3 space-y-1">
                <Label className="text-[10px]">Name</Label>
                <Input
                  value={item.foodName}
                  onChange={(e) => updateItem(idx, { foodName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="col-span-1 space-y-1">
                <Label className="text-[10px]">Qty</Label>
                <Input
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={item.quantity}
                  onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) || 0.1 })}
                  className="h-9 text-xs num-tabular"
                />
              </div>
              <div className="col-span-2 space-y-1">
                <Label className="text-[10px]">Unit</Label>
                <Input
                  value={item.unit}
                  onChange={(e) => updateItem(idx, { unit: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {(
                [
                  ["calories", "Kcal"],
                  ["protein", "P (g)"],
                  ["carbs", "C (g)"],
                  ["fat", "F (g)"],
                  ["fibre", "Fibre"],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="space-y-1">
                  <Label className="text-[10px]">{label}</Label>
                  <Input
                    type="number"
                    min={0}
                    step={field === "calories" ? "1" : "0.1"}
                    value={item[field]}
                    onChange={(e) =>
                      updateItem(idx, { [field]: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="h-8 text-xs num-tabular px-2"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
        <span className="num-tabular text-xs font-semibold text-[var(--accent-lime)]">
          Total: {formatNumber(totals.totalCalories)} kcal · P {roundMacro(totals.totalProtein)}g
          · C {roundMacro(totals.totalCarbs)}g · F {roundMacro(totals.totalFat)}g
        </span>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="lime" size="sm" disabled={saving}>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save changes
          </Button>
        </div>
      </div>
    </form>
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
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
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
