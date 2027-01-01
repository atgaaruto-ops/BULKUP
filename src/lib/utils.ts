import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { MealLog, NutritionTotals } from "@/lib/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getOffsetDateKey(baseDateKey: string, offsetDays: number): string {
  const date = parseDateKey(baseDateKey);
  date.setDate(date.getDate() + offsetDays);
  return getDateKey(date);
}

export function getDateRangeKeys(endDateKey: string, days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(getOffsetDateKey(endDateKey, -i));
  }
  return keys;
}

export function formatDisplayDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatCompactDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatShortWeekday(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString("en-US", { weekday: "short" });
}

export function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function sumMealMacros(logs: MealLog[]): NutritionTotals {
  return logs.reduce<NutritionTotals>(
    (acc, item) => ({
      calories: acc.calories + (Number(item.calories) || 0),
      proteinG: acc.proteinG + (Number(item.proteinG) || 0),
      carbsG: acc.carbsG + (Number(item.carbsG) || 0),
      fatG: acc.fatG + (Number(item.fatG) || 0),
      fiberG: acc.fiberG + (Number(item.fiberG) || 0),
      itemCount: acc.itemCount + 1,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, itemCount: 0 }
  );
}

export function calcPercent(value: number, goal: number): number {
  if (!goal || goal <= 0) return 0;
  return Math.max(0, Math.round((value / goal) * 100));
}

export function clampPercent(value: number, goal: number): number {
  return Math.min(100, calcPercent(value, goal));
}

export function roundMacro(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
