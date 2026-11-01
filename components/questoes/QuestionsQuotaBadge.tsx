"use client"

import { cn } from "@/lib/cn"

type QuestionsQuotaBadgeProps = {
  loading: boolean
  used: number | null
  limit: number | null
  className?: string
}

export function QuestionsQuotaBadge({ loading, used, limit, className }: QuestionsQuotaBadgeProps) {
  const hasQuota =
    typeof used === "number" && Number.isFinite(used) && typeof limit === "number" && Number.isFinite(limit)
  const safeUsed = hasQuota ? Math.max(0, Math.floor(used)) : 0
  const safeLimit = hasQuota ? Math.max(1, Math.floor(limit)) : 1
  const usagePercent = hasQuota ? Math.min(100, Math.round((safeUsed / safeLimit) * 100)) : 0
  const valueLabel = hasQuota
    ? `${safeUsed.toLocaleString("pt-BR")}/${safeLimit.toLocaleString("pt-BR")}`
    : loading
      ? "..."
      : "-- / --"

  return (
    <div
      aria-live="polite"
      className={cn(
        "flex items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 shadow-lg backdrop-blur-sm",
        className,
      )}
    >
      <div
        className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E8E8EC]"
        role="progressbar"
        aria-label="Uso do limite de questões"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={usagePercent}
      >
        <span
          className={cn(
            "block h-full rounded-full bg-[#606168] transition-all duration-500",
            loading && "animate-pulse",
          )}
          style={{ width: `${usagePercent}%` }}
        />
      </div>
      <span className="font-sans text-xs text-muted-foreground">{valueLabel}</span>
    </div>
  )
}
