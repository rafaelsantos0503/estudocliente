import type { ReactNode } from "react"

type SectionHeadProps = {
  title: string
  description?: string
  action?: ReactNode
}

export function SectionHead({ title, description, action }: SectionHeadProps) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {action}
    </div>
  )
}
