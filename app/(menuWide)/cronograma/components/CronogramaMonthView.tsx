"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/cn"
import { CronogramaMetricRing } from "./CronogramaMetricRing"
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

export type CronogramaMonthSessionChip = {
  id: string
  sessionId?: string
  label: string
  color?: string
  kind?: "questions" | "study"
  isCompleted?: boolean
}

export type CronogramaMonthDay = {
  id: string
  weekdayLabel: string
  dayNumber: number
  isCurrentMonth: boolean
  isToday: boolean
  isSelected?: boolean
  sessionCount: number
  sessions: CronogramaMonthSessionChip[]
}

type CronogramaMonthViewProps = {
  title: string
  plannedSessions: number
  daysInMonth: number
  studyDoneLabel: string
  studyGoalLabel: string
  studyProgress: number
  questionsDoneLabel: string
  questionsGoalLabel: string
  questionsProgress: number
  streakDays: number
  days: CronogramaMonthDay[]
  onSelectDay?: (dayId: string) => void
  onNavigatePrev?: () => void
  onNavigateNext?: () => void
  onGoToday?: () => void
  isOnCurrentMonth?: boolean
  onQuickCompleteSession?: (sessionId: string) => void
  completingSessionId?: string | null
  className?: string
}

type CronogramaMonthViewSkeletonProps = {
  daySlots?: number
  className?: string
}

const MOBILE_WEEKDAY_HEADERS = ["D", "S", "T", "Q", "Q", "S", "S"]

export function CronogramaMonthView({
  title,
  plannedSessions,
  daysInMonth,
  studyDoneLabel,
  studyGoalLabel,
  studyProgress,
  questionsDoneLabel,
  questionsGoalLabel,
  questionsProgress,
  streakDays,
  days,
  onSelectDay,
  onNavigatePrev,
  onNavigateNext,
  onGoToday,
  isOnCurrentMonth = false,
  onQuickCompleteSession,
  completingSessionId,
  className,
}: CronogramaMonthViewProps) {
  const sessionsLabel = plannedSessions === 1 ? "sessão" : "sessões"
  const daysLabel = daysInMonth === 1 ? "dia" : "dias"
  const streakDaysLabel = streakDays === 1 ? "dia" : "dias"
  const weekdayHeaders = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"]

  const [mobileHighlightId, setMobileHighlightId] = useState<string | null>(null)

  const effectiveHighlightId =
    mobileHighlightId && days.some((d) => d.id === mobileHighlightId && d.isCurrentMonth)
      ? mobileHighlightId
      : (days.find((d) => d.isToday)?.id ?? days.find((d) => d.isCurrentMonth)?.id ?? null)

  const mobileHighlightDay = days.find((d) => d.id === effectiveHighlightId) ?? null

  const mobileHighlightDate = mobileHighlightDay
    ? new Date(`${mobileHighlightDay.id}T12:00:00`)
    : null

  const sheetEyebrow = (() => {
    if (!mobileHighlightDate) return ""
    const weekday = mobileHighlightDate.toLocaleDateString("pt-BR", { weekday: "long" })
    return mobileHighlightDay?.isToday ? `hoje, ${weekday}` : weekday
  })()

  const sheetTitle = mobileHighlightDate
    ? mobileHighlightDate.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })
    : ""

  // Concentric rings math
  const clampPct = (v: number) =>
    Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v * 100))) : 0
  const outerR = 38
  const outerCirc = 2 * Math.PI * outerR
  const outerOffset = outerCirc - (clampPct(studyProgress) / 100) * outerCirc
  const innerR = 33
  const innerCirc = 2 * Math.PI * innerR
  const innerOffset = innerCirc - (clampPct(questionsProgress) / 100) * innerCirc

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-surface px-4 pt-5 pb-0 sm:px-6 sm:pb-5",
        className,
      )}
    >
      <div className="hidden flex-col gap-5 sm:flex xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="text-label italic text-muted">mês de</div>
          <h2 className="mt-1 text-h1 font-bold text-text">{title}</h2>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-body text-muted">
            <span className="font-semibold text-brand-blue">
              {plannedSessions.toLocaleString("pt-BR")} {sessionsLabel}
            </span>
            <span>
              planejadas ao longo de {daysInMonth.toLocaleString("pt-BR")} {daysLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <CronogramaMetricRing
            label="Estudo"
            valueLabel={studyDoneLabel}
            goalLabel={studyGoalLabel}
            progress={studyProgress}
            color="var(--brand-purple)"
          />

          <CronogramaMetricRing
            label="Questões"
            valueLabel={questionsDoneLabel}
            goalLabel={questionsGoalLabel}
            progress={questionsProgress}
            color="#35b46a"
          />

          <div className="flex items-center gap-3">
            <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-amber-100 text-2xl">
              🔥
            </span>
            <div className="min-w-0">
              <div className="text-micro font-semibold uppercase tracking-wide text-muted">
                Sequência
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-h4 font-bold tabular-nums text-text">
                  {streakDays.toLocaleString("pt-BR")}
                </span>
                <span className="text-title font-semibold text-muted">{streakDaysLabel}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 hidden flex-wrap items-center justify-end gap-2 sm:flex">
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

      <div className="mt-5 hidden sm:grid grid-cols-7 gap-1.5">
        {weekdayHeaders.map((weekday) => (
          <div
            key={weekday}
            className="px-1 uppercase"
            style={{
              fontSize: 11,
              fontWeight: 700,
              paddingTop: 6,
              paddingBottom: 6,
              letterSpacing: 0.5,
              color: VARIATION_B_LABEL_TERTIARY,
            }}
          >
            {weekday}
          </div>
        ))}
      </div>

      <div className="mt-2 hidden grid-cols-7 gap-1.5 sm:grid">
        {days.map((day) => {
          if (!day.isCurrentMonth) {
            return <div key={day.id} className="h-[132px] rounded-md opacity-40" />
          }

          const visibleSessions = day.sessions.slice(0, 3)
          const overflow = Math.max(0, day.sessions.length - visibleSessions.length)

          return (
            <button
              key={day.id}
              type="button"
              onClick={() => onSelectDay?.(day.id)}
              style={{
                background: VARIATION_B_BG_ELEVATED,
                borderRadius: 12,
                padding: 10,
                boxShadow: VARIATION_B_SHADOW_1,
                border: day.isToday
                  ? `2px solid ${VARIATION_B_ACCENT}`
                  : day.isSelected
                    ? `2px solid ${VARIATION_B_SELECTED_BORDER}`
                    : "2px solid transparent",
              }}
              className={cn(
                "group flex h-[132px] flex-col overflow-hidden text-left transition",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 15,
                    fontWeight: day.isToday ? 700 : 600,
                    color: day.isToday ? VARIATION_B_ACCENT : VARIATION_B_LABEL,
                  }}
                >
                  {day.dayNumber}
                </span>
                {day.sessionCount > 0 ? (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: VARIATION_B_LABEL_TERTIARY,
                    }}
                  >
                    {day.sessionCount.toLocaleString("pt-BR")}
                  </span>
                ) : null}
              </div>

              <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden" style={{ gap: 2 }}>
                {visibleSessions.map((session) => {
                  const kind = session.kind === "questions" ? "questions" : "study"
                  const visual = CRONOGRAMA_SESSION_VISUALS[kind]
                  const SessionIcon = visual.icon
                  const tone = resolveVariationBChipTone(session.label, session.color)
                  const chipStyle = session.color
                    ? {
                        backgroundColor: tone.soft,
                        color: tone.dot,
                      }
                    : {
                        backgroundColor: VARIATION_B_FILL_QUATERNARY,
                        color: VARIATION_B_LABEL_TERTIARY,
                      }

                  return (
                    <div
                      key={session.id}
                      title={session.label}
                      aria-label={session.label}
                      className="flex items-center gap-1.5"
                      style={{
                        ...chipStyle,
                        fontSize: 10,
                        fontWeight: 600,
                        padding: "2px 6px",
                        borderRadius: 4,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        textAlign: "left",
                        lineHeight: 1.2,
                      }}
                    >
                      <span
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                        aria-hidden="true"
                        style={{
                          backgroundColor: visual.background,
                          color: visual.color,
                        }}
                      >
                        <SessionIcon className="h-2.5 w-2.5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{session.label}</span>
                    </div>
                  )
                })}

                {overflow > 0 ? (
                  <span
                    style={{
                      paddingLeft: 6,
                      fontSize: 10,
                      color: VARIATION_B_LABEL_TERTIARY,
                    }}
                  >
                    +{overflow}
                  </span>
                ) : null}
              </div>
            </button>
          )
        })}
      </div>

      {/* MOBILE: Variação B — exato conforme o design B_PlannerMobile */}
      <div className="sm:hidden">
        {/* Título grande + nav arrows */}
        <div style={{ padding: "0 0 16px" }}>
          <div
            style={{
              fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
              fontStyle: "italic",
              fontSize: 15,
              color: VARIATION_B_LABEL_SECONDARY,
            }}
          >
            mês de
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginTop: 2,
            }}
          >
            <h2
              style={{
                fontSize: 40,
                fontWeight: 700,
                letterSpacing: -1,
                margin: 0,
                lineHeight: 1,
                color: VARIATION_B_LABEL,
              }}
            >
              {title}
            </h2>
            <div style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}>
              <button
                type="button"
                onClick={onGoToday}
                disabled={!onGoToday || isOnCurrentMonth}
                aria-label="Ir para mês atual"
                style={{
                  height: 32,
                  borderRadius: 16,
                  background: VARIATION_B_BG_ELEVATED,
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: !onGoToday || isOnCurrentMonth ? "default" : "pointer",
                  boxShadow: VARIATION_B_SHADOW_1,
                  color: VARIATION_B_LABEL,
                  padding: "0 12px",
                  fontSize: 12,
                  fontWeight: 700,
                  opacity: !onGoToday || isOnCurrentMonth ? 0.45 : 1,
                }}
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={onNavigatePrev}
                aria-label="Mês anterior"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  background: VARIATION_B_BG_ELEVATED,
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  boxShadow: VARIATION_B_SHADOW_1,
                  color: VARIATION_B_LABEL,
                }}
              >
                <ChevronLeft style={{ width: 14, height: 14 }} />
              </button>
              <button
                type="button"
                onClick={onNavigateNext}
                aria-label="Próximo mês"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  background: VARIATION_B_BG_ELEVATED,
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  boxShadow: VARIATION_B_SHADOW_1,
                  color: VARIATION_B_LABEL,
                }}
              >
                <ChevronRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* Rings concêntricos + stats */}
          <div style={{ display: "flex", gap: 16, marginTop: 20, alignItems: "center" }}>
            {/* Outer ring (study, purple) com inner ring (questions, green) */}
            <div style={{ position: "relative", width: 84, height: 84, flexShrink: 0 }}>
              <svg viewBox="0 0 84 84" style={{ width: "100%", height: "100%" }} aria-hidden="true">
                <circle
                  cx="42"
                  cy="42"
                  r={outerR}
                  fill="none"
                  stroke="var(--fill-secondary)"
                  strokeWidth={8}
                />
                <circle
                  cx="42"
                  cy="42"
                  r={outerR}
                  fill="none"
                  stroke="oklch(62% 0.15 295)"
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeDasharray={`${outerCirc} ${outerCirc}`}
                  strokeDashoffset={outerOffset}
                  transform="rotate(-90 42 42)"
                />
              </svg>
              <div style={{ position: "absolute", inset: 6 }}>
                <svg
                  viewBox="0 0 72 72"
                  style={{ width: "100%", height: "100%" }}
                  aria-hidden="true"
                >
                  <circle
                    cx="36"
                    cy="36"
                    r={innerR}
                    fill="none"
                    stroke="var(--fill-secondary)"
                    strokeWidth={6}
                  />
                  <circle
                    cx="36"
                    cy="36"
                    r={innerR}
                    fill="none"
                    stroke="oklch(68% 0.15 150)"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeDasharray={`${innerCirc} ${innerCirc}`}
                    strokeDashoffset={innerOffset}
                    transform="rotate(-90 36 36)"
                  />
                </svg>
              </div>
            </div>

            {/* Labels Estudo + Questões */}
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    background: "oklch(62% 0.15 295)",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 13, color: VARIATION_B_LABEL_SECONDARY, flex: 1 }}>
                  Estudo
                </span>
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: -0.3,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {studyDoneLabel}
                  <span style={{ color: VARIATION_B_LABEL_TERTIARY, fontWeight: 600 }}>
                    {studyGoalLabel}
                  </span>
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    background: "oklch(68% 0.15 150)",
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 13, color: VARIATION_B_LABEL_SECONDARY, flex: 1 }}>
                  Questões
                </span>
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: -0.3,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {questionsDoneLabel}
                  <span style={{ color: VARIATION_B_LABEL_TERTIARY, fontWeight: 600 }}>
                    {questionsGoalLabel}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Grade do mês */}
        <div style={{ padding: "8px 0 0" }}>
          {/* Cabeçalhos D S T Q Q S S */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
              marginBottom: 6,
            }}
          >
            {MOBILE_WEEKDAY_HEADERS.map((header, index) => (
              <div
                key={`mh-${index}`}
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: VARIATION_B_LABEL_TERTIARY,
                  textAlign: "center",
                  padding: "4px 0",
                  letterSpacing: 0.5,
                }}
              >
                {header}
              </div>
            ))}
          </div>

          {/* Células */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3 }}>
            {days.map((day) => {
              const isHighlighted = day.id === effectiveHighlightId && day.isCurrentMonth
              const dots = day.isCurrentMonth ? day.sessions.slice(0, 3) : []
              const cellBg = day.isToday
                ? VARIATION_B_ACCENT
                : !day.isCurrentMonth
                  ? "transparent"
                  : isHighlighted
                    ? VARIATION_B_SELECTED_BORDER
                    : VARIATION_B_BG_ELEVATED
              const cellColor =
                day.isToday || isHighlighted
                  ? "#fff"
                  : !day.isCurrentMonth
                    ? VARIATION_B_LABEL_QUATERNARY
                    : VARIATION_B_LABEL

              return (
                <button
                  key={`mc-${day.id}`}
                  type="button"
                  disabled={!day.isCurrentMonth}
                  onClick={() => {
                    if (day.isCurrentMonth) setMobileHighlightId(day.id)
                  }}
                  style={{
                    aspectRatio: "0.9",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    paddingTop: 6,
                    gap: 3,
                    borderRadius: 8,
                    background: cellBg,
                    color: cellColor,
                    fontSize: 13,
                    fontWeight: day.isToday || isHighlighted ? 700 : 500,
                    boxShadow:
                      day.isCurrentMonth && !day.isToday && !isHighlighted
                        ? VARIATION_B_SHADOW_1
                        : "none",
                    border: "none",
                    cursor: day.isCurrentMonth ? "pointer" : "default",
                  }}
                >
                  <span style={{ fontSize: 13 }}>{day.dayNumber}</span>
                  {dots.length > 0 ? (
                    <div style={{ display: "flex", gap: 1.5 }}>
                      {dots.map((session) => {
                        const tone = resolveVariationBChipTone(session.label, session.color)
                        return (
                          <span
                            key={session.id}
                            style={{
                              width: 4,
                              height: 4,
                              borderRadius: 2,
                              background: day.isToday ? "rgba(255,255,255,0.9)" : tone.dot,
                            }}
                          />
                        )
                      })}
                    </div>
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>

        {/* Sheet do dia selecionado */}
        {mobileHighlightDay ? (
          <div
            style={{
              marginTop: 16,
              background: VARIATION_B_BG_ELEVATED,
              borderRadius: "22px 22px 0 0",
              padding: "16px 20px 28px",
              boxShadow: "0 -8px 24px rgba(0,0,0,0.04)",
              marginLeft: -16,
              marginRight: -16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                    fontStyle: "italic",
                    fontSize: 13,
                    color: VARIATION_B_LABEL_SECONDARY,
                    marginBottom: 2,
                  }}
                >
                  {sheetEyebrow}
                </div>
                <div
                  style={{
                    fontSize: 26,
                    fontWeight: 700,
                    letterSpacing: -0.6,
                    color: VARIATION_B_LABEL,
                  }}
                >
                  {sheetTitle}
                </div>
              </div>
              {mobileHighlightDay.sessionCount > 0 ? (
                <span
                  style={{
                    background: "var(--accent-soft)",
                    color: "var(--accent-on-soft)",
                    padding: "6px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {mobileHighlightDay.sessionCount}{" "}
                  {mobileHighlightDay.sessionCount === 1 ? "sessão" : "sessões"}
                </span>
              ) : null}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {mobileHighlightDay.sessions.length ? (
                mobileHighlightDay.sessions.map((session) => {
                  const tone = resolveVariationBChipTone(session.label, session.color)
                  const kind = session.kind === "questions" ? "questions" : "study"
                  const visual = CRONOGRAMA_SESSION_VISUALS[kind]
                  const KindIcon = visual.icon
                  const sessionAccent = session.color ? tone.dot : "var(--accent)"
                  const isSaving = Boolean(
                    session.sessionId && completingSessionId === session.sessionId,
                  )
                  return (
                    <article
                      key={`ds-${session.id}`}
                      style={{
                        background: VARIATION_B_BG_ELEVATED,
                        borderRadius: 12,
                        padding: "12px 14px",
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        position: "relative",
                        overflow: "hidden",
                        border: "0.5px solid var(--sep)",
                        textAlign: "left",
                        width: "100%",
                        boxShadow: VARIATION_B_SHADOW_1,
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          left: 0,
                          width: 3,
                          background: session.color ? tone.dot : VARIATION_B_LABEL_TERTIARY,
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: session.color ? tone.dot : VARIATION_B_LABEL_SECONDARY,
                            textTransform: "uppercase",
                            letterSpacing: 0.6,
                            marginBottom: 2,
                          }}
                        >
                          {session.label}
                        </div>
                        <div
                          style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}
                        >
                          <KindIcon
                            style={{ width: 12, height: 12, flexShrink: 0, color: visual.color }}
                          />
                          <span style={{ fontSize: 12, color: visual.color }}>{visual.label}</span>
                        </div>
                      </div>
                      <CronogramaQuickCompleteCircle
                        completed={Boolean(session.isCompleted)}
                        saving={isSaving}
                        onClick={
                          session.sessionId && !session.isCompleted
                            ? () => onQuickCompleteSession?.(session.sessionId as string)
                            : undefined
                        }
                        accentColor={sessionAccent}
                        ariaLabel={
                          session.isCompleted
                            ? `${session.label} concluída`
                            : `Marcar ${session.label} como concluída`
                        }
                      />
                    </article>
                  )
                })
              ) : (
                <div
                  style={{
                    minHeight: 112,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "16px 12px",
                    textAlign: "center",
                  }}
                >
                  <CronogramaRelaxEmptyState
                    className="max-w-[260px]"
                    imageClassName="w-[175px]"
                    copyClassName="text-[13px]"
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function CronogramaMonthViewSkeleton({
  daySlots = 35,
  className,
}: CronogramaMonthViewSkeletonProps) {
  const safeDaySlots = Math.max(28, daySlots)

  return (
    <section
      aria-busy="true"
      aria-label="Carregando visão mensal"
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-surface px-4 py-5 sm:px-6",
        className,
      )}
    >
      <div className="animate-pulse space-y-4">
        <div className="h-4 w-24 rounded bg-[color:var(--ds-surface-2)]" />
        <div className="h-10 w-64 rounded bg-[color:var(--ds-surface-2)]" />
        <div className="h-5 w-72 rounded bg-[color:var(--ds-surface-2)]" />
      </div>

      <div className="mt-5 hidden sm:block">
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }).map((_, index) => (
            <div
              key={`month-weekday-skeleton-${index}`}
              className="mx-auto h-4 w-10 animate-pulse rounded bg-[color:var(--ds-surface-2)]"
            />
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {Array.from({ length: safeDaySlots }).map((_, index) => (
            <div
              key={`month-cell-skeleton-${index}`}
              className="h-[132px] overflow-hidden rounded-xl border border-border bg-surface p-2"
            >
              <div className="h-full w-full animate-pulse rounded-lg bg-[color:var(--ds-surface-2)]" />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:hidden">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={`month-mobile-skeleton-${index}`}
            className="h-[74px] overflow-hidden rounded-xl border border-border bg-surface p-2"
          >
            <div className="h-full w-full animate-pulse rounded-lg bg-[color:var(--ds-surface-2)]" />
          </div>
        ))}
      </div>
    </section>
  )
}
