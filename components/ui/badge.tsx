import * as React from "react"
import { cn } from "@/lib/cn"

type BadgeVariant = "default" | "secondary" | "outline"

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant
}

const variantClasses: Record<BadgeVariant, string> = {
  default: "bg-brand-gradient text-white",
  secondary: "bg-[color:var(--ds-surface-2)] text-text",
  outline: "border border-border bg-transparent text-text",
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-ui font-medium",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  )
}
