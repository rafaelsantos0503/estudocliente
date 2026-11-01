import type { ComponentPropsWithoutRef, ReactNode } from "react"

type BaseProps = {
  className?: string
  variant?: "primary" | "secondary"
  children: ReactNode
}

type ButtonAsButton = BaseProps &
  Omit<ComponentPropsWithoutRef<"button">, "className" | "children"> & {
    href?: undefined
  }

type ButtonAsLink = BaseProps &
  Omit<ComponentPropsWithoutRef<"a">, "className" | "children" | "href"> & {
    href: string
  }

type ButtonProps = ButtonAsButton | ButtonAsLink

const getClassName = (variant: ButtonProps["variant"], className?: string) => {
  return ["btn", variant ? `btn-${variant}` : null, className]
    .filter(Boolean)
    .join(" ")
}

const isLink = (props: ButtonProps): props is ButtonAsLink => "href" in props

export function Button(props: ButtonProps) {
  const resolvedClassName = getClassName(props.variant, props.className)

  if (isLink(props)) {
    const { href, children, variant, className, ...anchorProps } = props
    return (
      <a className={resolvedClassName} href={href} {...anchorProps}>
        {children}
      </a>
    )
  }

  const { children, variant, className, ...buttonProps } = props
  return (
    <button className={resolvedClassName} {...buttonProps}>
      {children}
    </button>
  )
}
