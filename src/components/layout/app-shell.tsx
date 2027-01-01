"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  UtensilsCrossed,
  CalendarDays,
  Plus,
  TrendingUp,
  User,
  Leaf,
  LogIn,
  LogOut,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";

const SIDEBAR_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/meals", label: "Meals", icon: UtensilsCrossed },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  { href: "/profile", label: "Profile", icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, firebaseConfigured, signOut, dataError } = useAuth();
  const isLoginRoute = pathname === "/login";

  if (isLoginRoute) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <div className="min-h-screen w-full md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[248px] md:shrink-0 md:flex-col md:border-r md:border-[var(--border-subtle)] md:bg-[#0B0D0B]/95 md:px-4 md:py-6">
        <Link href="/" className="mb-8 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_0_24px_rgba(200,241,105,0.22)]">
            <Leaf className="h-5 w-5 stroke-[2.3]" />
          </div>
          <div>
            <p className="text-base font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              BULKUP
            </p>
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Vegetarian nutrition
            </p>
          </div>
        </Link>

        <nav className="flex flex-1 flex-col gap-1.5" aria-label="Primary navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-medium transition-all duration-150",
                  active
                    ? "bg-[var(--accent-lime-muted)] text-[var(--accent-lime)] border border-[var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)] border border-transparent"
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.9} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <Link
            href="/log"
            className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent-lime)] px-4 py-3 text-sm font-semibold text-[var(--accent-lime-ink)] shadow-[0_0_28px_rgba(200,241,105,0.22)] transition-all hover:bg-[var(--accent-lime-bright)] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 stroke-[2.6]" />
            <span>Add Food</span>
          </Link>
        </nav>

        <div className="mt-auto border-t border-[var(--border-subtle)] pt-4">
          {user ? (
            <div className="space-y-2.5 px-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {user.displayName || "Personal Account"}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-white/[0.05] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-lime)]"
            >
              <LogIn className="h-3.5 w-3.5" />
              {firebaseConfigured ? "Sign in" : "Connect Firebase"}
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col">
        {!firebaseConfigured && (
          <div className="border-b border-amber-400/20 bg-amber-400/[0.06] px-4 py-2 text-center text-[11px] text-amber-200/90 md:px-8">
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Firebase is not connected yet — add keys to{" "}
              <code className="rounded bg-black/40 px-1 py-0.5">.env.local</code> to enable
              sign-in and Firestore sync.
            </span>
          </div>
        )}

        {dataError && (
          <div className="border-b border-[#ff6b6b]/25 bg-[#ff6b6b]/10 px-4 py-2 text-center text-xs text-[#ff9b9b] md:px-8">
            {dataError}
          </div>
        )}

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
          {children}
        </main>
      </div>

      {/* Mobile Floating Bottom Navigation (Reference-inspired pill bar + central lime + button) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-safe md:hidden pointer-events-none"
      >
        <div className="pointer-events-auto mx-auto flex max-w-[420px] items-center justify-between rounded-[28px] border border-white/[0.1] bg-[#131513]/92 px-3 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl">
          <MobileNavLink href="/" label="Home" icon={Home} active={pathname === "/"} />
          <MobileNavLink
            href="/meals"
            label="Meals"
            icon={UtensilsCrossed}
            active={pathname.startsWith("/meals")}
          />

          {/* Central Floating Lime Add Food Button */}
          <Link
            href="/log"
            aria-label="Add food"
            className={cn(
              "relative -mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_8px_28px_rgba(200,241,105,0.42)] ring-4 ring-[#080908] transition-transform duration-150 active:scale-95 hover:bg-[var(--accent-lime-bright)]",
              pathname.startsWith("/log") && "scale-105 bg-[var(--accent-lime-bright)]"
            )}
          >
            <Plus className="h-6 w-6 stroke-[2.6]" />
          </Link>

          <MobileNavLink
            href="/progress"
            label="Progress"
            icon={TrendingUp}
            active={pathname.startsWith("/progress")}
          />
          <MobileNavLink
            href="/profile"
            label="Profile"
            icon={User}
            active={pathname.startsWith("/profile")}
          />
        </div>
      </nav>
    </div>
  );
}

function MobileNavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex w-14 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition-colors",
        active ? "text-[var(--accent-lime)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
      )}
    >
      <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.3 : 1.9} />
      <span className="text-[10px] font-semibold tracking-wide">{label}</span>
    </Link>
  );
}
