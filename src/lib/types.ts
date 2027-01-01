export type MealType = "breakfast" | "lunch" | "evening_snack" | "dinner";

export type DietaryPreference =
  | "vegetarian"
  | "eggetarian"
  | "vegan"
  | "jain_vegetarian";

export type ProgressRange = "week" | "month" | "year";

export interface NotificationPreferences {
  mealReminders: boolean;
  hydrationReminders: boolean;
  weeklyCheckIn: boolean;
  habitStreakAlerts: boolean;
}

export interface UserProfile {
  displayName: string;
  email: string;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  dietaryPreference: DietaryPreference;
  currency: string;
  dailyBudget: number | null;
  dailyRoutine: string | null;
  calorieGoal: number;
  proteinGoalG: number;
  carbsGoalG: number;
  fatGoalG: number;
  hydrationGoalMl: number;
  notifications: NotificationPreferences;
  createdAt?: string;
  updatedAt?: string;
}

export interface MealLog {
  id: string;
  dateKey: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  servingSize: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  notes?: string;
  rawText?: string;
  source?: "manual" | "text";
  createdAt?: string;
  updatedAt?: string;
}

export type MealLogInput = Omit<MealLog, "id" | "createdAt" | "updatedAt">;

export type HabitKey =
  | "mealsLogged"
  | "proteinHit"
  | "waterHit"
  | "sleepHit"
  | "workoutHit";

export interface HabitDefinition {
  key: HabitKey;
  label: string;
  description: string;
}

export const HABIT_DEFINITIONS: HabitDefinition[] = [
  {
    key: "mealsLogged",
    label: "All meals logged",
    description: "Log breakfast, lunch, snack & dinner",
  },
  {
    key: "proteinHit",
    label: "Protein target hit",
    description: "Reach daily protein goal",
  },
  {
    key: "waterHit",
    label: "Hydration target hit",
    description: "Drink full daily water goal",
  },
  {
    key: "workoutHit",
    label: "Training completed",
    description: "Workout or active movement done",
  },
  {
    key: "sleepHit",
    label: "7+ hrs sleep",
    description: "Restorative recovery sleep",
  },
];

export interface DailyMetrics {
  dateKey: string;
  hydrationMl: number;
  hydrationGoalMl: number;
  habits: Record<HabitKey, boolean>;
  updatedAt?: string;
}

export interface WeightLog {
  id: string;
  dateKey: string;
  weightKg: number;
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface NutritionTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  itemCount: number;
}

export interface MealMeta {
  id: MealType;
  label: string;
  shortLabel: string;
  timeHint: string;
}

export const MEAL_SECTIONS: MealMeta[] = [
  {
    id: "breakfast",
    label: "Breakfast",
    shortLabel: "Breakfast",
    timeHint: "Morning fuel",
  },
  {
    id: "lunch",
    label: "Lunch",
    shortLabel: "Lunch",
    timeHint: "Midday meal",
  },
  {
    id: "evening_snack",
    label: "Evening Snack",
    shortLabel: "Snack",
    timeHint: "Pre/post evening",
  },
  {
    id: "dinner",
    label: "Dinner",
    shortLabel: "Dinner",
    timeHint: "Recovery meal",
  },
];

export const DEFAULT_HABITS: Record<HabitKey, boolean> = {
  mealsLogged: false,
  proteinHit: false,
  waterHit: false,
  workoutHit: false,
  sleepHit: false,
};

export const DEFAULT_NOTIFICATIONS: NotificationPreferences = {
  mealReminders: true,
  hydrationReminders: true,
  weeklyCheckIn: true,
  habitStreakAlerts: true,
};

export const DEFAULT_PROFILE_GOALS = {
  calorieGoal: 2400,
  proteinGoalG: 120,
  carbsGoalG: 290,
  fatGoalG: 75,
  hydrationGoalMl: 3000,
  currency: "INR",
  dietaryPreference: "vegetarian" as DietaryPreference,
};
