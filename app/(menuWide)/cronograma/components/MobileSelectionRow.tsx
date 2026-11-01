"use client"

import { CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/cn"

type MobileSelectionRowProps = {
  title: string
  subtitle?: string | null
  imageUrl?: string | null
  selected?: boolean
  disabled?: boolean
  onClick?: () => void
}

export const MobileSelectionRow = ({
  title,
  subtitle,
  imageUrl,
  selected,
  disabled,
  onClick,
}: MobileSelectionRowProps) => {
  const normalizedSubtitle = subtitle?.trim() || null
  const imageInitial = title.trim().charAt(0).toUpperCase()
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30",
        selected
          ? "border-brand-blue/45 bg-brand-blue/10 shadow-[0_0_0_1px_rgba(79,107,255,0.24)]"
          : "border-border bg-[color:var(--ds-surface)]",
        disabled ? "cursor-not-allowed opacity-60" : "hover:border-brand-blue/40",
      )}
    >
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-[color:var(--ds-surface-3)]">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-small font-semibold text-muted">
            {imageInitial}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "line-clamp-2 break-words text-[15px] font-semibold leading-tight",
            selected ? "text-brand-blue" : "text-text",
          )}
        >
          {title}
        </div>
        {normalizedSubtitle ? (
          <div className="mt-0.5 line-clamp-1 break-words text-xs leading-tight text-muted">
            {normalizedSubtitle}
          </div>
        ) : null}
      </div>
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors",
          selected
            ? "border-brand-blue bg-brand-blue text-white"
            : "border-border bg-[color:var(--ds-surface-3)] text-transparent",
        )}
        aria-hidden="true"
      >
        <CheckCircle2 className={cn("h-4 w-4", selected ? "opacity-100" : "opacity-0")} />
      </span>
    </button>
  )
}
