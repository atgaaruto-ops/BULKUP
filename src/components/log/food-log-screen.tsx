"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  LogIn,
  Plus,
  Trash2,
  AlertTriangle,
  RotateCcw,
  Type,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { createFoodLog } from "@/lib/firebase/food-logs";
import { updatePlannedMealTask } from "@/lib/firebase/planner";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import type {
  ConfirmationItemDraft,
  FoodLogItem,
  ParseFoodResponse,
} from "@/lib/nutrition/schemas";
import { MEAL_SECTIONS, type MealType } from "@/lib/types";
import { formatKolkataDisplayDate, offsetKolkataDateKey } from "@/lib/date";
import { formatNumber, roundMacro } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const EXAMPLE_INPUTS = [
  "2 rotis, one bowl dal and one glass milk",
  "2 slices bread with 2 tablespoons peanut butter",
  "One banana and 250 ml milk",
  "One plate vegetable pulao with curd",
  "One cup chai with sugar",
];

function makeBlankItem(): ConfirmationItemDraft {
  return {
    draftId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    foodName: "",
    quantity: 1,
    unit: "serving",
    estimatedWeightGrams: null,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fibre: 0,
    nutritionSource: "Manual entry",
    verificationStatus: "manual",
    confidence: "high",
    matchedCatalogId: null,
    needsQuantityInput: false,
    isMatched: false,
  };
}

export function FoodLogScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, todayKey, refreshTodayData } = useAuth();

  const initialMeal = searchParams.get("meal") as MealType | null;
  const initialDate = searchParams.get("date");
  const planTaskId = searchParams.get("planTaskId");
  const planDate = searchParams.get("planDate");
  const prefillText = searchParams.get("prefill");

  const [dateKey, setDateKey] = React.useState(initialDate || todayKey);
  const [mealType, setMealType] = React.useState<MealType>(
    initialMeal && MEAL_SECTIONS.some((m) => m.id === initialMeal)
      ? initialMeal
      : "lunch"
  );
  const [description, setDescription] = React.useState(prefillText || "");

  // Parsing / confirmation flow
  const [parsing, setParsing] = React.useState(false);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [draftItems, setDraftItems] = React.useState<ConfirmationItemDraft[] | null>(null);
  const [clarifications, setClarifications] = React.useState<string[]>([]);
  const [parsedModel, setParsedModel] = React.useState<string | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

  const dateChoices = React.useMemo(
    () => [
      { key: offsetKolkataDateKey(todayKey, -1), label: "Yesterday" },
      { key: todayKey, label: "Today" },
      { key: offsetKolkataDateKey(todayKey, 1), label: "Tomorrow" },
    ],
    [todayKey]
  );

  const liveTotals = React.useMemo(() => {
    if (!draftItems || draftItems.length === 0) {
      return {
        totalCalories: 0,
        totalProtein: 0,
        totalCarbs: 0,
        totalFat: 0,
        totalFibre: 0,
        nutritionStatus: "needs_review" as const,
      };
    }
    return computeLogTotals(draftItems);
  }, [draftItems]);

  async function handleParse(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!description.trim()) {
      setParseError("Enter what you ate first.");
      return;
    }
    setParseError(null);
    setSaveError(null);
    setSavedNotice(null);
    setParsing(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (user) {
        const token = await user.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch("/api/ai/parse-food", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: description.trim(),
          mealTypeHint: mealType,
          dateKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not parse food description.");
      }

      const parsed = data as ParseFoodResponse;
      setMealType(parsed.mealType);
      setDraftItems(parsed.items);
      setClarifications(parsed.clarificationQuestions || []);
      setParsedModel(parsed.model);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Unable to parse food text right now. You can add items manually."
      );
    } finally {
      setParsing(false);
    }
  }

  function handleStartManual() {
    setParseError(null);
    setSaveError(null);
    setSavedNotice(null);
    setClarifications([]);
    setParsedModel(null);
    setDraftItems([
      {
        ...makeBlankItem(),
        foodName: description.trim().slice(0, 80),
      },
    ]);
  }

  function updateDraftItem(
    draftId: string,
    patch: Partial<ConfirmationItemDraft>
  ) {
    setDraftItems((prev) =>
      prev
        ? prev.map((item) => {
            if (item.draftId !== draftId) return item;
            const next = { ...item, ...patch };
            // Mark manually edited nutrition transparently
            if (
              patch.calories !== undefined ||
              patch.protein !== undefined ||
              patch.carbs !== undefined ||
              patch.fat !== undefined ||
              patch.fibre !== undefined
            ) {
              next.verificationStatus = "manual";
              next.nutritionSource = "User verified / edited";
            }
            if (patch.quantity !== undefined && patch.quantity > 0) {
              next.needsQuantityInput = false;
            }
            return next;
          })
        : null
    );
  }

  function removeDraftItem(draftId: string) {
    setDraftItems((prev) => (prev ? prev.filter((i) => i.draftId !== draftId) : null));
  }

  function addDraftItem() {
    setDraftItems((prev) => (prev ? [...prev, makeBlankItem()] : [makeBlankItem()]));
  }

  function resetDraft() {
    setDraftItems(null);
    setClarifications([]);
    setParsedModel(null);
    setSaveError(null);
  }

  async function handleConfirmSave() {
    if (!user) {
      setSaveError("Sign in to save your confirmed food log.");
      return;
    }
    if (!draftItems || draftItems.length === 0) {
      setSaveError("Add at least one food item before saving.");
      return;
    }

    const sanitizedItems: FoodLogItem[] = [];
    for (const item of draftItems) {
      if (!item.foodName.trim()) {
        setSaveError("Every item needs a food name.");
        return;
      }
      if (!item.quantity || item.quantity <= 0) {
        setSaveError(`Enter a valid quantity for "${item.foodName}".`);
        return;
      }
      sanitizedItems.push({
        foodName: item.foodName.trim(),
        quantity: Number(item.quantity),
        unit: item.unit.trim() || "serving",
        estimatedWeightGrams: item.estimatedWeightGrams,
        calories: Math.max(0, Number(item.calories) || 0),
        protein: Math.max(0, Number(item.protein) || 0),
        carbs: Math.max(0, Number(item.carbs) || 0),
        fat: Math.max(0, Number(item.fat) || 0),
        fibre: Math.max(0, Number(item.fibre) || 0),
        nutritionSource: item.nutritionSource,
        sourceReference: item.sourceReference,
        verificationStatus: item.verificationStatus,
        confidence: item.confidence,
        matchedCatalogId: item.matchedCatalogId ?? null,
        preparationMethod: item.preparationMethod ?? null,
        notes: item.notes ?? null,
      });
    }

    setSaving(true);
    setSaveError(null);
    try {
      const savedLog = await createFoodLog(user.uid, {
        mealType,
        description: description.trim() || sanitizedItems.map((i) => i.foodName).join(", "),
        dateKey,
        items: sanitizedItems,
      });
      if (planTaskId && planDate) {
        await updatePlannedMealTask(user.uid, planDate, planTaskId, {
          status: "completed",
          linkedFoodLogId: savedLog.id,
        });
      }
      await refreshTodayData();
      setSavedNotice(
        `Saved ${sanitizedItems.length} ${sanitizedItems.length === 1 ? "item" : "items"} (${formatNumber(liveTotals.totalCalories)} kcal) to ${formatKolkataDisplayDate(dateKey)}.`
      );
      setDescription("");
      setDraftItems(null);
      setClarifications([]);
      setParsedModel(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save food log to Firestore."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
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
              {draftItems ? "Confirm Meal" : "Add Food"}
            </h1>
            <Badge variant="lime">
              <Type className="h-3 w-3" /> Text Only
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {draftItems
              ? "Review and edit every item before saving. Nothing is saved until you confirm."
              : "Describe your vegetarian meal in natural language. Powered by Gemini + deterministic catalog math."}
          </p>
        </div>
      </header>

      {savedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-lime-muted)] px-4 py-3 text-xs text-[var(--accent-lime)]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {savedNotice}
          </span>
          <Link href="/meals" className="font-semibold underline underline-offset-2">
            View Food History
          </Link>
        </div>
      )}

      {/* STEP 1: Natural Language Input */}
      {!draftItems ? (
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Date (IST)</Label>
                <div className="grid grid-cols-3 gap-2">
                  {dateChoices.map((choice) => (
                    <button
                      key={choice.key}
                      type="button"
                      onClick={() => setDateKey(choice.key)}
                      className={`rounded-2xl border py-2 text-xs font-semibold transition-all cursor-pointer ${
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

              <div className="space-y-2">
                <Label>Meal category</Label>
                <div className="flex flex-wrap gap-1.5">
                  {MEAL_SECTIONS.map((meta) => (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => setMealType(meta.id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        mealType === meta.id
                          ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleParse} className="space-y-3">
              <Label htmlFor="nl-food-input">What did you eat?</Label>
              <Textarea
                id="nl-food-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder='e.g. "2 rotis, one bowl dal and one glass milk"'
                className="min-h-[120px] text-[15px] leading-relaxed"
                disabled={parsing}
              />

              <div className="flex flex-wrap gap-1.5 pt-1">
                {EXAMPLE_INPUTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setDescription(sample)}
                    className="rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-lime)] cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {parseError && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-3 text-xs text-[#ff9b9b]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{parseError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="default"
                  onClick={handleStartManual}
                  disabled={parsing}
                >
                  <Plus className="h-4 w-4" />
                  Add manually
                </Button>

                <Button
                  type="submit"
                  variant="lime"
                  size="lg"
                  disabled={parsing || !description.trim()}
                  className="min-w-[190px]"
                >
                  {parsing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing meal...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Parse with Gemini
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        /* STEP 2: Editable Confirmation Screen */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {MEAL_SECTIONS.map((meta) => (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setMealType(meta.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    mealType === meta.id
                      ? "border-[var(--border-strong)] bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {meta.shortLabel}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={resetDraft}>
              <RotateCcw className="h-3.5 w-3.5" />
              Start over
            </Button>
          </div>

          {parsedModel && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-lime)]" />
              <span>
                Extracted via <strong className="text-[var(--text-secondary)]">{parsedModel}</strong>{" "}
                · Macros computed deterministically from catalog.
              </span>
            </div>
          )}

          {clarifications.length > 0 && (
            <Card className="border-amber-400/25 bg-amber-400/[0.06] p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-amber-200">
                    Clarification recommended before saving
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4 text-amber-100/80">
                    {clarifications.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          )}

          <div className="space-y-3">
            {draftItems.map((item) => (
              <Card key={item.draftId} className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        item.verificationStatus === "verified"
                          ? "lime"
                          : item.verificationStatus === "estimate"
                            ? "default"
                            : "outline"
                      }
                    >
                      {item.verificationStatus === "verified"
                        ? "Catalog reference"
                        : item.verificationStatus === "estimate"
                          ? "Estimate"
                          : "Manual"}
                    </Badge>
                    <Badge variant="muted">
                      {item.confidence} confidence
                    </Badge>
                    {item.needsQuantityInput && (
                      <Badge className="border-amber-400/35 bg-amber-400/15 text-amber-200">
                        Verify qty
                      </Badge>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeDraftItem(item.draftId)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[#ff6b6b]/40 hover:text-[#ff8787] cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-6">
                  <div className="space-y-1 sm:col-span-3">
                    <Label>Food name</Label>
                    <Input
                      value={item.foodName}
                      onChange={(e) =>
                        updateDraftItem(item.draftId, { foodName: e.target.value })
                      }
                      placeholder="Food name"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-1">
                    <Label>Qty</Label>
                    <Input
                      type="number"
                      min={0.1}
                      step="0.1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateDraftItem(item.draftId, {
                          quantity: Number(e.target.value),
                        })
                      }
                      className="num-tabular"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Unit</Label>
                    <Input
                      value={item.unit}
                      onChange={(e) =>
                        updateDraftItem(item.draftId, { unit: e.target.value })
                      }
                      placeholder="piece / bowl / g / ml"
                    />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <MacroInput
                    label="Calories"
                    value={item.calories}
                    onChange={(v) => updateDraftItem(item.draftId, { calories: v })}
                  />
                  <MacroInput
                    label="Protein (g)"
                    value={item.protein}
                    step="0.1"
                    onChange={(v) => updateDraftItem(item.draftId, { protein: v })}
                  />
                  <MacroInput
                    label="Carbs (g)"
                    value={item.carbs}
                    step="0.1"
                    onChange={(v) => updateDraftItem(item.draftId, { carbs: v })}
                  />
                  <MacroInput
                    label="Fat (g)"
                    value={item.fat}
                    step="0.1"
                    onChange={(v) => updateDraftItem(item.draftId, { fat: v })}
                  />
                  <MacroInput
                    label="Fibre (g)"
                    value={item.fibre}
                    step="0.1"
                    onChange={(v) => updateDraftItem(item.draftId, { fibre: v })}
                  />
                </div>

                <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
                  Source: {item.nutritionSource}
                  {item.estimatedWeightGrams ? ` · ~${item.estimatedWeightGrams}g` : ""}
                </p>
              </Card>
            ))}
          </div>

          <Button variant="secondary" size="sm" onClick={addDraftItem}>
            <Plus className="h-3.5 w-3.5" />
            Add another item
          </Button>

          {/* Bottom Total Nutrition & Explicit Confirm */}
          <Card className="border-[var(--border-strong)] bg-[#131712] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Meal Total
                </p>
                <div className="num-tabular flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-2xl font-bold text-[var(--accent-lime)]">
                    {formatNumber(liveTotals.totalCalories)} kcal
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    P {roundMacro(liveTotals.totalProtein)}g
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    C {roundMacro(liveTotals.totalCarbs)}g
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    F {roundMacro(liveTotals.totalFat)}g
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Fibre {roundMacro(liveTotals.totalFibre)}g
                  </span>
                </div>
              </div>

              {!user ? (
                <Link href="/login">
                  <Button variant="secondary">
                    <LogIn className="h-4 w-4" />
                    Sign in to save
                  </Button>
                </Link>
              ) : (
                <Button
                  variant="lime"
                  size="lg"
                  disabled={saving || draftItems.length === 0}
                  onClick={handleConfirmSave}
                  className="min-w-[180px]"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Confirm &amp; Save
                    </>
                  )}
                </Button>
              )}
            </div>

            {saveError && (
              <div className="mt-3 rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-2.5 text-xs text-[#ff9b9b]">
                {saveError}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function MacroInput({
  label,
  value,
  step = "1",
  onChange,
}: {
  label: string;
  value: number;
  step?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-[11px]">{label}</Label>
      <Input
        type="number"
        min={0}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="h-9 rounded-xl px-2.5 text-xs num-tabular"
      />
    </div>
  );
}
