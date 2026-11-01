import * as React from "react"
import { cn } from "@/lib/cn"

export type ProgressProps = React.HTMLAttributes<HTMLDivElement> & {
  value?: number
}

export const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, ...props }, ref) => {
    const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

    return (
      <div
        ref={ref}
        className={cn("relative h-2 w-full overflow-hidden rounded-full bg-border", className)}
        {...props}
      >
        <div
          className="h-full w-full origin-left bg-brand-gradient transition-transform"
          style={{ transform: `scaleX(${clamped / 100})` }}
        />
      </div>
    )
  },
)
Progress.displayName = "Progress"
