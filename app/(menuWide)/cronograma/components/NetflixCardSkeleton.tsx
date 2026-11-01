"use client"

import { cn } from "@/lib/cn"

type NetflixCardSkeletonProps = {
  aspect?: "wide" | "poster"
  className?: string
  stretch?: boolean
}

export const NetflixCardSkeleton = ({
  aspect = "wide",
  className,
  stretch,
}: NetflixCardSkeletonProps) => {
  const sizeClass = stretch
    ? aspect === "poster"
      ? "w-full aspect-[2/3]"
      : "w-full aspect-[16/9]"
    : aspect === "poster"
      ? "w-[180px] sm:w-[200px] aspect-[2/3]"
      : "w-[220px] sm:w-[240px] aspect-[16/9]"
  return (
    <div
      className={cn(
        "relative min-w-0 overflow-hidden rounded-2xl border border-white/30 shadow-sm",
        "bg-[linear-gradient(135deg,rgba(15,23,42,0.18),rgba(15,23,42,0.32))] animate-pulse",
        stretch ? "" : "flex-none",
        sizeClass,
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-slate-900/10 to-transparent" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      </div>
      <div className="absolute bottom-4 left-4 right-12 h-3 rounded-full bg-white/20" />
      <div className="absolute bottom-8 left-4 right-24 h-2 rounded-full bg-white/15" />
    </div>
  )
}
