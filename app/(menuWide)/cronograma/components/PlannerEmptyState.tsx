"use client"

import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"

type PlannerEmptyStateVariant = "card" | "compact"

type PlannerEmptyStateProps = {
  variant?: PlannerEmptyStateVariant
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

export const PlannerEmptyState = ({
  variant = "card",
  title,
  description,
  actionLabel,
  onAction,
  className,
}: PlannerEmptyStateProps) => {
  const hasAction = Boolean(actionLabel && onAction)
  const isTitleOnly = !description && !hasAction

  if (variant === "compact") {
    return (
      <div className={cn("text-[11px] text-muted", className)}>
        {title}
        {description ? ` ${description}` : ""}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-[420px] gap-3",
          isTitleOnly ? "items-center justify-center text-center" : "items-start text-left",
        )}
      >
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-blue/10 text-brand-blue",
            !isTitleOnly && "mt-0.5",
          )}
        >
          <i className="fas fa-circle-info" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-text">{title}</div>
          {description ? <div className="mt-1 text-xs text-muted">{description}</div> : null}
          {hasAction ? (
            <div className="mt-3">
              <Button size="sm" className="rounded-full" onClick={onAction}>
                {actionLabel}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
