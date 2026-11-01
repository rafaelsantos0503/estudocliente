"use client"

import { type ComponentType } from "react"
import { cn } from "@/lib/cn"

type ContestBottomMetaItemProps = {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
  iconContainerClassName?: string
  iconClassName?: string
}

export const ContestBottomMetaItem = ({
  icon: Icon,
  label,
  value,
  iconContainerClassName,
  iconClassName,
}: ContestBottomMetaItemProps) => {
  return (
    <div className="flex items-center gap-2">
      <div
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[color:var(--ds-surface)]",
          iconContainerClassName,
        )}
      >
        <Icon className={cn("h-3.5 w-3.5 text-muted", iconClassName)} />
      </div>
      <div className="flex flex-col">
        <span className="text-[0.6875rem] leading-none text-muted">{label}</span>
        <span className="text-xs font-medium leading-snug text-text">{value}</span>
      </div>
    </div>
  )
}
