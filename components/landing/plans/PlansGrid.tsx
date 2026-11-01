import type { ReactNode } from "react"

type PlansGridProps = {
  children: ReactNode
}

export function PlansGrid({ children }: PlansGridProps) {
  return <div className="plans-grid">{children}</div>
}
