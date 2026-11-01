import type { ReactNode } from "react"

type HeroPanelProps = {
  children: ReactNode
  className?: string
}

export function HeroPanel({ children, className }: HeroPanelProps) {
  const resolvedClassName = ["hero-panel", className].filter(Boolean).join(" ")
  return <div className={resolvedClassName}>{children}</div>
}
