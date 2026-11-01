"use client"

import { cn } from "@/lib/cn"

type CronogramaMetricRingProps = {
  label: string
  valueLabel: string
  goalLabel: string
  progress: number
  color: string
  size?: "md" | "sm"
  className?: string
}

const clampPercent = (value: number) => {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value * 100)))
}

export function CronogramaMetricRing({
  label,
  valueLabel,
  goalLabel,
  progress,
  color,
  size = "md",
  className,
}: CronogramaMetricRingProps) {
  const radius = size === "sm" ? 20 : 22
  const strokeWidth = size === "sm" ? 5 : 6
  const circumference = 2 * Math.PI * radius
  const percent = clampPercent(progress)
  const dashOffset = circumference - (percent / 100) * circumference

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <svg
        viewBox="0 0 52 52"
        className={cn("shrink-0", size === "sm" ? "h-12 w-12" : "h-14 w-14")}
        role="img"
        aria-label={`${label} ${percent}%`}
      >
        <circle cx="26" cy="26" r={radius} fill="none" stroke="rgba(30,42,79,0.14)" strokeWidth={strokeWidth} />
        <circle
          cx="26"
          cy="26"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 26 26)"
        />
      </svg>

      <div className="min-w-0">
        <div
          className={cn(
            "font-semibold uppercase tracking-wide text-muted",
            size === "sm" ? "text-tiny" : "text-micro",
          )}
        >
          {label}
        </div>
        <div className="flex items-baseline gap-1">
          <span
            className={cn(
              "font-bold tabular-nums text-text",
              size === "sm" ? "text-h5" : "text-h4",
            )}
          >
            {valueLabel}
          </span>
          <span className={cn("font-semibold text-muted", size === "sm" ? "text-body" : "text-title")}>
            {goalLabel}
          </span>
        </div>
      </div>
    </div>
  )
}
