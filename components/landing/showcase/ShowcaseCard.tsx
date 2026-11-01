import type { ReactNode } from "react"

type ShowcaseCardProps = {
  title: string
  description: string
  pillIconClass: string
  pillLabel: string
  children: ReactNode
}

export function ShowcaseCard({ title, description, pillIconClass, pillLabel, children }: ShowcaseCardProps) {
  return (
    <article className="showcase-card card">
      <div className="showcase-header">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <span className="showcase-pill">
          <i className={pillIconClass}></i> {pillLabel}
        </span>
      </div>
      <div className="showcase-body">{children}</div>
    </article>
  )
}
