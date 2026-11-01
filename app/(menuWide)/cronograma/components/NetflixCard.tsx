"use client"

import { cn } from "@/lib/cn"

type NetflixCardProps = {
  title: string
  imageUrl?: string | null
  subtitle?: string | null
  selected?: boolean
  disabled?: boolean
  centerTitle?: boolean
  backgroundClassName?: string
  aspect?: "wide" | "poster"
  size?: "md" | "sm"
  muted?: boolean
  className?: string
  imageClassName?: string
  titleClassName?: string
  subtitleClassName?: string
  stretch?: boolean
  onClick?: () => void
}

export const NetflixCard = ({
  title,
  imageUrl,
  subtitle,
  selected,
  disabled,
  centerTitle,
  backgroundClassName,
  aspect = "wide",
  size = "md",
  muted,
  className,
  imageClassName,
  titleClassName,
  subtitleClassName,
  stretch,
  onClick,
}: NetflixCardProps) => {
  const resolvedImageUrl = imageUrl ?? undefined
  const hasImage = Boolean(resolvedImageUrl)
  const sizeClass = stretch
    ? aspect === "poster"
      ? "w-full aspect-[2/3]"
      : "w-full aspect-[16/9]"
    : aspect === "poster"
      ? size === "sm"
        ? "w-[130px] sm:w-[150px] aspect-[2/3]"
        : "w-[180px] sm:w-[200px] aspect-[2/3]"
      : size === "sm"
        ? "w-[160px] sm:w-[180px] aspect-[16/9]"
        : "w-[220px] sm:w-[240px] aspect-[16/9]"
  const shouldExpandFooter = !centerTitle && !disabled
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group relative min-w-0 overflow-hidden rounded-2xl border shadow-sm transition-all duration-300 ease-out",
        stretch ? "" : "flex-none",
        sizeClass,
        muted ? "grayscale opacity-60" : null,
        className,
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40",
        disabled ? "opacity-60 cursor-not-allowed" : "hover:-translate-y-1 hover:shadow-lg",
        selected ? "border-emerald-400 ring-2 ring-emerald-400" : "border-white/30",
      )}
    >
      {hasImage ? (
        <img
          src={resolvedImageUrl}
          alt={title}
          loading="lazy"
          className={cn("absolute inset-0 h-full w-full object-cover", imageClassName)}
        />
      ) : (
        <div
          className={cn(
            "absolute inset-0",
            backgroundClassName ??
              "bg-[linear-gradient(135deg,rgba(15,23,42,0.92),rgba(51,65,85,0.85))]",
          )}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/25 to-transparent" />
      {centerTitle ? (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center">
          <div
            className={cn(
              "max-w-full text-small font-semibold uppercase leading-tight whitespace-normal break-words text-white drop-shadow-sm",
              titleClassName,
            )}
          >
            {title}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "absolute bottom-3 left-3 right-3 max-h-16 overflow-hidden transition-[max-height] duration-300 ease-out",
            shouldExpandFooter && "group-hover:max-h-full",
          )}
        >
          <div
            className={cn(
              "line-clamp-2 text-small font-semibold uppercase leading-tight whitespace-normal break-words text-white group-hover:line-clamp-none",
              titleClassName,
            )}
          >
            {title}
          </div>
          {subtitle ? (
            <div
              className={cn(
                "line-clamp-1 text-micro leading-tight whitespace-normal break-words text-white/70 group-hover:line-clamp-none",
                subtitleClassName,
              )}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
      )}
      {selected ? (
        <div className="absolute top-3 right-3 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
          Selecionado
        </div>
      ) : null}
    </button>
  )
}
