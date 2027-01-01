"use client";

import * as React from "react";
import { Plus, Trash2, Loader2, BookmarkPlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { INDIAN_VEG_FOOD_CATALOG } from "@/lib/nutrition/catalog";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import type { FoodLogItem } from "@/lib/nutrition/schemas";
import {
  DEFAULT_MEAL_CATEGORIES,
  formatMealCategoryLabel,
  type PlannedMealTask,
} from "@/lib/planner/schemas";
import { formatNumber, roundMacro } from "@/lib/utils";

interface PlannedMealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateKey: string;
  customCategories: string[];
  editingTask?: PlannedMealTask | null;
  onCreateCategory: (label: string) => Promise<void>;
  onSave: (payload: {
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
  }) => Promise<void>;
  onSaveAsTemplate?: (payload: {
    name: string;
    category: string;
    description: string;
    items: FoodLogItem[];
  }) => Promise<void>;
  onDelete?: (taskId: string) => Promise<void>;
}

const DEFAULT_TIMES: Record<string, string> = {
  breakfast: "08:30",
  lunch: "13:00",
  evening_snack: "17:00",
  dinner: "20:30",
};

export function PlannedMealDialog(props: PlannedMealDialogProps) {
  const formKey = `${props.open ? "open" : "closed"}-${props.editingTask?.id || "new"}-${props.dateKey}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {props.editingTask ? "Edit planned meal" : "Add planned meal"}
          </DialogTitle>
          <DialogDescription>
            Schedule a meal with optional planned foods and estimated macros.
          </DialogDescription>
        </DialogHeader>
        {props.open && <PlannedMealForm key={formKey} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function PlannedMealForm({
  onOpenChange,
  customCategories,
  editingTask,
  onCreateCategory,
  onSave,
  onSaveAsTemplate,
  onDelete,
}: PlannedMealDialogProps) {
  const [title, setTitle] = React.useState(editingTask?.title ?? "");
  const [category, setCategory] = React.useState(editingTask?.category ?? "breakfast");
  const [scheduledTime, setScheduledTime] = React.useState(
    editingTask?.scheduledTime ?? DEFAULT_TIMES.breakfast
  );
  const [description, setDescription] = React.useState(editingTask?.description ?? "");
  const [notes, setNotes] = React.useState(editingTask?.notes ?? "");
  const [plannedItems, setPlannedItems] = React.useState<FoodLogItem[]>(
    editingTask?.plannedItems ? editingTask.plannedItems.map((i) => ({ ...i })) : []
  );
  const [manualCalories, setManualCalories] = React.useState(
    editingTask && editingTask.plannedItems.length === 0 && editingTask.estimatedCalories > 0
      ? String(editingTask.estimatedCalories)
      : ""
  );
  const [manualProtein, setManualProtein] = React.useState(
    editingTask && editingTask.plannedItems.length === 0 && editingTask.estimatedProtein > 0
      ? String(editingTask.estimatedProtein)
      : ""
  );
  const [newCategory, setNewCategory] = React.useState("");
  const [addingCat, setAddingCat] = React.useState(false);
  const [catalogChoice, setCatalogChoice] = React.useState(INDIAN_VEG_FOOD_CATALOG[0]?.id ?? "");
  const [saving, setSaving] = React.useState(false);
  const [savingTemplate, setSavingTemplate] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const allCategories = React.useMemo(
    () => Array.from(new Set([...DEFAULT_MEAL_CATEGORIES, ...customCategories])),
    [customCategories]
  );

  const itemTotals = React.useMemo(
    () => (plannedItems.length > 0 ? computeLogTotals(plannedItems) : null),
    [plannedItems]
  );

  function handleAddCatalogItem() {
    const entry = INDIAN_VEG_FOOD_CATALOG.find((e) => e.id === catalogChoice);
    if (!entry) return;
    setPlannedItems((prev) => [
      ...prev,
      {
        foodName: entry.foodName,
        quantity: entry.standardServingSize,
        unit: entry.servingUnit,
        estimatedWeightGrams: entry.servingWeightGrams,
        calories: entry.calories,
        protein: entry.protein,
        carbs: entry.carbs,
        fat: entry.fat,
        fibre: entry.fibre,
        nutritionSource: entry.source,
        sourceReference: entry.sourceReference,
        verificationStatus: entry.verificationStatus,
        confidence: "high",
        matchedCatalogId: entry.id,
      },
    ]);
  }

  function handleRemoveItem(index: number) {
    setPlannedItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleScaleItem(index: number, newQty: number) {
    const safeQty = Math.max(0.25, newQty || 1);
    setPlannedItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const entry = INDIAN_VEG_FOOD_CATALOG.find((e) => e.id === item.matchedCatalogId);
        if (!entry) return { ...item, quantity: safeQty };
        const scale = safeQty / entry.standardServingSize;
        return {
          ...item,
          quantity: safeQty,
          estimatedWeightGrams: Math.round(entry.servingWeightGrams * scale * 10) / 10,
          calories: Math.round(entry.calories * scale),
          protein: Math.round(entry.protein * scale * 10) / 10,
          carbs: Math.round(entry.carbs * scale * 10) / 10,
          fat: Math.round(entry.fat * scale * 10) / 10,
          fibre: Math.round(entry.fibre * scale * 10) / 10,
        };
      })
    );
  }

  async function handleAddCustomCategory() {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    setAddingCat(true);
    try {
      await onCreateCategory(trimmed);
      const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      if (slug) setCategory(slug);
      setNewCategory("");
    } finally {
      setAddingCat(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Enter a meal title.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        category,
        scheduledTime,
        description: description.trim(),
        plannedItems,
        estimatedCalories: itemTotals
          ? itemTotals.totalCalories
          : Math.max(0, Number(manualCalories) || 0),
        estimatedProtein: itemTotals
          ? itemTotals.totalProtein
          : Math.max(0, Number(manualProtein) || 0),
        estimatedCarbs: itemTotals ? itemTotals.totalCarbs : 0,
        estimatedFat: itemTotals ? itemTotals.totalFat : 0,
        estimatedFibre: itemTotals ? itemTotals.totalFibre : 0,
        notes: notes.trim(),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save planned meal.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTemplate() {
    if (!onSaveAsTemplate || plannedItems.length === 0) return;
    setSavingTemplate(true);
    setError(null);
    try {
      await onSaveAsTemplate({
        name: title.trim() || "Saved meal template",
        category,
        description: description.trim(),
        items: plannedItems,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save template.");
    } finally {
      setSavingTemplate(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="plan-title">Meal title</Label>
          <Input
            id="plan-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Paneer roti lunch"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-time">Time (IST)</Label>
          <Input
            id="plan-time"
            type="time"
            value={scheduledTime}
            onChange={(e) => setScheduledTime(e.target.value)}
            required
          />
        </div>
      </div>

      {/* Category chips + add custom category */}
      <div className="space-y-2">
        <Label>Category</Label>
        <div className="flex flex-wrap gap-1.5">
          {allCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                if (!editingTask && DEFAULT_TIMES[cat]) {
                  setScheduledTime(DEFAULT_TIMES[cat]);
                }
              }}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                category === cat
                  ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
              }`}
            >
              {formatMealCategoryLabel(cat)}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <Input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Custom category (e.g. Pre-Workout)"
            className="h-9 text-xs"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleAddCustomCategory}
            disabled={addingCat || !newCategory.trim()}
          >
            Add
          </Button>
        </div>
      </div>

      {/* Planned foods from Phase 2 catalog */}
      <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
        <div className="flex items-center justify-between">
          <Label>Planned food items (from catalog)</Label>
          {itemTotals && (
            <span className="num-tabular text-[11px] font-semibold text-[var(--accent-lime)]">
              Est. {formatNumber(itemTotals.totalCalories)} kcal ·{" "}
              {roundMacro(itemTotals.totalProtein)}g P
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <select
            value={catalogChoice}
            onChange={(e) => setCatalogChoice(e.target.value)}
            className="h-9 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[#111311] px-3 text-xs text-[var(--text-primary)]"
          >
            {INDIAN_VEG_FOOD_CATALOG.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.foodName} ({entry.standardServingSize} {entry.servingUnit} ·{" "}
                {entry.calories} kcal)
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" size="sm" onClick={handleAddCatalogItem}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>

        {plannedItems.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {plannedItems.map((item, idx) => (
              <div
                key={`${item.foodName}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[#111311] px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {item.foodName}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <Input
                    type="number"
                    min={0.25}
                    step="0.25"
                    value={item.quantity}
                    onChange={(e) => handleScaleItem(idx, Number(e.target.value))}
                    className="h-7 w-16 rounded-lg px-2 text-xs num-tabular"
                  />
                  <span className="text-[var(--text-muted)]">{item.unit}</span>
                  <span className="num-tabular text-[var(--text-secondary)]">
                    {formatNumber(item.calories)} kcal
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(idx)}
                    className="text-[var(--text-muted)] hover:text-[#ff8787] cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {plannedItems.length === 0 && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Input
              type="number"
              min={0}
              value={manualCalories}
              onChange={(e) => setManualCalories(e.target.value)}
              placeholder="Optional est. kcal"
              className="h-9 text-xs num-tabular"
            />
            <Input
              type="number"
              min={0}
              step="0.1"
              value={manualProtein}
              onChange={(e) => setManualProtein(e.target.value)}
              placeholder="Optional est. protein (g)"
              className="h-9 text-xs num-tabular"
            />
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="plan-desc">Description (optional)</Label>
          <Input
            id="plan-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Quick prep notes"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="plan-notes">Notes (optional)</Label>
          <Textarea
            id="plan-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any reminder or swap idea"
            className="min-h-[44px] py-2"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-3.5 py-2.5 text-xs text-[#ff9b9b]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          {editingTask && onDelete && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={async () => {
                await onDelete(editingTask.id);
                onOpenChange(false);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          )}
          {onSaveAsTemplate && plannedItems.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSaveTemplate}
              disabled={savingTemplate}
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              {savingTemplate ? "Saving..." : "Save template"}
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="lime" size="sm" disabled={saving}>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {editingTask ? "Save meal" : "Add to plan"}
          </Button>
        </div>
      </div>
    </form>
  );
}
