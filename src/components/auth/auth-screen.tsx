"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Leaf, Lock, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AuthScreen() {
  const router = useRouter();
  const { firebaseConfigured, user, signIn, signUp } = useAuth();
  const [mode, setMode] = React.useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await signIn(email, password);
      } else {
        await signUp(email, password, displayName);
      }
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Check your credentials."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[20px] bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] shadow-[0_0_40px_rgba(200,241,105,0.28)]">
          <Leaf className="h-7 w-7 stroke-[2.2]" />
        </div>
        <h1 className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
          BULKUP
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Private vegetarian nutrition & lean gain tracker
        </p>
      </div>

      {!firebaseConfigured && (
        <Card className="mb-5 border-amber-400/25 bg-amber-400/[0.06] p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-1 text-xs leading-relaxed text-amber-100/90">
              <p className="font-semibold text-amber-200">
                Firebase environment not connected yet
              </p>
              <p className="text-amber-100/75">
                Copy <code className="rounded bg-black/40 px-1.5 py-0.5">.env.local.example</code>{" "}
                to <code className="rounded bg-black/40 px-1.5 py-0.5">.env.local</code> and add
                your Firebase web app keys to enable authentication and Cloud Firestore sync.
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                mode === "signin"
                  ? "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                mode === "signup"
                  ? "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Create Account
            </button>
          </div>
          <Badge variant="lime">
            <Lock className="h-3 w-3" /> Private
          </Badge>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">Name</Label>
              <Input
                id="auth-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="auth-email">Email</Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="auth-password">Password</Label>
            <Input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={6}
              required
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#ff6b6b]/30 bg-[#ff6b6b]/10 p-3 text-xs text-[#ff9b9b]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="lime"
            size="lg"
            className="w-full"
            disabled={submitting || !firebaseConfigured}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === "signin" ? "Signing in..." : "Creating account..."}
              </>
            ) : mode === "signin" ? (
              "Sign in to BULKUP"
            ) : (
              "Create personal account"
            )}
          </Button>
        </form>

        <div className="mt-5 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-4 text-[11px] text-[var(--text-muted)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-lime)]" />
          <span>Secured with Firebase Authentication & owner-only Firestore rules.</span>
        </div>
      </Card>
    </div>
  );
}
