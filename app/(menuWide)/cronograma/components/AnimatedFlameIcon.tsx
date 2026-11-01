"use client"

import { cn } from "@/lib/cn"

type AnimatedFlameIconProps = {
  className?: string
  iconClassName?: string
  glow?: boolean
}

export function AnimatedFlameIcon({
  className,
  iconClassName,
  glow: _glow = true,
}: AnimatedFlameIconProps) {
  return (
    <span aria-hidden="true" className={cn("inline-flex items-center justify-center", className)}>
      <svg
        viewBox="0 0 24 24"
        className={cn(iconClassName)}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12.108 2.45c.266 2.118-.642 3.495-1.603 4.756-1.086 1.425-2.209 2.9-2.209 5.138 0 2.403 1.91 4.272 4.104 4.272 2.41 0 4.319-1.976 4.319-4.55 0-1.962-.956-3.307-2.018-4.8-.833-1.171-1.71-2.403-2.118-4.816-.028-.166-.238-.166-.475 0Z"
          fill="#F97316"
        />
        <path
          d="M12.042 8.794c.262 1.148-.15 1.906-.649 2.645-.544.805-1.16 1.718-1.16 3.047 0 1.639 1.29 2.905 2.792 2.905 1.66 0 2.978-1.361 2.978-3.145 0-1.164-.548-1.979-1.11-2.816-.438-.651-.891-1.323-1.24-2.666-.038-.147-.22-.142-.37.03-.43.494-.808.818-1.24 1Z"
          fill="#FACC15"
        />
        <path
          d="M12.004 10.263c-.202.595-.58 1.03-.933 1.514-.492.676-.953 1.393-.953 2.42 0 1.338 1.037 2.364 2.346 2.364 1.33 0 2.384-1.09 2.384-2.474 0-.982-.477-1.664-.97-2.37-.387-.554-.79-1.133-1-1.935-.056-.214-.345-.254-.42.006-.105.362-.268.655-.454.901Z"
          fill="#FFF7AE"
          opacity="0.92"
        />
      </svg>
    </span>
  )
}
