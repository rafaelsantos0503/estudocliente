"use client"

import { cn } from "@/lib/cn"
import { CRONOGRAMA_RELAX_EMPTY_COPY } from "./cronograma-empty-copy"

type CronogramaRelaxEmptyStateProps = {
  className?: string
  imageClassName?: string
  copyClassName?: string
}

export function CronogramaRelaxEmptyState({
  className,
  imageClassName,
  copyClassName,
}: CronogramaRelaxEmptyStateProps) {
  return (
    <div className={cn("mx-auto flex max-w-[360px] flex-col items-center text-center", className)}>
      <img
        src="/images/day-plans-relax-empty.svg"
        alt=""
        aria-hidden="true"
        className={cn("h-auto w-[200px] max-w-full", imageClassName)}
        loading="lazy"
      />
      <p className={cn("mt-4 text-[14px] font-medium leading-6 text-[var(--label-secondary)]", copyClassName)}>
        {CRONOGRAMA_RELAX_EMPTY_COPY}
      </p>
    </div>
  )
}
