import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "lime" | "outline" | "muted";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide",
        variant === "lime" &&
          "bg-[var(--accent-lime-muted)] text-[var(--accent-lime)] border border-[var(--border-strong)]",
        variant === "default" &&
          "bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]",
        variant === "outline" &&
          "border border-white/15 text-[var(--text-secondary)]",
        variant === "muted" && "bg-white/[0.05] text-[var(--text-muted)]",
        className
      )}
      {...props}
    />
  );
}
