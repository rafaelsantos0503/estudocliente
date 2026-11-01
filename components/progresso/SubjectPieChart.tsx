"use client"

import { useMemo, useState } from "react"

const SLICE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4"]
const BASE_OFFSET = 25

type SubjectRow = {
  subject_id?: string
  name: string
  total_questions: number
  total_correct: number
  accuracy_percent: number
}

type SubjectPieChartProps = {
  subjects: SubjectRow[]
  overallAccuracy?: number
  isLoading?: boolean
  title?: string
  subtitle?: string
}

const toPercent = (value: number) => `${Math.round(value)}%`

export function SubjectPieChart({
  subjects,
  overallAccuracy = 0,
  isLoading,
  title = "Matérias",
  subtitle = "Distribuição das questões respondidas por matéria.",
}: SubjectPieChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const { slices, totalQuestions } = useMemo(() => {
    const visible = [...subjects]
      .sort((a, b) => {
        if (b.accuracy_percent !== a.accuracy_percent) {
          return b.accuracy_percent - a.accuracy_percent
        }
        return b.total_questions - a.total_questions
      })
      .slice(0, 6)
    const total = visible.reduce((sum, item) => sum + item.total_questions, 0)
    const normalized = total
      ? visible
          .map((item) => ({
            ...item,
            percent: (item.total_questions / total) * 100,
          }))
          .filter((item) => item.percent > 0)
      : []

    return { slices: normalized, totalQuestions: total }
  }, [subjects])

  const slicesWithOffsets = useMemo(() => {
    let cumulative = 0
    return slices.map((slice) => {
      const offset = BASE_OFFSET - cumulative
      cumulative += slice.percent
      return { ...slice, offset }
    })
  }, [slices])

  const activeSlice = activeIndex === null ? null : slicesWithOffsets[activeIndex] ?? null

  if (isLoading) {
    return (
      <div className="mt-5 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
        <div className="h-4 w-28 animate-pulse rounded-md bg-[rgba(30,42,79,0.12)]" />
        <div className="mt-2 h-3 w-64 animate-pulse rounded-md bg-[rgba(30,42,79,0.10)]" />
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="h-40 w-40 animate-pulse rounded-full bg-[rgba(30,42,79,0.10)]" />
          <div className="grid flex-1 gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-4 w-48 animate-pulse rounded-md bg-[rgba(30,42,79,0.10)]" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!totalQuestions || !slices.length) {
    return (
      <div className="mt-5 rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
        Sem dados suficientes de matérias para montar o gráfico.
      </div>
    )
  }

  return (
    <div className="mt-5 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-ui font-semibold text-text">{title}</div>
          <div className="text-small text-muted">{subtitle}</div>
        </div>
      </div>

      <div className="pie-chart-container mt-5">
        <div className="pie-chart-svg">
          <svg width="180" height="180" viewBox="0 0 36 36" role="img" aria-label="Gráfico de matérias">
            {slicesWithOffsets.map((slice, index) => {
              const color = SLICE_COLORS[index % SLICE_COLORS.length]

              return (
                <circle
                  key={`${slice.subject_id ?? slice.name}-${index}`}
                  className="pie-slice"
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="transparent"
                  stroke={color}
                  strokeWidth="3"
                  strokeDasharray={`${slice.percent} 100`}
                  strokeDashoffset={slice.offset}
                  transform="rotate(-90 18 18)"
                  pointerEvents="stroke"
                  style={{
                    opacity: activeIndex === null || activeIndex === index ? 1 : 0.25,
                  }}
                />
              )
            })}
            {activeSlice ? (
              <circle
                className="pie-slice is-active"
                cx="18"
                cy="18"
                r="15.915"
                fill="transparent"
                stroke={SLICE_COLORS[activeIndex! % SLICE_COLORS.length]}
                strokeWidth="5"
                strokeDasharray={`${activeSlice.percent} 100`}
                strokeDashoffset={activeSlice.offset}
                transform="rotate(-90 18 18)"
                strokeLinecap="round"
                pointerEvents="none"
              />
            ) : null}

            <circle cx="18" cy="18" r="12" fill="var(--ds-surface)" />
            <text
              className="pie-center-value"
              x="18"
              y="17"
              textAnchor="middle"
              fontSize="3.5"
              fill="var(--ds-text)"
            >
              {toPercent(overallAccuracy)}
            </text>
            <text
              className="pie-center-label"
              x="18"
              y="20.5"
              textAnchor="middle"
              fontSize="1.8"
              fill="var(--ds-muted)"
            >
              Acerto
            </text>
          </svg>
        </div>

        <div className="pie-chart-legend">
          {slicesWithOffsets.map((slice, index) => {
            const color = SLICE_COLORS[index % SLICE_COLORS.length]
            return (
              <div
                key={`${slice.subject_id ?? slice.name}-${index}-legend`}
                className={`legend-item ${activeIndex === index ? "active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
              >
                <span className="legend-color" style={{ backgroundColor: color }} />
                <span className="legend-label">{slice.name}</span>
                <span className="legend-value">
                  {`${Math.round(slice.accuracy_percent)}% (${slice.total_questions})`}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
