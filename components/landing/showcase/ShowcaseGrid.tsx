import type { ReactNode } from "react"

type ShowcaseGridProps = {
  children: ReactNode
}

export function ShowcaseGrid({ children }: ShowcaseGridProps) {
  return <div className="showcase-grid">{children}</div>
}
