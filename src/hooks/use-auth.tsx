"use client";

import * as React from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getAllowedOwnerEmail, isFirebaseConfigured } from "@/lib/firebase/config";
import {
  createDefaultProfile,
  ensureUserProfile,
  getDailyMetrics,
  getWeightLogs,
  saveHabitState,
  saveHydration,
  saveUserProfile,
} from "@/lib/firebase/firestore";
import { getFoodLogsByDate } from "@/lib/firebase/food-logs";
import type { FoodLogDocument } from "@/lib/nutrition/schemas";
import {
  DEFAULT_HABITS,
  DEFAULT_PROFILE_GOALS,
  type DailyMetrics,
  type HabitKey,
  type UserProfile,
  type WeightLog,
} from "@/lib/types";
import { getKolkataDateKey } from "@/lib/date";

interface AuthContextValue {
  firebaseConfigured: boolean;
  user: User | null;
  profile: UserProfile;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;
  todayKey: string;
  todayFoodLogs: FoodLogDocument[];
  todayMetrics: DailyMetrics;
  weightLogs: WeightLog[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshTodayData: () => Promise<void>;
  updateProfileData: (updates: Partial<Omit<UserProfile, "createdAt">>) => Promise<void>;
  setTodayHydration: (hydrationMl: number) => Promise<void>;
  toggleTodayHabit: (key: HabitKey) => Promise<void>;
}

const EMPTY_PROFILE: UserProfile = createDefaultProfile("", "Athlete");

function makeEmptyMetrics(dateKey: string, goalMl: number): DailyMetrics {
  return {
    dateKey,
    hydrationMl: 0,
    hydrationGoalMl: goalMl,
    habits: { ...DEFAULT_HABITS },
  };
}

const emptySubscribe = () => () => {};
const FALLBACK_DATE_KEY = "2026-01-01";

function useTodayKey(): string {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => getKolkataDateKey(new Date()),
    () => FALLBACK_DATE_KEY
  );
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const firebaseConfigured = React.useMemo(() => isFirebaseConfigured(), []);
  const todayKey = useTodayKey();
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile>(EMPTY_PROFILE);
  const [authLoading, setAuthLoading] = React.useState<boolean>(firebaseConfigured);
  const [dataLoading, setDataLoading] = React.useState<boolean>(false);
  const [dataError, setDataError] = React.useState<string | null>(null);
  const [todayFoodLogs, setTodayFoodLogs] = React.useState<FoodLogDocument[]>([]);
  const [todayMetrics, setTodayMetrics] = React.useState<DailyMetrics>(() =>
    makeEmptyMetrics(todayKey, DEFAULT_PROFILE_GOALS.hydrationGoalMl)
  );
  const [weightLogs, setWeightLogs] = React.useState<WeightLog[]>([]);

  const loadUserData = React.useCallback(
    async (activeUser: User) => {
      setDataLoading(true);
      setDataError(null);
      try {
        const loadedProfile = await ensureUserProfile(
          activeUser.uid,
          activeUser.email || "",
          activeUser.displayName || undefined
        );
        setProfile(loadedProfile);

        const [logs, metrics, weights] = await Promise.all([
          getFoodLogsByDate(activeUser.uid, todayKey),
          getDailyMetrics(activeUser.uid, todayKey, loadedProfile.hydrationGoalMl),
          getWeightLogs(activeUser.uid),
        ]);
        setTodayFoodLogs(logs);
        setTodayMetrics(metrics);
        setWeightLogs(weights);
      } catch (err) {
        setDataError(
          err instanceof Error
            ? err.message
            : "Unable to load your data from Firestore."
        );
      } finally {
        setDataLoading(false);
      }
    },
    [todayKey]
  );

  React.useEffect(() => {
    if (!firebaseConfigured) {
      return;
    }
    const auth = getFirebaseAuth();
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const allowedEmail = getAllowedOwnerEmail();
        if (
          allowedEmail &&
          firebaseUser.email?.toLowerCase() !== allowedEmail
        ) {
          await firebaseSignOut(auth);
          setUser(null);
          setDataError("This private deployment is restricted to the owner account.");
          setAuthLoading(false);
          return;
        }
        await loadUserData(firebaseUser);
      } else {
        setProfile(EMPTY_PROFILE);
        setTodayFoodLogs([]);
        setTodayMetrics(
          makeEmptyMetrics(todayKey, DEFAULT_PROFILE_GOALS.hydrationGoalMl)
        );
        setWeightLogs([]);
        setDataError(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, [firebaseConfigured, loadUserData, todayKey]);

  const signIn = React.useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error(
        "Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* values to .env.local."
      );
    }
    const normalized = email.trim().toLowerCase();
    const allowedEmail = getAllowedOwnerEmail();
    if (allowedEmail && normalized !== allowedEmail) {
      throw new Error("This account is not authorized for this private deployment.");
    }
    await signInWithEmailAndPassword(auth, normalized, password);
  }, []);

  const signUp = React.useCallback(
    async (email: string, password: string, displayName: string) => {
      const auth = getFirebaseAuth();
      if (!auth) {
        throw new Error(
          "Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* values to .env.local."
        );
      }
      const normalized = email.trim().toLowerCase();
      const allowedEmail = getAllowedOwnerEmail();
      if (allowedEmail && normalized !== allowedEmail) {
        throw new Error("Account creation is restricted to the configured owner email.");
      }
      const cred = await createUserWithEmailAndPassword(auth, normalized, password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      await ensureUserProfile(cred.user.uid, normalized, displayName.trim());
    },
    []
  );

  const signOut = React.useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = React.useCallback(async () => {
    if (!user) return;
    const loaded = await ensureUserProfile(
      user.uid,
      user.email || "",
      user.displayName || undefined
    );
    setProfile(loaded);
  }, [user]);

  const refreshTodayData = React.useCallback(async () => {
    if (!user) return;
    await loadUserData(user);
  }, [user, loadUserData]);

  const updateProfileData = React.useCallback(
    async (updates: Partial<Omit<UserProfile, "createdAt">>) => {
      if (!user) {
        throw new Error("Sign in to save your profile settings.");
      }
      await saveUserProfile(user.uid, updates);
      setProfile((prev) => ({
        ...prev,
        ...updates,
        notifications: updates.notifications
          ? { ...prev.notifications, ...updates.notifications }
          : prev.notifications,
      }));
      if (updates.hydrationGoalMl !== undefined) {
        setTodayMetrics((prev) => ({
          ...prev,
          hydrationGoalMl: updates.hydrationGoalMl!,
        }));
      }
    },
    [user]
  );

  const setTodayHydration = React.useCallback(
    async (hydrationMl: number) => {
      if (!user) {
        throw new Error("Sign in to track hydration.");
      }
      const clamped = Math.max(0, Math.min(20000, Math.round(hydrationMl)));
      setTodayMetrics((prev) => ({ ...prev, hydrationMl: clamped }));
      await saveHydration(user.uid, todayKey, clamped, profile.hydrationGoalMl);
    },
    [user, todayKey, profile.hydrationGoalMl]
  );

  const toggleTodayHabit = React.useCallback(
    async (key: HabitKey) => {
      if (!user) {
        throw new Error("Sign in to track daily habits.");
      }
      const nextHabits: Record<HabitKey, boolean> = {
        ...todayMetrics.habits,
        [key]: !todayMetrics.habits[key],
      };
      setTodayMetrics((prev) => ({ ...prev, habits: nextHabits }));
      await saveHabitState(user.uid, todayKey, nextHabits, profile.hydrationGoalMl);
    },
    [user, todayKey, todayMetrics.habits, profile.hydrationGoalMl]
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      firebaseConfigured,
      user,
      profile,
      authLoading,
      dataLoading,
      dataError,
      todayKey,
      todayFoodLogs,
      todayMetrics,
      weightLogs,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      refreshTodayData,
      updateProfileData,
      setTodayHydration,
      toggleTodayHabit,
    }),
    [
      firebaseConfigured,
      user,
      profile,
      authLoading,
      dataLoading,
      dataError,
      todayKey,
      todayFoodLogs,
      todayMetrics,
      weightLogs,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      refreshTodayData,
      updateProfileData,
      setTodayHydration,
      toggleTodayHabit,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
