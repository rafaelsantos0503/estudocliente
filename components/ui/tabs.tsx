"use client"

import * as React from "react"
import { cn } from "@/lib/cn"

type TabsContextValue = {
  value: string
  onValueChange: (value: string) => void
}

const TabsContext = React.createContext<TabsContextValue | null>(null)

export type TabsProps = {
  value: string
  onValueChange: (value: string) => void
  className?: string
  children: React.ReactNode
}

export function Tabs({ value, onValueChange, className, children }: TabsProps) {
  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  )
}

export function TabsList({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex w-full items-center rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-1",
        className,
      )}
      {...props}
    />
  )
}

export function TabsTrigger({
  value,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { value: string }) {
  const ctx = useTabsContext()
  const active = ctx.value === value

  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      className={cn(
        "flex-1 rounded-md px-3 py-2 text-ui font-semibold transition",
        active ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
        className,
      )}
      onClick={() => ctx.onValueChange(value)}
      {...props}
    />
  )
}

export function TabsContent({
  value,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { value: string }) {
  const ctx = useTabsContext()
  if (ctx.value !== value) return null
  return <div role="tabpanel" className={cn("mt-4", className)} {...props} />
}

function useTabsContext() {
  const ctx = React.useContext(TabsContext)
  if (!ctx) throw new Error("Tabs components must be used within <Tabs />")
  return ctx
}

