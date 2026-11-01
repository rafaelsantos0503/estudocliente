import type { ReactNode } from "react"

type FeatureGridProps = {
  children: ReactNode
}

export function FeatureGrid({ children }: FeatureGridProps) {
  return <div className="feature-grid">{children}</div>
}
