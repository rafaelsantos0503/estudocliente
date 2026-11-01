"use client"

import { Check, Loader2 } from "lucide-react"
import { cn } from "@/lib/cn"

type CronogramaQuickCompleteCircleProps = {
  completed?: boolean
  saving?: boolean
  onClick?: () => void
  accentColor?: string
  size?: "sm" | "md"
  ariaLabel: string
  className?: string
}

export function CronogramaQuickCompleteCircle({
  completed = false,
  saving = false,
  onClick,
  accentColor = "var(--accent)",
  size = "md",
  ariaLabel,
  className,
}: CronogramaQuickCompleteCircleProps) {
  const dimensions = size === "sm" ? "h-8 w-8" : "h-9 w-9"
  const iconSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"

  if (completed) {
    return (
      <span
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-[#23a55a] text-white",
          dimensions,
          className,
        )}
      >
        <Check className={iconSize} />
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || saving}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center justify-center rounded-full border-2 bg-transparent transition disabled:cursor-default disabled:opacity-60",
        dimensions,
        className,
      )}
      style={{
        borderColor: accentColor,
        color: accentColor,
      }}
    >
      {saving ? <Loader2 className={cn(iconSize, "animate-spin")} /> : null}
    </button>
  )
}
