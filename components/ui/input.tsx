"use client"

import * as React from "react"
import { cn } from "@/lib/cn"

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-ui text-text shadow-sm outline-none transition",
        "placeholder:text-muted focus:border-brand-blue focus:ring-2 focus:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
})
Input.displayName = "Input"

