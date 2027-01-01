"use client";

import { formatNumber } from "@/lib/utils";

interface CalorieRingProps {
  consumed: number;
  goal: number;
  size?: number;
  strokeWidth?: number;
}

export function CalorieRing({
  consumed,
  goal,
  size = 188,
  strokeWidth = 15,
}: CalorieRingProps) {
  const safeGoal = Math.max(1, goal);
  const progress = Math.min(1, Math.max(0, consumed / safeGoal));
  const remaining = Math.max(0, safeGoal - consumed);
  const over = Math.max(0, consumed - safeGoal);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-label={`Calorie progress: ${formatNumber(consumed)} of ${formatNumber(goal)} kcal`}
      >
        <defs>
          <filter id="limeGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent-lime)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          filter={progress > 0 ? "url(#limeGlow)" : undefined}
          className="transition-all duration-700 ease-out"
        />
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Consumed
        </span>
        <div className="mt-0.5 flex items-baseline justify-center gap-1">
          <span className="num-tabular text-[28px] font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
            {formatNumber(consumed)}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            kcal
          </span>
        </div>

        <div className="my-2.5 h-px w-16 bg-white/10" />

        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          {over > 0 ? "Over goal" : "Remaining"}
        </span>
        <div className="mt-0.5 flex items-baseline justify-center gap-1">
          <span
            className={`num-tabular text-[18px] font-semibold leading-none ${
              over > 0 ? "text-amber-300" : "text-[var(--accent-lime)]"
            }`}
          >
            {formatNumber(over > 0 ? over : remaining)}
          </span>
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            kcal
          </span>
        </div>
      </div>
    </div>
  );
}
