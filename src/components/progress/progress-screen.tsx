"use client";

import * as React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { Plus, Scale, TrendingUp, Dumbbell, CheckSquare, Loader2, LogIn } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { getDailyMetricsInRange, addWeightLog } from "@/lib/firebase/firestore";
import { getFoodLogsInRange } from "@/lib/firebase/food-logs";
import type { FoodLogDocument } from "@/lib/nutrition/schemas";
import {
  HABIT_DEFINITIONS,
  type DailyMetrics,
  type ProgressRange,
} from "@/lib/types";
import {
  formatKolkataCompactDate,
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

const RANGE_OPTIONS: { id: ProgressRange; label: string; days: number }[] = [
  { id: "week", label: "Weekly", days: 7 },
  { id: "month", label: "Monthly", days: 30 },
  { id: "year", label: "Yearly", days: 365 },
];

export function ProgressScreen() {
  const { user, profile, todayKey, weightLogs, refreshTodayData } = useAuth();
  const [range, setRange] = React.useState<ProgressRange>("week");
  const [logs, setLogs] = React.useState<FoodLogDocument[]>([]);
  const [metricsList, setMetricsList] = React.useState<DailyMetrics[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [weightDialogOpen, setWeightDialogOpen] = React.useState(false);
  const [newWeight, setNewWeight] = React.useState("");
  const [newWeightNote, setNewWeightNote] = React.useState("");
  const [savingWeight, setSavingWeight] = React.useState(false);

  const activeRange = RANGE_OPTIONS.find((r) => r.id === range) || RANGE_OPTIONS[0];
  const startKey = React.useMemo(
    () => offsetKolkataDateKey(todayKey, -(activeRange.days - 1)),
    [todayKey, activeRange.days]
  );

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) {
        setLogs([]);
        setMetricsList([]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [rangeLogs, rangeMetrics] = await Promise.all([
          getFoodLogsInRange(user.uid, startKey, todayKey),
          getDailyMetricsInRange(user.uid, startKey, todayKey),
        ]);
        if (!cancelled) {
          setLogs(rangeLogs);
          setMetricsList(rangeMetrics);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load progress data."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user, startKey, todayKey]);

  // Weight chart series filtered by active range
  const weightSeries = React.useMemo(() => {
    return weightLogs
      .filter((w) => w.dateKey >= startKey && w.dateKey <= todayKey)
      .map((w) => ({
        dateKey: w.dateKey,
        label: formatKolkataCompactDate(w.dateKey),
        weight: w.weightKg,
      }));
  }, [weightLogs, startKey, todayKey]);

  const latestWeight = weightLogs[weightLogs.length - 1]?.weightKg ?? profile.weightKg;
  const weightDelta =
    weightSeries.length >= 2
      ? roundMacro(
          weightSeries[weightSeries.length - 1].weight - weightSeries[0].weight
        )
      : null;

  // Daily nutrition aggregation from users/{uid}/foodLogs
  const nutritionSeries = React.useMemo(() => {
    const byDate = new Map<string, { calories: number; protein: number; carbs: number; fat: number }>();
    for (const log of logs) {
      const current = byDate.get(log.dateKey) || { calories: 0, protein: 0, carbs: 0, fat: 0 };
      current.calories += Number(log.totalCalories) || 0;
      current.protein += Number(log.totalProtein) || 0;
      current.carbs += Number(log.totalCarbs) || 0;
      current.fat += Number(log.totalFat) || 0;
      byDate.set(log.dateKey, current);
    }

    if (range === "year") {
      // Group into months for yearly readability
      const byMonth = new Map<string, { calories: number; protein: number; days: Set<string> }>();
      for (const [dateKey, v] of byDate.entries()) {
        const month = dateKey.slice(0, 7);
        const cur = byMonth.get(month) || { calories: 0, protein: 0, days: new Set<string>() };
        cur.calories += v.calories;
        cur.protein += v.protein;
        cur.days.add(dateKey);
        byMonth.set(month, cur);
      }
      return Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => {
          const d = Math.max(1, v.days.size);
          return {
            label: month.slice(5),
            calories: Math.round(v.calories / d),
            protein: Math.round(v.protein / d),
          };
        });
    }

    const keys = getKolkataDateRangeKeys(todayKey, range === "week" ? 7 : 30);
    return keys.map((k) => {
      const v = byDate.get(k) || { calories: 0, protein: 0, carbs: 0, fat: 0 };
      return {
        label: range === "week" ? formatKolkataCompactDate(k) : k.slice(8),
        calories: Math.round(v.calories),
        protein: Math.round(v.protein),
      };
    });
  }, [logs, range, todayKey]);

  const loggedDays = nutritionSeries.filter((d) => d.calories > 0);
  const avgCalories = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.calories, 0) / loggedDays.length)
    : 0;
  const avgProtein = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + d.protein, 0) / loggedDays.length)
    : 0;
  const proteinHitDays = loggedDays.filter(
    (d) => d.protein >= profile.proteinGoalG
  ).length;
  const proteinConsistencyPct = loggedDays.length
    ? Math.round((proteinHitDays / loggedDays.length) * 100)
    : 0;

  // Weekly habit completion breakdown
  const habitStats = React.useMemo(() => {
    const trackedCount = metricsList.length;
    return HABIT_DEFINITIONS.map((def) => {
      const hits = metricsList.filter((m) => m.habits[def.key]).length;
      const pct = trackedCount > 0 ? Math.round((hits / trackedCount) * 100) : 0;
      return { ...def, hits, trackedCount, pct };
    });
  }, [metricsList]);

  async function handleSaveWeight(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const numeric = Number(newWeight);
    if (!numeric || numeric < 20 || numeric > 400) return;
    setSavingWeight(true);
    try {
      await addWeightLog(user.uid, todayKey, numeric, newWeightNote);
      await refreshTodayData();
      setNewWeight("");
      setNewWeightNote("");
      setWeightDialogOpen(false);
    } finally {
      setSavingWeight(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
            Trends & consistency
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
            Progress
          </h1>
        </div>

        <Button
          variant="lime"
          size="sm"
          className="h-10 px-4 text-[13px]"
          disabled={!user}
          onClick={() => {
            setNewWeight(latestWeight ? String(latestWeight) : "");
            setWeightDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Log Weight
        </Button>
      </header>

      {/* Weekly / Monthly / Yearly Selector */}
      <div className="grid grid-cols-3 gap-2 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
        {RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setRange(opt.id)}
            className={`rounded-[16px] py-2.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
              range === opt.id
                ? "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_0_20px_rgba(200,241,105,0.2)]"
                : "text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]"
            }`}
          >
            {opt.label}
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
            <TrendingUp className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Sign in to view your progress trends
          </h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--text-secondary)]">
            Charts populate directly from your logged weights, meals, and daily habits in
            Firestore. No sample data is shown.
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
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : (
        <>
          {/* Weight Progress Chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[var(--accent-lime)]" />
                Weight Progress
              </CardTitle>
              {weightDelta !== null && (
                <Badge variant="lime" className="num-tabular">
                  {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                </Badge>
              )}
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="num-tabular text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                    {latestWeight !== null ? latestWeight.toFixed(1) : "—"}
                  </span>
                  <span className="ml-1.5 text-sm text-[var(--text-muted)]">kg</span>
                </div>
                {profile.targetWeightKg && (
                  <p className="num-tabular text-xs text-[var(--text-secondary)]">
                    Target: {profile.targetWeightKg.toFixed(1)} kg
                  </p>
                )}
              </div>

              {weightSeries.length < 1 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] text-center">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    No weight entries in this {activeRange.label.toLowerCase()} window
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setWeightDialogOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log first weight
                  </Button>
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weightSeries} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#6f776c", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={["auto", "auto"]}
                        tick={{ fill: "#6f776c", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#141714",
                          border: "1px solid rgba(255,255,255,0.1)",
                          borderRadius: 14,
                          fontSize: 12,
                          color: "#f4f6f2",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        name="Weight (kg)"
                        stroke="#c8f169"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: "#c8f169", stroke: "#080908", strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: "#d8ff78" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Nutrition Trends + Protein Consistency */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Nutrition Trends</CardTitle>
                <span className="num-tabular text-xs text-[var(--text-secondary)]">
                  Avg {formatNumber(avgCalories)} kcal/day
                </span>
              </CardHeader>
              <CardContent>
                {loggedDays.length === 0 ? (
                  <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-white/10 text-xs text-[var(--text-muted)]">
                    Log meals to unlock calorie trends
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={nutritionSeries}
                        margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "#6f776c", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: "#6f776c", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          contentStyle={{
                            backgroundColor: "#141714",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: 14,
                            fontSize: 12,
                            color: "#f4f6f2",
                          }}
                        />
                        <ReferenceLine
                          y={profile.calorieGoal}
                          stroke="rgba(200,241,105,0.45)"
                          strokeDasharray="4 4"
                        />
                        <Bar
                          dataKey="calories"
                          name="Calories"
                          fill="#c8f169"
                          radius={[8, 8, 2, 2]}
                          maxBarSize={28}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[var(--macro-protein)]" />
                  Protein Consistency
                </CardTitle>
                <Badge variant="default" className="num-tabular">
                  {proteinConsistencyPct}% on target
                </Badge>
              </CardHeader>
              <CardContent>
                <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span className="num-tabular">Avg {avgProtein}g / day</span>
                  <span className="num-tabular">Goal {profile.proteinGoalG}g</span>
                </div>
                {loggedDays.length === 0 ? (
                  <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-white/10 text-xs text-[var(--text-muted)]">
                    Log meals to track protein consistency
                  </div>
                ) : (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={nutritionSeries}
                        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "#6f776c", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: "#6f776c", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          contentStyle={{
                            backgroundColor: "#141714",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: 14,
                            fontSize: 12,
                            color: "#f4f6f2",
                          }}
                        />
                        <ReferenceLine
                          y={profile.proteinGoalG}
                          stroke="rgba(103,197,255,0.55)"
                          strokeDasharray="4 4"
                        />
                        <Bar
                          dataKey="protein"
                          name="Protein (g)"
                          fill="#67c5ff"
                          radius={[8, 8, 2, 2]}
                          maxBarSize={28}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Weekly Habit Completion */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[var(--accent-lime)]" />
                Habit Completion
              </CardTitle>
              <span className="text-xs text-[var(--text-muted)]">
                {metricsList.length} tracked {metricsList.length === 1 ? "day" : "days"}
              </span>
            </CardHeader>
            <CardContent className="space-y-3.5 pt-2">
              {habitStats.map((h) => (
                <div key={h.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">{h.label}</span>
                    <span className="num-tabular text-[var(--text-secondary)]">
                      {h.hits}/{h.trackedCount} days ·{" "}
                      <span className="font-semibold text-[var(--accent-lime)]">
                        {h.pct}%
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-lime)] transition-all duration-500"
                      style={{ width: `${h.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}

      {/* Quick Log Weight Dialog */}
      <Dialog open={weightDialogOpen} onOpenChange={setWeightDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log today&apos;s weight</DialogTitle>
            <DialogDescription>
              Saved privately to your weight history for {formatKolkataCompactDate(todayKey)}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveWeight} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="weight-input">Weight (kg)</Label>
              <Input
                id="weight-input"
                type="number"
                min={20}
                max={400}
                step="0.1"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                placeholder="e.g. 68.5"
                className="num-tabular text-lg font-semibold"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weight-note">Note (optional)</Label>
              <Input
                id="weight-note"
                value={newWeightNote}
                onChange={(e) => setNewWeightNote(e.target.value)}
                placeholder="Morning fasted check-in"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setWeightDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="lime" size="sm" disabled={savingWeight}>
                {savingWeight && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save weight
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
