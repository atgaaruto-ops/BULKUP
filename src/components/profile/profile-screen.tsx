"use client";

import * as React from "react";
import Link from "next/link";
import {
  User as UserIcon,
  Leaf,
  Wallet,
  Clock,
  Bell,
  Target,
  LogOut,
  LogIn,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import type { DietaryPreference, NotificationPreferences } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

const DIET_OPTIONS: { value: DietaryPreference; label: string }[] = [
  { value: "vegetarian", label: "Vegetarian" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "jain_vegetarian", label: "Jain Veg" },
];

export function ProfileScreen() {
  const { user, profile, updateProfileData, signOut } = useAuth();
  const formKey = `${user?.uid || "guest"}-${profile.updatedAt || "init"}`;

  return (
    <ProfileForm
      key={formKey}
      user={user}
      profile={profile}
      updateProfileData={updateProfileData}
      signOut={signOut}
    />
  );
}

function ProfileForm({
  user,
  profile,
  updateProfileData,
  signOut,
}: Pick<ReturnType<typeof useAuth>, "user" | "profile" | "updateProfileData" | "signOut">) {
  const [displayName, setDisplayName] = React.useState(profile.displayName);
  const [heightCm, setHeightCm] = React.useState(profile.heightCm ? String(profile.heightCm) : "");
  const [weightKg, setWeightKg] = React.useState(profile.weightKg ? String(profile.weightKg) : "");
  const [targetWeightKg, setTargetWeightKg] = React.useState(
    profile.targetWeightKg ? String(profile.targetWeightKg) : ""
  );
  const [dietaryPreference, setDietaryPreference] = React.useState<DietaryPreference>(
    profile.dietaryPreference
  );
  const [currency, setCurrency] = React.useState(profile.currency || "INR");
  const [dailyBudget, setDailyBudget] = React.useState(
    profile.dailyBudget !== null ? String(profile.dailyBudget) : ""
  );
  const [dailyRoutine, setDailyRoutine] = React.useState(profile.dailyRoutine || "");
  const [calorieGoal, setCalorieGoal] = React.useState(String(profile.calorieGoal));
  const [proteinGoalG, setProteinGoalG] = React.useState(String(profile.proteinGoalG));
  const [carbsGoalG, setCarbsGoalG] = React.useState(String(profile.carbsGoalG));
  const [fatGoalG, setFatGoalG] = React.useState(String(profile.fatGoalG));
  const [hydrationGoalMl, setHydrationGoalMl] = React.useState(
    String(profile.hydrationGoalMl)
  );
  const [notifications, setNotifications] = React.useState<NotificationPreferences>(
    profile.notifications
  );

  const [saving, setSaving] = React.useState(false);
  const [savedMessage, setSavedMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setError("Sign in to save your profile.");
      return;
    }
    setSaving(true);
    setSavedMessage(null);
    setError(null);
    try {
      await updateProfileData({
        displayName: displayName.trim() || "Athlete",
        heightCm: heightCm ? Number(heightCm) : null,
        weightKg: weightKg ? Number(weightKg) : null,
        targetWeightKg: targetWeightKg ? Number(targetWeightKg) : null,
        dietaryPreference,
        currency: currency.trim().toUpperCase() || "INR",
        dailyBudget: dailyBudget ? Number(dailyBudget) : null,
        dailyRoutine: dailyRoutine.trim() || null,
        calorieGoal: Math.max(500, Math.min(10000, Number(calorieGoal) || 2400)),
        proteinGoalG: Math.max(10, Math.min(500, Number(proteinGoalG) || 120)),
        carbsGoalG: Math.max(10, Math.min(1500, Number(carbsGoalG) || 290)),
        fatGoalG: Math.max(10, Math.min(500, Number(fatGoalG) || 75)),
        hydrationGoalMl: Math.max(500, Math.min(10000, Number(hydrationGoalMl) || 3000)),
        notifications,
      });
      setSavedMessage("Profile and goals updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  function updateNotification(key: keyof NotificationPreferences, value: boolean) {
    setNotifications((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--text-primary)] md:text-[30px]">
            Profile
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Personal targets, vegetarian preference, budget, routine & settings
          </p>
        </div>

        {user ? (
          <Button variant="secondary" size="sm" onClick={() => signOut()}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        ) : (
          <Link href="/login">
            <Button variant="lime" size="sm">
              <LogIn className="h-3.5 w-3.5" />
              Sign in
            </Button>
          </Link>
        )}
      </header>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Personal Info + Body Metrics */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-[var(--accent-lime)]" />
              Personal Information
            </CardTitle>
            <Badge variant="lime">
              <Leaf className="h-3 w-3" />
              {dietaryPreference.replace("_", " ")}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Display name</Label>
                <Input
                  id="prof-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-email">Email</Label>
                <Input
                  id="prof-email"
                  value={user?.email || profile.email || "Not signed in"}
                  disabled
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prof-height">Height (cm)</Label>
                <Input
                  id="prof-height"
                  type="number"
                  min={50}
                  max={300}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="175"
                  className="num-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-weight">Weight (kg)</Label>
                <Input
                  id="prof-weight"
                  type="number"
                  min={20}
                  max={400}
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="68"
                  className="num-tabular"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-target-weight">Target (kg)</Label>
                <Input
                  id="prof-target-weight"
                  type="number"
                  min={20}
                  max={400}
                  step="0.1"
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(e.target.value)}
                  placeholder="74"
                  className="num-tabular"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <Label>Dietary preference</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DIET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDietaryPreference(opt.value)}
                    className={`rounded-2xl border py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      dietaryPreference === opt.value
                        ? "border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Daily Nutrition Targets */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--accent-lime)]" />
              Daily Targets
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="goal-kcal">Calories</Label>
              <Input
                id="goal-kcal"
                type="number"
                value={calorieGoal}
                onChange={(e) => setCalorieGoal(e.target.value)}
                className="num-tabular"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-p">Protein (g)</Label>
              <Input
                id="goal-p"
                type="number"
                value={proteinGoalG}
                onChange={(e) => setProteinGoalG(e.target.value)}
                className="num-tabular"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-c">Carbs (g)</Label>
              <Input
                id="goal-c"
                type="number"
                value={carbsGoalG}
                onChange={(e) => setCarbsGoalG(e.target.value)}
                className="num-tabular"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-f">Fats (g)</Label>
              <Input
                id="goal-f"
                type="number"
                value={fatGoalG}
                onChange={(e) => setFatGoalG(e.target.value)}
                className="num-tabular"
              />
            </div>
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <Label htmlFor="goal-water">Water (ml)</Label>
              <Input
                id="goal-water"
                type="number"
                step="100"
                value={hydrationGoalMl}
                onChange={(e) => setHydrationGoalMl(e.target.value)}
                className="num-tabular"
              />
            </div>
          </CardContent>
        </Card>

        {/* Budget & Daily Routine */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[var(--accent-lime)]" />
                Food Budget
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prof-currency">Currency</Label>
                <Input
                  id="prof-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  maxLength={5}
                  placeholder="INR"
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="prof-budget">Daily budget</Label>
                <Input
                  id="prof-budget"
                  type="number"
                  min={0}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  placeholder="e.g. 350"
                  className="num-tabular"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--accent-lime)]" />
                Daily Routine
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                id="prof-routine"
                value={dailyRoutine}
                onChange={(e) => setDailyRoutine(e.target.value)}
                placeholder="e.g. Wake 6:30 AM · Gym 7:30 AM · Work 10 AM – 6 PM · Dinner 8:30 PM"
                className="min-h-[82px]"
              />
            </CardContent>
          </Card>
        </div>

        {/* Notification Preferences */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--accent-lime)]" />
              Notification Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)]">
            <NotificationRow
              label="Meal logging reminders"
              description="Gentle reminders for breakfast, lunch, snack & dinner"
              checked={notifications.mealReminders}
              onChange={(v) => updateNotification("mealReminders", v)}
            />
            <NotificationRow
              label="Hydration reminders"
              description="Prompts to hit your daily water target"
              checked={notifications.hydrationReminders}
              onChange={(v) => updateNotification("hydrationReminders", v)}
            />
            <NotificationRow
              label="Weekly check-in"
              description="Summary nudge for weight & progress review"
              checked={notifications.weeklyCheckIn}
              onChange={(v) => updateNotification("weeklyCheckIn", v)}
            />
            <NotificationRow
              label="Habit streak alerts"
              description="Keep daily protein and sleep habits consistent"
              checked={notifications.habitStreakAlerts}
              onChange={(v) => updateNotification("habitStreakAlerts", v)}
            />
          </CardContent>
        </Card>

        {error && (
          <div className="rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 px-4 py-3 text-xs text-[#ff9b9b]">
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-lime-muted)] px-4 py-3 text-xs text-[var(--accent-lime)]">
            <CheckCircle2 className="h-4 w-4" />
            {savedMessage}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <Button
            type="submit"
            variant="lime"
            size="lg"
            disabled={saving || !user}
            className="min-w-[180px]"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save profile settings"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

function NotificationRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
      <div>
        <p className="text-sm font-medium text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-muted)]">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}
