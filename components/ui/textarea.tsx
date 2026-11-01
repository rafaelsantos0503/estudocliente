"use client"

import * as React from "react"
import { cn } from "@/lib/cn"

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-32 w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-ui text-text shadow-sm outline-none transition",
        "placeholder:text-muted focus:border-brand-blue focus:ring-2 focus:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

