"use client"

import type { ReactElement, ReactNode } from "react"
import { cloneElement, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/cn"

type DropdownContextValue = {
  open: boolean
  setOpen: (open: boolean) => void
  triggerRef: React.RefObject<HTMLElement | null>
}

const DropdownContext = createContext<DropdownContextValue | null>(null)

export function DropdownMenu({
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
  const triggerRef = useRef<HTMLElement | null>(null)

  const setOpen = (next: boolean) => {
    onOpenChange?.(next)
    if (openProp === undefined) setUncontrolledOpen(next)
  }

  const value = useMemo<DropdownContextValue>(() => ({ open, setOpen, triggerRef }), [open])

  return <DropdownContext.Provider value={value}>{children}</DropdownContext.Provider>
}

export function DropdownMenuTrigger({
  children,
  asChild,
}: {
  children: ReactElement<any>
  asChild?: boolean
}) {
  const ctx = useDropdownContext()

  const child = children
  const childOnClick = (child.props as any)?.onClick as ((event: unknown) => void) | undefined
  const nextProps: Record<string, any> = {
    ref: (node: HTMLElement | null) => {
      ctx.triggerRef.current = node
      const existingRef = (child as any).ref
      if (typeof existingRef === "function") existingRef(node)
      else if (existingRef && typeof existingRef === "object") existingRef.current = node
    },
    onClick: (event: any) => {
      childOnClick?.(event)
      ctx.setOpen(!ctx.open)
    },
    "aria-haspopup": "menu" as const,
    "aria-expanded": ctx.open,
  }

  return asChild ? clone(child, nextProps) : <button type="button" {...nextProps}>{child}</button>
}

export function DropdownMenuContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 10,
  className,
}: {
  children: ReactNode
  side?: "top" | "right" | "bottom" | "left"
  align?: "start" | "center" | "end"
  sideOffset?: number
  className?: string
}) {
  const ctx = useDropdownContext()
  const contentRef = useRef<HTMLDivElement | null>(null)
  const updatePositionRef = useRef<() => void>(() => {})
  const [mounted, setMounted] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })

  useEffect(() => setMounted(true), [])

  useLayoutEffect(() => {
    if (!ctx.open) return

    const update = () => {
      const trigger = ctx.triggerRef.current
      const content = contentRef.current
      if (!trigger || !content) return
      const rect = trigger.getBoundingClientRect()
      const contentRect = content.getBoundingClientRect()
      const padding = 8

      const getAlignedTop = () => {
        if (align === "end") return rect.bottom - contentRect.height
        if (align === "center") return rect.top + rect.height / 2 - contentRect.height / 2
        return rect.top
      }

      const getAlignedLeft = () => {
        if (align === "end") return rect.right - contentRect.width
        if (align === "center") return rect.left + rect.width / 2 - contentRect.width / 2
        return rect.left
      }

      let top = rect.bottom + sideOffset
      let left = getAlignedLeft()

      if (side === "top") {
        top = rect.top - contentRect.height - sideOffset
        left = getAlignedLeft()
      } else if (side === "bottom") {
        top = rect.bottom + sideOffset
        left = getAlignedLeft()
      } else if (side === "left") {
        top = getAlignedTop()
        left = rect.left - contentRect.width - sideOffset
      } else if (side === "right") {
        top = getAlignedTop()
        left = rect.right + sideOffset
      }

      setPos({
        top: Math.max(padding, Math.min(top, window.innerHeight - contentRect.height - padding)),
        left: Math.max(padding, Math.min(left, window.innerWidth - contentRect.width - padding)),
      })
    }

    updatePositionRef.current = update
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
    }
  }, [align, side, sideOffset, ctx.open, ctx.triggerRef])

  useEffect(() => {
    if (!ctx.open) return
    const content = contentRef.current
    if (!content || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => {
      updatePositionRef.current()
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [ctx.open])

  useEffect(() => {
    if (!ctx.open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") ctx.setOpen(false)
    }

    const onPointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      const content = contentRef.current
      const trigger = ctx.triggerRef.current
      if (content?.contains(target) || trigger?.contains(target)) return
      ctx.setOpen(false)
    }

    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("pointerdown", onPointerDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [ctx])

  if (!mounted || !ctx.open) return null

  return createPortal(
    <div
      ref={contentRef}
      role="menu"
      className={cn(
        "z-[1400] min-w-56 rounded-lg border border-border bg-surface p-1 shadow-md backdrop-blur-md",
        "text-ui text-text",
        className,
      )}
      style={{ position: "fixed", top: pos.top, left: pos.left }}
    >
      {children}
    </div>,
    document.body,
  )
}

export function DropdownMenuItem({
  children,
  className,
  onSelect,
  closeOnSelect = true,
}: {
  children: ReactNode
  className?: string
  onSelect?: () => void
  closeOnSelect?: boolean
}) {
  const ctx = useDropdownContext()
  return (
    <button
      type="button"
      role="menuitem"
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left",
        "text-[color:var(--ds-menu-item-text)] transition-colors",
        "hover:bg-[color:var(--ds-menu-item-hover-bg)] hover:text-[color:var(--ds-menu-item-hover-text)]",
        "focus-visible:bg-[color:var(--ds-menu-item-hover-bg)] focus-visible:text-[color:var(--ds-menu-item-hover-text)]",
        className,
      )}
      onClick={() => {
        onSelect?.()
        if (closeOnSelect) {
          ctx.setOpen(false)
        }
      }}
    >
      {children}
    </button>
  )
}

export function DropdownMenuSeparator() {
  return <div role="separator" className="my-1 h-px w-full bg-border" />
}

function useDropdownContext() {
  const ctx = useContext(DropdownContext)
  if (!ctx) throw new Error("DropdownMenu components must be used within <DropdownMenu />")
  return ctx
}

function clone(element: ReactElement, props: Record<string, any>) {
  return cloneElement(element, props)
}
