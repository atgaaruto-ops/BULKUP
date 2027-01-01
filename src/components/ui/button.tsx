import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-lime)]/60 disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98] cursor-pointer",
  {
    variants: {
      variant: {
        lime: "bg-[var(--accent-lime)] text-[var(--accent-lime-ink)] hover:bg-[var(--accent-lime-bright)] shadow-[0_0_24px_rgba(200,241,105,0.2)]",
        secondary:
          "bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)] hover:border-white/15",
        ghost:
          "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.06]",
        outline:
          "border border-[var(--border-strong)] bg-[var(--accent-lime-muted)] text-[var(--accent-lime)] hover:bg-[var(--accent-lime)]/20",
        danger:
          "bg-[#ff6b6b]/12 text-[#ff8787] border border-[#ff6b6b]/25 hover:bg-[#ff6b6b]/20",
      },
      size: {
        default: "h-11 px-4",
        sm: "h-9 px-3 rounded-xl text-xs",
        lg: "h-12 px-6 text-[15px]",
        icon: "h-10 w-10 rounded-full",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
