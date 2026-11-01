"use client"

import type { ReactElement, ReactNode } from "react"
import React, { cloneElement, createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/cn"

type SheetContextValue = {
  open: boolean
  setOpen: (open: boolean) => void
}

const SheetContext = createContext<SheetContextValue | null>(null)

export function Sheet({
  children,
  open: openProp,
  onOpenChange,
}: {
  children: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const open = openProp ?? uncontrolledOpen

  const setOpen = (next: boolean) => {
    onOpenChange?.(next)
    if (openProp === undefined) setUncontrolledOpen(next)
  }

  const value = useMemo<SheetContextValue>(() => ({ open, setOpen }), [open])

  return <SheetContext.Provider value={value}>{children}</SheetContext.Provider>
}

export function SheetTrigger({ children, asChild }: { children: ReactElement<any>; asChild?: boolean }) {
  const ctx = useSheetContext()
  const child = children
  const childOnClick = (child.props as any)?.onClick as ((event: unknown) => void) | undefined

  const nextProps: Record<string, any> = {
    onClick: (event: any) => {
      childOnClick?.(event)
      ctx.setOpen(true)
    },
    "aria-haspopup": "dialog" as const,
    "aria-expanded": ctx.open,
  }

  return asChild ? clone(child, nextProps) : <button type="button" {...nextProps}>{child}</button>
}

export function SheetClose({ children, asChild }: { children: ReactElement<any>; asChild?: boolean }) {
  const ctx = useSheetContext()
  const child = children
  const childOnClick = (child.props as any)?.onClick as ((event: unknown) => void) | undefined

  const nextProps: Record<string, any> = {
    onClick: (event: any) => {
      childOnClick?.(event)
      ctx.setOpen(false)
    },
  }

  return asChild ? clone(child, nextProps) : <button type="button" {...nextProps}>{child}</button>
}

export function SheetContent({
  children,
  side = "right",
  className,
}: {
  children: ReactNode
  side?: "right" | "left"
  className?: string
}) {
  const ctx = useSheetContext()
  const contentRef = useRef<HTMLDivElement | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!ctx.open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") ctx.setOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [ctx])

  useEffect(() => {
    if (!ctx.open) return
    const prev = document.activeElement as HTMLElement | null
    contentRef.current?.focus()
    return () => prev?.focus?.()
  }, [ctx.open])

  if (!mounted || !ctx.open) return null

  return createPortal(
    <div className="fixed inset-0 z-[1500]">
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => ctx.setOpen(false)}
      />
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn(
          "absolute top-0 h-full w-[min(420px,92vw)] border border-border bg-surface-modal shadow-lg outline-none",
          side === "right" ? "right-0" : "left-0",
          className,
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5 p-4", className)} {...props} />
}

export function SheetTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-h6 font-semibold text-text", className)} {...props} />
}

export function SheetDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-small text-muted", className)} {...props} />
}

export function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-end gap-2 p-4", className)} {...props} />
}

function useSheetContext() {
  const ctx = useContext(SheetContext)
  if (!ctx) throw new Error("Sheet components must be used within <Sheet />")
  return ctx
}

function clone(element: ReactElement, props: Record<string, any>) {
  return cloneElement(element, props)
}
