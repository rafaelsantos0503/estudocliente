import type { HTMLAttributes, ReactNode } from "react"

type CardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode
}

export function Card({ className, children, ...rest }: CardProps) {
  const resolvedClassName = ["card", className].filter(Boolean).join(" ")

  return (
    <div className={resolvedClassName} {...rest}>
      {children}
    </div>
  )
}
