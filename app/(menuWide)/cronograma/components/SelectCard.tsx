"use client"

import { cn } from "@/lib/cn"

type SelectCardProps = {
  title: string
  imageUrl?: string | null
  subtitle?: string | null
  selected?: boolean
  muted?: boolean
  disabled?: boolean
  staticCard?: boolean
  aspect?: "auto" | "poster" | "wide"
  className?: string
  onClick?: () => void
  loading?: boolean
}

export const SelectCard = ({
  title,
  imageUrl,
  subtitle,
  selected,
  muted,
  disabled,
  staticCard,
  aspect = "auto",
  className,
  onClick,
  loading = false,
}: SelectCardProps) => {
  const hasImage = Boolean(imageUrl)
  const isStatic = Boolean(staticCard)
  const allowHover = !isStatic && !disabled
  const cursorClass = isStatic
    ? "cursor-default"
    : disabled
      ? "cursor-not-allowed opacity-50"
      : "cursor-pointer"
  const aspectClass =
    aspect === "poster" ? "aspect-[2/3]" : aspect === "wide" ? "aspect-[16/9]" : ""
  const Component = isStatic ? "div" : "button"
  return (
    <Component
      {...(!isStatic
        ? {
            type: "button" as const,
            disabled,
            onClick,
          }
        : {})}
      className={cn(
        "group relative flex min-h-[140px] w-full items-end overflow-hidden rounded-2xl border border-border p-4 text-left transition",
        aspectClass,
        selected
          ? "border-brand-purple shadow-[0_0_0_2px_rgba(122,77,255,0.2)]"
          : allowHover
            ? "hover:border-brand-purple/40"
            : "",
        muted && !selected ? "opacity-60 grayscale" : "",
        cursorClass,
        className,
      )}
      aria-disabled={isStatic || disabled}
      aria-busy={loading}
      tabIndex={isStatic ? -1 : undefined}
    >
      <div className="absolute inset-0">
        {hasImage ? (
          <div
            className="h-full w-full bg-cover bg-center transition duration-300 group-hover:scale-[1.02]"
            style={{ backgroundImage: `url(${imageUrl})` }}
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-slate-600/80 via-slate-500/80 to-slate-700/80" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
      </div>
      <div className="relative z-10">
        <div className="text-sm font-semibold text-white">{title}</div>
        {subtitle ? <div className="text-xs text-white/70">{subtitle}</div> : null}
      </div>
      {loading ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/30">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/60 border-t-white" />
        </div>
      ) : null}
    </Component>
  )
}
