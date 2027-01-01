import { z } from "zod";
import { DateKeySchema, FoodLogItemSchema, type FoodLogItem } from "@/lib/nutrition/schemas";

export const DEFAULT_MEAL_CATEGORIES = [
  "breakfast",
  "lunch",
  "evening_snack",
  "dinner",
] as const;

export const MealCategoryLabelMap: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  evening_snack: "Evening Snack",
  dinner: "Dinner",
};

export function formatMealCategoryLabel(category: string): string {
  if (MealCategoryLabelMap[category]) return MealCategoryLabelMap[category];
  return category
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const PlannedMealStatusSchema = z.enum([
  "pending",
  "completed",
  "skipped",
  "rescheduled",
]);

export type PlannedMealStatus = z.infer<typeof PlannedMealStatusSchema>;

export const ScheduledTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm 24-hour format (e.g. 08:30)");

export const PlannedMealTaskSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  dateKey: DateKeySchema,
  title: z.string().trim().min(1, "Meal title is required").max(140),
  category: z.string().trim().min(1).max(60),
  scheduledTime: ScheduledTimeSchema,
  description: z.string().trim().max(500).default(""),
  plannedItems: z.array(FoodLogItemSchema).max(50).default([]),
  estimatedCalories: z.number().finite().min(0).max(15000).default(0),
  estimatedProtein: z.number().finite().min(0).max(1000).default(0),
  estimatedCarbs: z.number().finite().min(0).max(2000).default(0),
  estimatedFat: z.number().finite().min(0).max(1000).default(0),
  estimatedFibre: z.number().finite().min(0).max(300).default(0),
  notes: z.string().trim().max(500).default(""),
  status: PlannedMealStatusSchema.default("pending"),
  rescheduledToDateKey: DateKeySchema.nullable().optional(),
  linkedFoodLogId: z.string().max(120).nullable().optional(),
});

export interface PlannedMealTask {
  id: string;
  dateKey: string;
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
  status: PlannedMealStatus;
  rescheduledToDateKey?: string | null;
  linkedFoodLogId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyPlanSummary {
  dateKey: string;
  customCategories: string[];
  plannedCalories: number;
  plannedProtein: number;
  plannedCarbs: number;
  plannedFat: number;
  completedCount: number;
  pendingCount: number;
  skippedCount: number;
  rescheduledCount: number;
  totalCount: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const HabitRecurrenceSchema = z.enum(["daily", "weekdays", "custom"]);
export type HabitRecurrence = z.infer<typeof HabitRecurrenceSchema>;

export const HabitInputSchema = z.object({
  name: z.string().trim().min(1, "Habit name is required").max(100),
  description: z.string().trim().max(300).default(""),
  icon: z.string().trim().min(1).max(40).default("check"),
  preferredTime: z.string().trim().max(10).nullable().optional(),
  active: z.boolean().default(true),
  recurrenceType: HabitRecurrenceSchema.default("daily"),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  isDefault: z.boolean().optional(),
});

export interface HabitDocument {
  id: string;
  name: string;
  description: string;
  icon: string;
  preferredTime: string | null;
  active: boolean;
  recurrenceType: HabitRecurrence;
  weekdays: number[]; // 0=Sun .. 6=Sat
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitCompletionDocument {
  id: string;
  habitId: string;
  dateKey: string;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const MealTemplateInputSchema = z.object({
  name: z.string().trim().min(1, "Template name is required").max(120),
  category: z.string().trim().min(1).max(60).default("breakfast"),
  description: z.string().trim().max(400).default(""),
  items: z.array(FoodLogItemSchema).min(1, "Add at least one food item").max(50),
});

export interface MealTemplateDocument {
  id: string;
  name: string;
  category: string;
  description: string;
  items: FoodLogItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFibre: number;
  createdAt: string;
  updatedAt: string;
}

export const SUGGESTED_DEFAULT_HABITS: Array<Omit<HabitDocument, "createdAt" | "updatedAt">> = [
  {
    id: "follow-meal-schedule",
    name: "Follow meal schedule",
    description: "Eat planned meals close to your target times",
    icon: "clock",
    preferredTime: "08:00",
    active: true,
    recurrenceType: "daily",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    isDefault: true,
  },
  {
    id: "complete-planned-meals",
    name: "Complete planned meals",
    description: "Finish your scheduled daily meals",
    icon: "utensils",
    preferredTime: "21:00",
    active: true,
    recurrenceType: "daily",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    isDefault: true,
  },
  {
    id: "drink-sufficient-water",
    name: "Drink sufficient water",
    description: "Reach your daily hydration target",
    icon: "droplets",
    preferredTime: "18:00",
    active: true,
    recurrenceType: "daily",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    isDefault: true,
  },
  {
    id: "consistent-sleep",
    name: "Consistent sleep schedule",
    description: "Aim for 7+ hours of restorative sleep",
    icon: "moon",
    preferredTime: "23:00",
    active: true,
    recurrenceType: "daily",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    isDefault: true,
  },
  {
    id: "record-weight",
    name: "Record weight check-in",
    description: "Log morning weight on check-in days",
    icon: "scale",
    preferredTime: "07:00",
    active: true,
    recurrenceType: "custom",
    weekdays: [1, 3, 5], // Mon, Wed, Fri
    isDefault: true,
  },
];

export interface DayOverviewStats {
  dateKey: string;
  plannedMeals: number;
  completedMeals: number;
  pendingMeals: number;
  skippedMeals: number;
  rescheduledMeals: number;
  habitScheduled: number;
  habitCompleted: number;
  consistencyPercent: number;
}
