"use client"

import { Loader2 } from "lucide-react"
import { cn } from "@/lib/cn"

type CronogramaMobileViewLoaderProps = {
  className?: string
  label?: string
}

export function CronogramaMobileViewLoader({
  className,
  label = "Carregando sessões...",
}: CronogramaMobileViewLoaderProps) {
  return (
    <div className={cn("flex min-h-[220px] items-center justify-center px-4 py-10", className)}>
      <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--label-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  )
}
