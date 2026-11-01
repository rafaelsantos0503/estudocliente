"use client"

import * as React from "react"
import { cn } from "@/lib/cn"

export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type="checkbox"
        className={cn(
          "h-4 w-4 rounded border border-border bg-surface accent-[color:var(--ds-primary)]",
          "shadow-sm transition focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    )
  },
)
Checkbox.displayName = "Checkbox"

