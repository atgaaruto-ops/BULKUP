"use client";

import * as React from "react";
import { Loader2, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { MEAL_SECTIONS, type MealLog, type MealLogInput, type MealType } from "@/lib/types";

interface MealItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDateKey: string;
  defaultMealType: MealType;
  editingItem?: MealLog | null;
  onSave: (input: MealLogInput, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function MealItemDialog({
  open,
  onOpenChange,
  defaultDateKey,
  defaultMealType,
  editingItem,
  onSave,
  onDelete,
}: MealItemDialogProps) {
  const formKey = `${open ? "open" : "closed"}-${editingItem?.id || "new"}-${defaultMealType}-${defaultDateKey}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingItem ? "Edit food item" : "Add food item"}</DialogTitle>
          <DialogDescription>
            Log vegetarian meal macros manually. Text-based AI parsing arrives in Phase 2.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <MealItemForm
            key={formKey}
            defaultDateKey={defaultDateKey}
            defaultMealType={defaultMealType}
            editingItem={editingItem}
            onClose={() => onOpenChange(false)}
            onSave={onSave}
            onDelete={onDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MealItemForm({
  defaultDateKey,
  defaultMealType,
  editingItem,
  onClose,
  onSave,
  onDelete,
}: {
  defaultDateKey: string;
  defaultMealType: MealType;
  editingItem?: MealLog | null;
  onClose: () => void;
  onSave: (input: MealLogInput, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [mealType, setMealType] = React.useState<MealType>(
    editingItem?.mealType ?? defaultMealType
  );
  const [name, setName] = React.useState(editingItem?.name ?? "");
  const [servingSize, setServingSize] = React.useState(editingItem?.servingSize ?? "");
  const [calories, setCalories] = React.useState(
    editingItem ? String(editingItem.calories) : ""
  );
  const [proteinG, setProteinG] = React.useState(
    editingItem ? String(editingItem.proteinG) : ""
  );
  const [carbsG, setCarbsG] = React.useState(
    editingItem ? String(editingItem.carbsG) : ""
  );
  const [fatG, setFatG] = React.useState(
    editingItem ? String(editingItem.fatG) : ""
  );
  const [fiberG, setFiberG] = React.useState(
    editingItem?.fiberG ? String(editingItem.fiberG) : ""
  );
  const [notes, setNotes] = React.useState(editingItem?.notes ?? "");
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter a food name.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(
        {
          dateKey: editingItem ? editingItem.dateKey : defaultDateKey,
          mealType,
          name: name.trim(),
          servingSize: servingSize.trim() || "1 serving",
          calories: Math.max(0, Number(calories) || 0),
          proteinG: Math.max(0, Number(proteinG) || 0),
          carbsG: Math.max(0, Number(carbsG) || 0),
          fatG: Math.max(0, Number(fatG) || 0),
          fiberG: Math.max(0, Number(fiberG) || 0),
          notes: notes.trim(),
          rawText: editingItem?.rawText || "",
          source: editingItem?.source || "manual",
        },
        editingItem?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save food item.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingItem || !onDelete) return;
    setError(null);
    setDeleting(true);
    try {
      await onDelete(editingItem.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete food item.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {MEAL_SECTIONS.map((section) => (
          <button
            key={section.id}
            type="button"
            onClick={() => setMealType(section.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer border ${
              mealType === section.id
                ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {section.shortLabel}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="food-name">Food name</Label>
          <Input
            id="food-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Paneer bhurji"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="food-serving">Serving</Label>
          <Input
            id="food-serving"
            value={servingSize}
            onChange={(e) => setServingSize(e.target.value)}
            placeholder="1 bowl (180g)"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="food-kcal">Calories</Label>
          <Input
            id="food-kcal"
            type="number"
            min={0}
            step="1"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder="0"
            className="num-tabular"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="food-protein">Protein (g)</Label>
          <Input
            id="food-protein"
            type="number"
            min={0}
            step="0.1"
            value={proteinG}
            onChange={(e) => setProteinG(e.target.value)}
            placeholder="0"
            className="num-tabular"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="food-carbs">Carbs (g)</Label>
          <Input
            id="food-carbs"
            type="number"
            min={0}
            step="0.1"
            value={carbsG}
            onChange={(e) => setCarbsG(e.target.value)}
            placeholder="0"
            className="num-tabular"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="food-fat">Fat (g)</Label>
          <Input
            id="food-fat"
            type="number"
            min={0}
            step="0.1"
            value={fatG}
            onChange={(e) => setFatG(e.target.value)}
            placeholder="0"
            className="num-tabular"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="food-fiber">Fiber (g, optional)</Label>
          <Input
            id="food-fiber"
            type="number"
            min={0}
            step="0.1"
            value={fiberG}
            onChange={(e) => setFiberG(e.target.value)}
            placeholder="0"
            className="num-tabular"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="food-notes">Notes (optional)</Label>
          <Textarea
            id="food-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Homemade with low-fat milk paneer..."
            className="min-h-[44px] py-2.5"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-3.5 py-2.5 text-xs text-[#ff9b9b]">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-2">
        {editingItem && onDelete ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={handleDelete}
            disabled={deleting || saving}
          >
            {deleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            Delete
          </Button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="lime" size="sm" disabled={saving || deleting}>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {editingItem ? "Save changes" : "Add food"}
          </Button>
        </div>
      </div>
    </form>
  );
}
