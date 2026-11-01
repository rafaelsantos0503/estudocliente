import { cn } from "@/lib/cn"

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

const normalizeValues = (values: number[], fallbackSize = 7) => {
  if (values.length) return values
  return Array.from({ length: fallbackSize }).map(() => 0)
}

export function MiniBars({
  values,
  className,
  barClassName,
  activeIndex,
  activeClassName,
}: {
  values: number[]
  className?: string
  barClassName?: string
  activeIndex?: number
  activeClassName?: string
}) {
  const safeValues = normalizeValues(values)
  const max = Math.max(...safeValues, 1)

  return (
    <div
      className={cn("grid h-10 items-end gap-1", className)}
      style={{ gridTemplateColumns: `repeat(${safeValues.length}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {safeValues.map((value, index) => {
        const height = value > 0 ? clamp(Math.round((value / max) * 100), 12, 100) : 0
        return (
          <span
            key={`mini-bar-${index}`}
            className={cn(
              "mx-auto block w-1.5 rounded-full bg-[color:var(--brand-blue)] opacity-40",
              barClassName,
              typeof activeIndex === "number" && index === activeIndex && "opacity-90",
              typeof activeIndex === "number" && index === activeIndex && activeClassName,
            )}
            style={{ height: `${height}%` }}
          />
        )
      })}
    </div>
  )
}

export function MiniDonut({
  percent,
  className,
  strokeClassName,
}: {
  percent: number
  className?: string
  strokeClassName?: string
}) {
  const safePercent = clamp(percent, 0, 100)
  const radius = 18
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (safePercent / 100) * circumference

  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("h-12 w-12", className)}
      role="img"
      aria-label="Gráfico de progresso"
    >
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="rgba(79,107,255,0.18)"
        strokeWidth="6"
      />
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="rgba(79,107,255,0.85)"
        strokeWidth="6"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className={cn(strokeClassName)}
      />
      <text
        x="24"
        y="26"
        textAnchor="middle"
        className="fill-[color:var(--ds-text)] text-tiny font-semibold"
      >
        {Math.round(safePercent)}%
      </text>
    </svg>
  )
}

export function MiniLine({
  values,
  className,
}: {
  values: number[]
  className?: string
}) {
  const safeValues = normalizeValues(values, 6)
  const width = 120
  const height = 44
  const padding = 6
  const max = Math.max(...safeValues, 1)
  const min = Math.min(...safeValues, 0)
  const range = Math.max(1, max - min)

  const points = safeValues.map((value, index) => {
    const x =
      safeValues.length === 1
        ? width / 2
        : padding + (index / (safeValues.length - 1)) * (width - padding * 2)
    const y = height - padding - ((value - min) / range) * (height - padding * 2)
    return { x, y }
  })

  const path = points
    .map((point, index) => `${index == 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ")

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-10 w-28 text-brand-blue", className)}
      role="img"
      aria-label="Gráfico de tendência"
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}
