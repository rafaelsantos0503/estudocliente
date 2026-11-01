"use client"

export const MobileSelectionRowSkeleton = () => {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-[color:var(--ds-surface)] px-3.5 py-3">
      <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
        <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
      </div>
      <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
    </div>
  )
}
