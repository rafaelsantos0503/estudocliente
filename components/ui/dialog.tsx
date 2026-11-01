"use client"

import type { ReactNode } from "react"
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
import { cn } from "@/lib/cn"

type DialogContextValue = {
  open: boolean
  setOpen: (open: boolean) => void
}

const DialogContext = createContext<DialogContextValue | null>(null)

export function Dialog({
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

  const value = useMemo<DialogContextValue>(() => ({ open, setOpen }), [open])
  return <DialogContext.Provider value={value}>{children}</DialogContext.Provider>
}

export function DialogContent({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const ctx = useDialogContext()
  const contentRef = useRef<HTMLDivElement | null>(null)
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [shouldRender, setShouldRender] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (ctx.open) {
      setShouldRender(true)
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)))
      return () => cancelAnimationFrame(frame)
    } else {
      setVisible(false)
      const t = window.setTimeout(() => setShouldRender(false), 280)
      return () => window.clearTimeout(t)
    }
  }, [ctx.open])

  useEffect(() => {
    if (!ctx.open) return
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") ctx.setOpen(false) }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [ctx])

  useEffect(() => {
    if (!ctx.open) return
    const prev = document.activeElement as HTMLElement | null
    const t = window.setTimeout(() => contentRef.current?.focus(), 32)
    return () => { window.clearTimeout(t); prev?.focus?.() }
  }, [ctx.open])

  // Lock body scroll
  useEffect(() => {
    if (!ctx.open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = prev }
  }, [ctx.open])

  if (!mounted || !shouldRender) return null

  return createPortal(
    <div className="fixed inset-0 z-[1500] flex items-end sm:items-center sm:justify-center sm:p-4">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => ctx.setOpen(false)}
        className={cn(
          "absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-250",
          visible ? "opacity-100" : "opacity-0",
        )}
      />
      {/* Panel */}
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn(
          // base
          "relative z-10 flex w-full flex-col overflow-hidden bg-[color:var(--ds-surface)] outline-none",
          // mobile: full-width bottom sheet, capped height
          "max-h-[92dvh] rounded-t-2xl border-t border-x border-border shadow-2xl",
          // desktop: wider centered card for landscape layout
          "sm:max-w-[920px] sm:rounded-2xl sm:border",
          // animation: slide up on mobile, scale on desktop
          "transition-all duration-280 ease-out",
          visible
            ? "translate-y-0 opacity-100 sm:scale-100"
            : "translate-y-full opacity-0 sm:translate-y-0 sm:scale-95",
          className,
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Sticky top header — title + optional close */
export function DialogHeader({ className, onClose, children }: React.HTMLAttributes<HTMLDivElement> & { onClose?: () => void }) {
  return (
    <div className={cn("relative shrink-0 px-5 pb-3 pt-5 sm:px-6 sm:pt-6", className)}>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface-2)] text-muted transition hover:border-brand-blue/30 hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
      {children}
    </div>
  )
}

export function DialogTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("pr-8 font-display text-[1.125rem] font-semibold leading-tight text-text", className)} {...props} />
}

export function DialogDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("mt-1 text-small leading-relaxed text-muted", className)} {...props} />
}

/** Scrollable body — takes all available height */
export function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "scrollbar-soft min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6",
        className,
      )}
      {...props}
    />
  )
}

/** Sticky bottom footer */
export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "shrink-0 border-t border-border bg-[color:var(--ds-surface)] px-5 py-4 sm:px-6",
        className,
      )}
      {...props}
    />
  )
}

function useDialogContext() {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error("Dialog components must be used within <Dialog />")
  return ctx
}
