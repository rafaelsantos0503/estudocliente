import * as React from "react"
import { cn } from "@/lib/cn"

type ButtonVariant = "default" | "outline" | "ghost"
type ButtonSize = "default" | "sm" | "icon"

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  asChild?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  default:
    "bg-[color:var(--accent)] text-white shadow-md hover:brightness-[1.03] active:brightness-[0.98]",
  outline:
    "border border-border bg-[color:var(--ds-control-bg)] text-text hover:bg-[color:var(--ds-control-hover-bg)] active:bg-[color:var(--ds-control-active-bg)]",
  ghost:
    "bg-transparent text-text hover:bg-[color:var(--ds-control-hover-bg)] active:bg-[color:var(--ds-control-active-bg)]",
}

const sizeClasses: Record<ButtonSize, string> = {
  default: "h-11 px-4 text-ui",
  sm: "h-9 px-3 text-ui",
  icon: "h-10 w-10 p-0",
}

/** Sobrescreve `variant="default"` (accent) para CTA preto em auth/login. */
export const blackSubmitButtonClass =
  "border-0 !bg-none !bg-[#111111] font-semibold !text-white shadow-[0_18px_36px_rgba(17,17,17,0.16)] hover:!bg-none hover:!bg-[#000000] hover:brightness-100 active:brightness-100"

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type, asChild, children, ...props }, ref) => {
    const classes = cn(
      "inline-flex items-center justify-center gap-2 rounded-md cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue [&_*]:cursor-inherit disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
      variantClasses[variant],
      sizeClasses[size],
      className,
    )

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<any>
      return React.cloneElement(child, {
        ...props,
        ref,
        className: cn(classes, child.props?.className),
      })
    }

    return (
      <button ref={ref} type={type ?? "button"} className={classes} {...props}>
        {children}
      </button>
    )
  },
)
Button.displayName = "Button"
