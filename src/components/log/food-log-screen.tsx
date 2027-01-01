"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Type,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  LogIn,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { addMealLog } from "@/lib/firebase/firestore";
import { MEAL_SECTIONS, type MealType } from "@/lib/types";
import { formatDisplayDate, getOffsetDateKey } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function FoodLogScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, todayKey, refreshTodayData } = useAuth();

  const initialMeal = searchParams.get("meal") as MealType | null;
  const initialDate = searchParams.get("date");

  const [dateKey, setDateKey] = React.useState(initialDate || todayKey);
  const [mealType, setMealType] = React.useState<MealType>(
    initialMeal && MEAL_SECTIONS.some((m) => m.id === initialMeal)
      ? initialMeal
      : "lunch"
  );
  const [rawText, setRawText] = React.useState("");
  const [name, setName] = React.useState("");
  const [servingSize, setServingSize] = React.useState("");
  const [calories, setCalories] = React.useState("");
  const [proteinG, setProteinG] = React.useState("");
  const [carbsG, setCarbsG] = React.useState("");
  const [fatG, setFatG] = React.useState("");
  const [fiberG, setFiberG] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

  const dateChoices = React.useMemo(
    () => [
      { key: getOffsetDateKey(todayKey, -1), label: "Yesterday" },
      { key: todayKey, label: "Today" },
      { key: getOffsetDateKey(todayKey, 1), label: "Tomorrow" },
    ],
    [todayKey]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setError("Please sign in to save food logs.");
      return;
    }
    const resolvedName = name.trim() || rawText.trim().slice(0, 80);
    if (!resolvedName) {
      setError("Enter a food description or item name.");
      return;
    }

    setError(null);
    setSavedNotice(null);
    setSubmitting(true);
    try {
      await addMealLog(user.uid, {
        dateKey,
        mealType,
        name: resolvedName,
        servingSize: servingSize.trim() || "1 serving",
        calories: Math.max(0, Number(calories) || 0),
        proteinG: Math.max(0, Number(proteinG) || 0),
        carbsG: Math.max(0, Number(carbsG) || 0),
        fatG: Math.max(0, Number(fatG) || 0),
        fiberG: Math.max(0, Number(fiberG) || 0),
        rawText: rawText.trim(),
        notes: "",
        source: "text",
      });
      await refreshTodayData();
      setSavedNotice(`Saved "${resolvedName}" to ${formatDisplayDate(dateKey)}.`);
      setRawText("");
      setName("");
      setServingSize("");
      setCalories("");
      setProteinG("");
      setCarbsG("");
      setFatG("");
      setFiberG("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save food log.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => router.back()}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
              Add Food
            </h1>
            <Badge variant="lime">
              <Type className="h-3 w-3" /> Text Only
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Describe your vegetarian meal in plain text and record its nutrition.
          </p>
        </div>
      </header>

      {/* Honest Phase 2 Gemini Preview Notice */}
      <Card className="border-[var(--border-strong)] bg-[var(--accent-lime-muted)]/60 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              Manual text logging active (Phase 1)
            </p>
            <p className="text-[var(--text-secondary)]">
              Automatic Gemini macro estimation from freeform text will be enabled in Phase 2.
              Camera and voice logging are intentionally excluded.
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Day selector */}
            <div className="space-y-2">
              <Label>Date</Label>
              <div className="grid grid-cols-3 gap-2">
                {dateChoices.map((choice) => (
                  <button
                    key={choice.key}
                    type="button"
                    onClick={() => setDateKey(choice.key)}
                    className={`rounded-2xl border py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      dateKey === choice.key
                        ? "border-[var(--border-strong)] bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Meal selector */}
            <div className="space-y-2">
              <Label>Meal</Label>
              <div className="flex flex-wrap gap-2">
                {MEAL_SECTIONS.map((meta) => (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => setMealType(meta.id)}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      mealType === meta.id
                        ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {meta.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Freeform Text Input */}
            <div className="space-y-2">
              <Label htmlFor="meal-text">Describe what you ate</Label>
              <Textarea
                id="meal-text"
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Example: 2 moong dal chillas with 100g low-fat paneer filling and mint chutney"
                className="min-h-[104px] text-[15px] leading-relaxed"
              />
            </div>

            {/* Structured Nutrition Fields */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Nutrition details
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="log-name">Display name (optional)</Label>
                  <Input
                    id="log-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Defaults to your text description"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-serving">Serving size</Label>
                  <Input
                    id="log-serving"
                    value={servingSize}
                    onChange={(e) => setServingSize(e.target.value)}
                    placeholder="1 plate / 200g"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="space-y-1.5">
                  <Label htmlFor="log-kcal">Calories</Label>
                  <Input
                    id="log-kcal"
                    type="number"
                    min={0}
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                    placeholder="kcal"
                    className="num-tabular"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-p">Protein (g)</Label>
                  <Input
                    id="log-p"
                    type="number"
                    min={0}
                    step="0.1"
                    value={proteinG}
                    onChange={(e) => setProteinG(e.target.value)}
                    placeholder="g"
                    className="num-tabular"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-c">Carbs (g)</Label>
                  <Input
                    id="log-c"
                    type="number"
                    min={0}
                    step="0.1"
                    value={carbsG}
                    onChange={(e) => setCarbsG(e.target.value)}
                    placeholder="g"
                    className="num-tabular"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-f">Fat (g)</Label>
                  <Input
                    id="log-f"
                    type="number"
                    min={0}
                    step="0.1"
                    value={fatG}
                    onChange={(e) => setFatG(e.target.value)}
                    placeholder="g"
                    className="num-tabular"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="log-fib">Fiber (g)</Label>
                  <Input
                    id="log-fib"
                    type="number"
                    min={0}
                    step="0.1"
                    value={fiberG}
                    onChange={(e) => setFiberG(e.target.value)}
                    placeholder="g"
                    className="num-tabular"
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-3 text-xs text-[#ff9b9b]">
                {error}
              </div>
            )}

            {savedNotice && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-lime-muted)] px-4 py-3 text-xs text-[var(--accent-lime)]">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {savedNotice}
                </span>
                <Link
                  href="/meals"
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  View meals
                </Link>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {!user ? (
                <Link href="/login">
                  <Button type="button" variant="secondary">
                    <LogIn className="h-4 w-4" />
                    Sign in to log food
                  </Button>
                </Link>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  Saves privately to your Firestore account
                </span>
              )}

              <Button
                type="submit"
                variant="lime"
                size="lg"
                disabled={submitting || !user}
                className="min-w-[168px]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save food log"
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
