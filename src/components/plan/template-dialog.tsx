"use client";

import * as React from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { INDIAN_VEG_FOOD_CATALOG } from "@/lib/nutrition/catalog";
import { computeLogTotals } from "@/lib/nutrition/calculator";
import type { FoodLogItem } from "@/lib/nutrition/schemas";
import {
  DEFAULT_MEAL_CATEGORIES,
  formatMealCategoryLabel,
  type MealTemplateDocument,
} from "@/lib/planner/schemas";
import { formatNumber, roundMacro } from "@/lib/utils";

interface TemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate?: MealTemplateDocument | null;
  onSave: (payload: {
    name: string;
    category: string;
    description: string;
    items: FoodLogItem[];
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function TemplateDialog(props: TemplateDialogProps) {
  const formKey = `${props.open ? "open" : "closed"}-${props.editingTemplate?.id || "new"}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {props.editingTemplate ? "Edit meal template" : "New meal template"}
          </DialogTitle>
          <DialogDescription>
            Save frequently eaten vegetarian meals using the Phase 2 nutrition catalog.
          </DialogDescription>
        </DialogHeader>
        {props.open && <TemplateForm key={formKey} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function TemplateForm({
  onOpenChange,
  editingTemplate,
  onSave,
  onDelete,
}: TemplateDialogProps) {
  const [name, setName] = React.useState(editingTemplate?.name ?? "");
  const [category, setCategory] = React.useState(editingTemplate?.category ?? "breakfast");
  const [description, setDescription] = React.useState(editingTemplate?.description ?? "");
  const [items, setItems] = React.useState<FoodLogItem[]>(
    editingTemplate?.items ? editingTemplate.items.map((i) => ({ ...i })) : []
  );
  const [catalogChoice, setCatalogChoice] = React.useState(INDIAN_VEG_FOOD_CATALOG[0]?.id ?? "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const totals = React.useMemo(() => computeLogTotals(items), [items]);

  function handleAddItem() {
    const entry = INDIAN_VEG_FOOD_CATALOG.find((e) => e.id === catalogChoice);
    if (!entry) return;
    setItems((prev) => [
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Template name is required.");
      return;
    }
    if (items.length === 0) {
      setError("Add at least one food item to the template.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        category,
        description: description.trim(),
        items,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save template.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="tpl-name">Template name</Label>
        <Input
          id="tpl-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. High-protein oats & milk"
          required
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {DEFAULT_MEAL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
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

      <div className="space-y-1.5">
        <Label htmlFor="tpl-desc">Description (optional)</Label>
        <Input
          id="tpl-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Morning staple"
        />
      </div>

      <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
        <div className="flex gap-2">
          <select
            value={catalogChoice}
            onChange={(e) => setCatalogChoice(e.target.value)}
            className="h-9 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[#111311] px-3 text-xs text-[var(--text-primary)]"
          >
            {INDIAN_VEG_FOOD_CATALOG.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.foodName} ({entry.calories} kcal)
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>

        {items.map((item, idx) => (
          <div
            key={`${item.foodName}-${idx}`}
            className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[#111311] px-3 py-2 text-xs"
          >
            <span className="truncate font-medium text-[var(--text-primary)]">
              {item.quantity} {item.unit} {item.foodName}
            </span>
            <div className="flex items-center gap-2">
              <span className="num-tabular text-[var(--text-secondary)]">
                {formatNumber(item.calories)} kcal
              </span>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="text-[var(--text-muted)] hover:text-[#ff8787] cursor-pointer"
                aria-label="Remove item"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}

        {items.length > 0 && (
          <p className="num-tabular pt-1 text-[11px] font-semibold text-[var(--accent-lime)]">
            Total: {formatNumber(totals.totalCalories)} kcal · P {roundMacro(totals.totalProtein)}g ·
            C {roundMacro(totals.totalCarbs)}g · F {roundMacro(totals.totalFat)}g
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-3.5 py-2.5 text-xs text-[#ff9b9b]">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-2">
        {editingTemplate && onDelete ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={async () => {
              await onDelete(editingTemplate.id);
              onOpenChange(false);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        ) : (
          <span />
        )}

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
            {editingTemplate ? "Save template" : "Create template"}
          </Button>
        </div>
      </div>
    </form>
  );
}
