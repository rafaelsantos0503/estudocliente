import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/cn"
import { Lock } from "lucide-react"

type ComingSoonProps = {
  className?: string
  tooltip?: string
  tooltipSide?: "top" | "bottom"
  size?: "xs" | "sm"
}

export function ComingSoon({
  className,
  tooltip = "Em breve",
  tooltipSide = "top",
  size = "sm",
}: ComingSoonProps) {
  return (
    <span
      className={cn(
        "group relative inline-flex items-center justify-center rounded-full bg-primary cursor-pointer select-none shadow-sm",
        size === "xs" ? "h-5 w-5" : "h-6 w-6",
        className,
      )}
    >
      <Lock
        className={cn(size === "xs" ? "h-3 w-3" : "h-3.5 w-3.5", "stroke-white")}
        strokeWidth={2.25}
      />

      <span className="sr-only">{tooltip}</span>

      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-micro font-semibold text-white shadow-md",
          tooltipSide === "bottom" ? "top-full mt-1" : "bottom-full mb-1",
          "opacity-0 transition-opacity group-hover:opacity-100",
        )}
      >
        {tooltip}
      </span>
    </span>
  )
}

export const CommingSoon = ComingSoon
