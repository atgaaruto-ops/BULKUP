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
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { HabitDocument, HabitRecurrence } from "@/lib/planner/schemas";

const WEEKDAY_LABELS = [
  { idx: 0, label: "Sun" },
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
];

const ICON_OPTIONS = [
  { id: "check", label: "Check" },
  { id: "clock", label: "Clock" },
  { id: "utensils", label: "Meals" },
  { id: "droplets", label: "Water" },
  { id: "moon", label: "Sleep" },
  { id: "scale", label: "Weight" },
  { id: "dumbbell", label: "Workout" },
];

interface HabitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingHabit?: HabitDocument | null;
  onSave: (payload: {
    name: string;
    description: string;
    icon: string;
    preferredTime: string | null;
    active: boolean;
    recurrenceType: HabitRecurrence;
    weekdays: number[];
  }) => Promise<void>;
  onDelete?: (habitId: string) => Promise<void>;
}

export function HabitDialog(props: HabitDialogProps) {
  const formKey = `${props.open ? "open" : "closed"}-${props.editingHabit?.id || "new"}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {props.editingHabit ? "Edit habit" : "Create custom habit"}
          </DialogTitle>
          <DialogDescription>
            Build consistent routines with daily, weekday, or custom schedules.
          </DialogDescription>
        </DialogHeader>
        {props.open && <HabitForm key={formKey} {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function HabitForm({
  onOpenChange,
  editingHabit,
  onSave,
  onDelete,
}: HabitDialogProps) {
  const [name, setName] = React.useState(editingHabit?.name ?? "");
  const [description, setDescription] = React.useState(editingHabit?.description ?? "");
  const [icon, setIcon] = React.useState(editingHabit?.icon ?? "check");
  const [preferredTime, setPreferredTime] = React.useState(
    editingHabit?.preferredTime ?? ""
  );
  const [active, setActive] = React.useState(editingHabit?.active ?? true);
  const [recurrenceType, setRecurrenceType] = React.useState<HabitRecurrence>(
    editingHabit?.recurrenceType ?? "daily"
  );
  const [weekdays, setWeekdays] = React.useState<number[]>(
    editingHabit?.weekdays ?? [0, 1, 2, 3, 4, 5, 6]
  );
  const [saving, setSaving] = React.useState(false);

  function toggleWeekday(dayIdx: number) {
    setWeekdays((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort()
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        icon,
        preferredTime: preferredTime || null,
        active,
        recurrenceType,
        weekdays:
          recurrenceType === "daily"
            ? [0, 1, 2, 3, 4, 5, 6]
            : recurrenceType === "weekdays"
              ? [1, 2, 3, 4, 5]
              : weekdays.length > 0
                ? weekdays
                : [1, 3, 5],
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="habit-name">Habit name</Label>
        <Input
          id="habit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Evening walk"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="habit-desc">Description (optional)</Label>
        <Input
          id="habit-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="20 min after dinner"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="habit-icon">Icon</Label>
          <select
            id="habit-icon"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
          >
            {ICON_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="habit-time">Preferred time</Label>
          <Input
            id="habit-time"
            type="time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Schedule</Label>
        <div className="grid grid-cols-3 gap-2">
          {(["daily", "weekdays", "custom"] as HabitRecurrence[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRecurrenceType(r)}
              className={`rounded-2xl border py-2 text-xs font-semibold capitalize cursor-pointer ${
                recurrenceType === r
                  ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {recurrenceType === "custom" && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {WEEKDAY_LABELS.map((d) => (
              <button
                key={d.idx}
                type="button"
                onClick={() => toggleWeekday(d.idx)}
                className={`h-9 w-10 rounded-xl border text-xs font-semibold cursor-pointer ${
                  weekdays.includes(d.idx)
                    ? "border-[var(--border-strong)] bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5">
        <span className="text-xs font-medium text-[var(--text-primary)]">Active habit</span>
        <Switch checked={active} onCheckedChange={setActive} />
      </div>

      <div className="flex items-center justify-between gap-2 pt-2">
        {editingHabit && onDelete ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={async () => {
              await onDelete(editingHabit.id);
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
            {editingHabit ? "Save habit" : "Create habit"}
          </Button>
        </div>
      </div>
    </form>
  );
}
