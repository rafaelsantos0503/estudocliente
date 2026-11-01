"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/cn"
import { CronogramaQuickCompleteCircle } from "./CronogramaQuickCompleteCircle"
import { CronogramaRelaxEmptyState } from "./CronogramaRelaxEmptyState"
import { CRONOGRAMA_SESSION_VISUALS } from "./cronograma-session-visuals"
import {
  VARIATION_B_ACCENT,
  VARIATION_B_BG_ELEVATED,
  VARIATION_B_FILL_QUATERNARY,
  VARIATION_B_LABEL,
  VARIATION_B_LABEL_QUATERNARY,
  VARIATION_B_LABEL_SECONDARY,
  VARIATION_B_LABEL_TERTIARY,
  VARIATION_B_SELECTED_BORDER,
  VARIATION_B_SHADOW_1,
  resolveVariationBChipTone,
} from "./variation-b-tokens"

export type CronogramaWeekColumnItem = {
  id: string
  sessionId?: string
  title: string
  subtitle?: string
  detail?: string
  color?: string
  kind?: "questions" | "study"
  sessionType?: "estudo" | "simulado"
  isBiweekly?: boolean
  isCompleted?: boolean
}

export type CronogramaWeekColumnDay = {
  id: string
  weekdayLabel: string
  dayNumber: number
  plannedCount: number
  totalMinutes?: number
  isToday: boolean
  isSelected: boolean
  emptyLabel?: string
  items: CronogramaWeekColumnItem[]
}

type CronogramaWeekColumnsProps = {
  days: CronogramaWeekColumnDay[]
  studyTotalLabel: string
  questionsTotalLabel: string
  streakDays: number
  className?: string
  onSelectDay?: (dayId: string) => void
  onNavigatePrev?: () => void
  onNavigateNext?: () => void
  onGoToday?: () => void
  isOnCurrentWeek?: boolean
  onQuickCompleteSession?: (sessionId: string) => void
  completingSessionId?: string | null
}

const SERIF = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif'

const parseDateFromId = (id: string) => {
  const date = new Date(`${id}T12:00:00`)
  return Number.isFinite(date.getTime()) ? date : null
}

const normalizeMobileDetail = (item: CronogramaWeekColumnItem) => {
  const raw = item.detail?.replace("min", " min").trim() ?? ""
  if (raw.includes("quest")) return raw
  const typeLabel =
    item.sessionType === "simulado" ? "simulado" : item.kind === "questions" ? "questões" : "estudo"
  return raw ? `${raw} · ${typeLabel}` : typeLabel
}

const resolveMobileMetaLabel = (item: CronogramaWeekColumnItem) => {
  if (item.kind === "questions" && item.sessionType !== "simulado") {
    return item.subtitle?.trim() || "questoes"
  }

  return normalizeMobileDetail(item)
}

const MobileProgressRing = ({ value, max, color }: { value: number; max: number; color: string }) => {
  const radius = 8
  const circumference = 2 * Math.PI * radius
  const progress = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  const offset = circumference - (progress / 100) * circumference

  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="h-5 w-5">
      <circle cx="10" cy="10" r={radius} fill="none" stroke="rgba(30,42,79,0.12)" strokeWidth="2.5" />
      <circle
        cx="10"
        cy="10"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 10 10)"
      />
    </svg>
  )
}

export function CronogramaWeekColumns({
  days,
  studyTotalLabel,
  questionsTotalLabel,
  streakDays,
  className,
  onSelectDay,
  onNavigatePrev,
  onNavigateNext,
  onGoToday,
  isOnCurrentWeek = false,
  onQuickCompleteSession,
  completingSessionId,
}: CronogramaWeekColumnsProps) {
  const defaultMobileDayId =
    days.find((day) => day.isToday)?.id ?? days.find((day) => day.plannedCount > 0)?.id ?? days[0]?.id ?? null
  const [mobileSelectedDayId, setMobileSelectedDayId] = useState<string | null>(defaultMobileDayId)

  useEffect(() => {
    if (!mobileSelectedDayId || !days.some((day) => day.id === mobileSelectedDayId)) {
      setMobileSelectedDayId(defaultMobileDayId)
    }
  }, [days, defaultMobileDayId, mobileSelectedDayId])

  const mobileSelectedDay =
    days.find((day) => day.id === mobileSelectedDayId) ??
    days.find((day) => day.id === defaultMobileDayId) ??
    null

  const mobileSelectedDate = mobileSelectedDay ? parseDateFromId(mobileSelectedDay.id) : null
  const weekStartDate = parseDateFromId(days[0]?.id ?? "")
  const weekEndDate = parseDateFromId(days[days.length - 1]?.id ?? "")

  const weekRange = useMemo(() => {
    if (!weekStartDate || !weekEndDate) {
      return { primary: "", secondary: "" }
    }

    const sameMonth =
      weekStartDate.getMonth() === weekEndDate.getMonth() &&
      weekStartDate.getFullYear() === weekEndDate.getFullYear()

    if (sameMonth) {
      return {
        primary: `${weekStartDate.getDate()} — ${weekEndDate.getDate()}`,
        secondary: `de ${weekStartDate.toLocaleDateString("pt-BR", { month: "long" }).toLowerCase()}`,
      }
    }

    return {
      primary: `${weekStartDate.getDate()} ${weekStartDate.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")} — ${weekEndDate.getDate()} ${weekEndDate.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}`,
      secondary: `${weekStartDate.getFullYear()}`,
    }
  }, [weekEndDate, weekStartDate])

  return (
    <section className={cn("w-full", className)}>
      <div className="space-y-4 sm:hidden">
        <div className="px-1 pt-1">
          <div className="text-[15px] italic text-[var(--label-secondary)]" style={{ fontFamily: SERIF }}>
            semana de
          </div>
          <div className="mt-1 flex items-start justify-between gap-3">
            <div>
              <h2 className="m-0 text-[30px] font-bold leading-[1.02] tracking-[-0.06em] text-[var(--label)]">
                {weekRange.primary}
              </h2>
              <div className="mt-0.5 text-[22px] font-semibold tracking-[-0.03em] text-[var(--label-secondary)]">
                {weekRange.secondary}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onGoToday}
                disabled={!onGoToday || isOnCurrentWeek}
                className="flex h-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-[var(--label)] shadow-[var(--shadow-1)] disabled:cursor-default disabled:opacity-45"
                aria-label="Ir para semana atual"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={onNavigatePrev}
                className="flex h-8 w-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] text-[var(--label)] shadow-[var(--shadow-1)]"
                aria-label="Semana anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onNavigateNext}
                className="flex h-8 w-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] text-[var(--label)] shadow-[var(--shadow-1)]"
                aria-label="Próxima semana"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <div className="flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 shadow-[var(--shadow-1)]">
              <div className="text-[9px] font-bold uppercase tracking-[0.06em] text-[var(--label-tertiary)]">
                Estudo
              </div>
              <div className="mt-0.5 text-[18px] font-bold tracking-[-0.03em] text-[var(--label)]">
                {studyTotalLabel}
              </div>
            </div>
            <div className="flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 shadow-[var(--shadow-1)]">
              <div className="text-[9px] font-bold uppercase tracking-[0.06em] text-[var(--label-tertiary)]">
                Questões
              </div>
              <div className="mt-0.5 text-[18px] font-bold tracking-[-0.03em] text-[var(--label)]">
                {questionsTotalLabel}
              </div>
            </div>
            <div className="flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 shadow-[var(--shadow-1)]">
              <div className="text-[9px] font-bold uppercase tracking-[0.06em] text-[var(--label-tertiary)]">
                Sequência
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[18px] font-bold tracking-[-0.03em] text-[var(--label)]">
                <span className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center text-[12px] leading-none">
                  🔥
                </span>
                <span>{streakDays}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="px-0.5">
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const isSelected = day.id === mobileSelectedDay?.id
              const ringColor = isSelected ? "#ffffff" : "var(--accent)"
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setMobileSelectedDayId(day.id)}
                  className="flex flex-col items-center gap-1 rounded-xl px-1 py-2 shadow-[var(--shadow-1)]"
                  style={{
                    background: isSelected ? "var(--accent)" : "var(--bg-elevated)",
                    color: isSelected ? "#ffffff" : "var(--label)",
                    boxShadow: isSelected ? "0 4px 12px oklch(62% 0.15 295 / 0.3)" : "var(--shadow-1)",
                  }}
                >
                  <span
                    className="text-[9px] font-bold uppercase tracking-[0.06em]"
                    style={{ opacity: isSelected ? 0.85 : 0.6 }}
                  >
                    {day.weekdayLabel.charAt(0)}
                  </span>
                  <span className="text-[17px] font-bold tracking-[-0.03em]">{day.dayNumber}</span>
                  <MobileProgressRing value={day.totalMinutes ?? 0} max={240} color={ringColor} />
                </button>
              )
            })}
          </div>
        </div>

        <div className="px-1 pb-2">
          {mobileSelectedDay && mobileSelectedDate ? (
            <>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[13px] italic text-[var(--label-secondary)]" style={{ fontFamily: SERIF }}>
                    {mobileSelectedDate
                      .toLocaleDateString("pt-BR", { weekday: "long" })
                      .replace("-feira", "")
                      .toLowerCase()}
                  </div>
                  <div className="mt-0.5 text-[22px] font-bold tracking-[-0.03em] text-[var(--label)]">
                    {mobileSelectedDate.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}
                  </div>
                </div>
                <span className="rounded-full bg-[var(--accent-soft)] px-[10px] py-[5px] text-[11px] font-semibold text-[var(--accent-on-soft)]">
                  {mobileSelectedDay.plannedCount} {mobileSelectedDay.plannedCount === 1 ? "sessão" : "sessões"}
                </span>
              </div>

              <div className="mb-3 flex flex-wrap items-center gap-2">
                {Object.values(CRONOGRAMA_SESSION_VISUALS).map((visual) => {
                  const Icon = visual.icon

                  return (
                    <span
                      key={visual.label}
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium"
                      style={{
                        backgroundColor: visual.background,
                        color: visual.color,
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {visual.label}
                    </span>
                  )
                })}
              </div>

              <div className="flex flex-col gap-2">
                {mobileSelectedDay.items.length ? (
                mobileSelectedDay.items.map((item, index) => {
                    const kind =
                      item.sessionType === "simulado"
                        ? "simulado"
                        : item.kind === "questions"
                          ? "questions"
                          : "study"
                    const visual = CRONOGRAMA_SESSION_VISUALS[kind]
                    const ItemIcon = visual.icon
                    const tone = resolveVariationBChipTone(item.title, item.color)
                    const sessionAccent = item.color ? tone.dot : "var(--accent)"
                    const isSaving = Boolean(item.sessionId && completingSessionId === item.sessionId)
                    return (
                      <div
                        key={item.id}
                        className="relative flex items-center gap-3 overflow-hidden rounded-xl px-[14px] py-3 shadow-[var(--shadow-1)]"
                        style={{ background: "var(--bg-elevated)" }}
                      >
                        <div className="absolute inset-y-0 left-0 w-[3px]" style={{ background: tone.dot }} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14px] font-semibold text-[var(--label)]">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[12px] text-[var(--label-tertiary)]">
                            {resolveMobileMetaLabel(item)}
                          </div>
                        </div>
                        <span
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                          title={visual.label}
                          aria-label={visual.label}
                          style={{
                            backgroundColor: visual.background,
                            color: visual.color,
                          }}
                        >
                          <ItemIcon className="h-4 w-4" />
                        </span>
                        <CronogramaQuickCompleteCircle
                          completed={Boolean(item.isCompleted)}
                          saving={isSaving}
                          onClick={
                            item.sessionId && !item.isCompleted
                              ? () => onQuickCompleteSession?.(item.sessionId as string)
                              : undefined
                          }
                          accentColor={sessionAccent}
                          ariaLabel={
                            item.isCompleted
                              ? `${item.title} concluída`
                              : `Marcar ${item.title} como concluída`
                          }
                        />
                      </div>
                    )
                  })
                ) : (
                  <div className="rounded-xl bg-[var(--bg-elevated)] px-5 py-7 text-center shadow-[var(--shadow-1)]">
                    <CronogramaRelaxEmptyState
                      className="max-w-[260px]"
                      imageClassName="w-[170px]"
                      copyClassName="text-[13px] leading-5"
                    />
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      <div className="hidden sm:block">
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
          {Object.values(CRONOGRAMA_SESSION_VISUALS).map((visual) => {
            const Icon = visual.icon

            return (
              <span
                key={visual.label}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: visual.background,
                  color: visual.color,
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {visual.label}
              </span>
            )
          })}
        </div>

        <div className="overflow-x-auto [scrollbar-width:thin]">
          <div className="grid min-w-[1200px] grid-cols-7 gap-3">
            {days.map((day) => {
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => onSelectDay?.(day.id)}
                  style={{
                    background: VARIATION_B_BG_ELEVATED,
                    borderRadius: 14,
                    boxShadow: VARIATION_B_SHADOW_1,
                    border: day.isToday
                      ? `2px solid ${VARIATION_B_ACCENT}`
                      : day.isSelected
                        ? `2px solid ${VARIATION_B_SELECTED_BORDER}`
                        : "2px solid transparent",
                  }}
                  className={cn(
                    "group flex min-h-[560px] flex-col px-3.5 py-3.5 text-left transition",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="uppercase"
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: 0.6,
                        color: day.isToday ? VARIATION_B_ACCENT : VARIATION_B_LABEL_TERTIARY,
                      }}
                    >
                      {day.weekdayLabel}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: VARIATION_B_LABEL_TERTIARY,
                      }}
                    >
                      {day.plannedCount > 0 ? day.plannedCount : ""}
                    </span>
                  </div>

                  <span
                    className="mt-1 tabular-nums"
                    style={{
                      fontSize: 24,
                      fontWeight: 700,
                      letterSpacing: -0.5,
                      lineHeight: 1.1,
                      color: day.isToday ? VARIATION_B_ACCENT : VARIATION_B_LABEL,
                    }}
                  >
                    {day.dayNumber}
                  </span>

                  <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto [scrollbar-width:thin]">
                    {day.items.length ? (
                      day.items.map((item) => {
                        const kind =
                          item.sessionType === "simulado"
                            ? "simulado"
                            : item.kind === "questions"
                              ? "questions"
                              : "study"
                        const visual = CRONOGRAMA_SESSION_VISUALS[kind]
                        const ItemIcon = visual.icon
                        const tone = resolveVariationBChipTone(item.title, item.color)
                        const itemStyle = {
                          padding: "8px 10px",
                          borderRadius: 8,
                          background: item.color ? tone.soft : VARIATION_B_FILL_QUATERNARY,
                          borderLeft: `3px solid ${tone.dot}`,
                        }

                        return (
                          <article key={item.id} style={itemStyle} className="min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p
                                  className="truncate"
                                  title={item.title}
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    lineHeight: 1.2,
                                    color: item.color ? tone.dot : VARIATION_B_LABEL,
                                  }}
                                >
                                  {item.title}
                                </p>
                                {item.subtitle ? (
                                  <p
                                    className="truncate"
                                    title={item.subtitle}
                                    style={{
                                      fontSize: 11,
                                      marginTop: 1,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      lineHeight: 1.2,
                                      color: VARIATION_B_LABEL_SECONDARY,
                                    }}
                                  >
                                    {item.subtitle}
                                  </p>
                                ) : null}
                              </div>

                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                                title={visual.label}
                                aria-label={visual.label}
                                style={{
                                  backgroundColor: visual.background,
                                  color: visual.color,
                                }}
                              >
                                <ItemIcon className="h-3 w-3" />
                              </span>
                            </div>
                            {item.detail ? (
                              <p
                                style={{
                                  fontSize: 10,
                                  marginTop: 1,
                                  color: VARIATION_B_LABEL_TERTIARY,
                                }}
                              >
                                {item.detail}
                              </p>
                            ) : null}
                            {item.isBiweekly ? (
                              <p
                                style={{
                                  fontSize: 9,
                                  marginTop: 3,
                                  fontWeight: 700,
                                  letterSpacing: 0.4,
                                  color: CRONOGRAMA_SESSION_VISUALS.simulado.color,
                                }}
                              >
                                QUINZENAL
                              </p>
                            ) : null}
                          </article>
                        )
                      })
                    ) : (
                      <p
                        style={{
                          fontSize: 12,
                          paddingTop: 8,
                          fontStyle: "italic",
                          color: VARIATION_B_LABEL_QUATERNARY,
                        }}
                      >
                        {day.emptyLabel ?? "Livre"}
                      </p>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

