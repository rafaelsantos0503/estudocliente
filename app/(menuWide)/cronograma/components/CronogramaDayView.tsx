"use client"

import { BookOpen, Check, ChevronLeft, ChevronRight, Clock3, Loader2 } from "lucide-react"
import { cn } from "@/lib/cn"
import { CronogramaMetricRing } from "./CronogramaMetricRing"
import { CronogramaQuickCompleteCircle } from "./CronogramaQuickCompleteCircle"
import { CronogramaRelaxEmptyState } from "./CronogramaRelaxEmptyState"
import { CRONOGRAMA_SESSION_VISUALS } from "./cronograma-session-visuals"

export type CronogramaDayStripItem = {
  id: string
  weekdayLabel: string
  dayNumber: number
  hasSessions: boolean
  isToday: boolean
  isSelected: boolean
}

export type CronogramaDaySessionItem = {
  id: string
  timeLabel: string
  subjectLabel: string
  title: string
  detailLabel: string
  color?: string
  isQuestionLike?: boolean
  isStartable?: boolean
  isCompleted?: boolean
}

type CronogramaDayViewProps = {
  date: Date
  dayEyebrow: string
  dayNumber: number
  dayLabel: string
  weekStrip: CronogramaDayStripItem[]
  summaryPercent: number
  summaryTotalLabel: string
  summarySessionsLabel: string
  monthStudyDoneLabel: string
  monthStudyGoalLabel: string
  monthStudyProgress: number
  monthQuestionsDoneLabel: string
  monthQuestionsGoalLabel: string
  monthQuestionsProgress: number
  streakDays: number
  headlineLabel: string
  sessions: CronogramaDaySessionItem[]
  sessionsLoading?: boolean
  onSelectStripDay?: (dayId: string) => void
  onQuickCompleteSession?: (sessionId: string) => void
  completingSessionId?: string | null
  onNavigatePrev?: () => void
  onNavigateNext?: () => void
  onGoToday?: () => void
  isOnToday?: boolean
  onEditDay?: () => void
  onOpenSession?: (sessionId: string) => void
  className?: string
}

const SERIF = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif'

const clampPercent = (value: number) => {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

const formatWeekdayReadable = (date: Date) =>
  date.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "").trim().toLowerCase()

const formatMonthShort = (date: Date) =>
  date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").trim().toLowerCase()

export function CronogramaDayView({
  date,
  dayEyebrow,
  dayNumber,
  dayLabel,
  weekStrip,
  summaryPercent,
  summaryTotalLabel,
  summarySessionsLabel,
  monthStudyDoneLabel,
  monthStudyGoalLabel,
  monthStudyProgress,
  monthQuestionsDoneLabel,
  monthQuestionsGoalLabel,
  monthQuestionsProgress,
  streakDays,
  headlineLabel,
  sessions,
  sessionsLoading = false,
  onSelectStripDay,
  onQuickCompleteSession,
  completingSessionId,
  onNavigatePrev,
  onNavigateNext,
  onGoToday,
  isOnToday = false,
  onEditDay,
  onOpenSession,
  className,
}: CronogramaDayViewProps) {
  const normalizedSummaryPercent = clampPercent(summaryPercent)
  const weekdayLabel = formatWeekdayReadable(date)
  const monthShortLabel = formatMonthShort(date)
  const mobileEyebrow = dayEyebrow === "hoje" ? `hoje · ${weekdayLabel}` : weekdayLabel
  const firstSessionTime = sessions[0]?.timeLabel ?? "--:--"
  const mobileSummaryLabel = `${sessions.length} ${sessions.length === 1 ? "sessão" : "sessões"} · começa ${firstSessionTime}`

  return (
    <>
      <section className={cn("space-y-4 sm:hidden", className)}>
        <div className="px-1 pt-1">
          <div className="text-[15px] italic text-[var(--label-secondary)]" style={{ fontFamily: SERIF }}>
            {mobileEyebrow}
          </div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <div className="flex items-end gap-2">
              <h1 className="m-0 text-[64px] font-bold leading-[0.95] tracking-[-0.08em] text-[var(--label)]">
                {dayNumber}
              </h1>
              <span className="pb-2 text-[22px] font-semibold tracking-[-0.03em] text-[var(--label-secondary)]">
                {monthShortLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onGoToday}
                disabled={!onGoToday || isOnToday}
                className="flex h-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] px-3 text-[12px] font-semibold text-[var(--label)] shadow-[var(--shadow-1)] disabled:cursor-default disabled:opacity-45"
                aria-label="Ir para hoje"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={onNavigatePrev}
                className="flex h-8 w-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] text-[var(--label)] shadow-[var(--shadow-1)]"
                aria-label="Dia anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onNavigateNext}
                className="flex h-8 w-8 items-center justify-center rounded-full border-0 bg-[var(--bg-elevated)] text-[var(--label)] shadow-[var(--shadow-1)]"
                aria-label="Próximo dia"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-[18px] flex items-center gap-[14px] rounded-2xl bg-[var(--bg-elevated)] px-4 py-[14px] shadow-[var(--shadow-1)]">
            <div className="relative h-[72px] w-[72px] shrink-0">
              <svg viewBox="0 0 72 72" className="h-[72px] w-[72px]">
                <circle cx="36" cy="36" r="28" fill="none" stroke="var(--sep)" strokeWidth="7" />
                <circle
                  cx="36"
                  cy="36"
                  r="28"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 28}`}
                  strokeDashoffset={`${2 * Math.PI * 28 * (1 - normalizedSummaryPercent / 100)}`}
                  transform="rotate(-90 36 36)"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[14px] font-bold tracking-[-0.02em] text-[var(--label)]">
                {normalizedSummaryPercent}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--label-tertiary)]">
                Plano de hoje
              </div>
              <div className="mt-0.5 text-[22px] font-bold tracking-[-0.03em] text-[var(--label)]">
                {summaryTotalLabel}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--label-secondary)]">
                {sessions.length ? mobileSummaryLabel : summarySessionsLabel}
              </div>
            </div>
          </div>
        </div>

        <div className="px-1 pb-2">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <div className="text-[13px] italic text-[var(--label-secondary)]" style={{ fontFamily: SERIF }}>
              linha do tempo
            </div>
            <button
              type="button"
              onClick={onEditDay}
              className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--accent)]"
            >
              Editar
            </button>
          </div>

          {sessionsLoading ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-2xl bg-[var(--bg-elevated)] shadow-[var(--shadow-1)]">
              <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--label-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando sessões...
              </div>
            </div>
          ) : sessions.length ? (
            <div className="relative pl-12">
              <div className="absolute bottom-3 left-[37px] top-3 w-[1.5px] bg-[var(--sep)]" />
              {sessions.map((session) => {
                const isNext = Boolean(session.isStartable && !session.isCompleted)
                const accentColor = session.color || "var(--accent)"
                const isSaving = Boolean(completingSessionId && completingSessionId === session.id)

                return (
                  <div key={session.id} className="relative mb-[10px]">
                    <div
                      className={cn(
                        "absolute left-[-48px] top-3 w-[38px] pr-1 text-right text-[11px] font-bold tabular-nums",
                        isNext ? "text-[var(--accent)]" : "text-[var(--label-tertiary)]",
                      )}
                    >
                      {session.timeLabel}
                    </div>
                    <div
                      className="absolute left-[-12px] top-4 h-[11px] w-[11px] rounded-full"
                      style={{
                        background: session.isCompleted ? "#23a55a" : isNext ? "var(--accent)" : "var(--bg-elevated)",
                        border: session.isCompleted || isNext ? "none" : `2px solid ${accentColor}`,
                        boxShadow: isNext ? "0 0 0 4px var(--accent-soft)" : "none",
                      }}
                    />

                    <div className="relative flex items-center gap-3 overflow-hidden rounded-xl bg-[var(--bg-elevated)] px-[14px] py-3 shadow-[var(--shadow-1)]">
                      <div
                        className="absolute inset-y-0 left-0 w-[3px]"
                        style={{ background: session.color || "var(--accent)" }}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold capitalize text-[var(--label)]">
                          {session.title}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[var(--label-tertiary)]">{session.detailLabel}</div>
                      </div>

                      <CronogramaQuickCompleteCircle
                        completed={Boolean(session.isCompleted)}
                        saving={isSaving}
                        onClick={
                          !session.isCompleted && onQuickCompleteSession
                            ? () => onQuickCompleteSession(session.id)
                            : undefined
                        }
                        accentColor={accentColor}
                        ariaLabel={
                          session.isCompleted
                            ? `${session.title} concluída`
                            : `Marcar ${session.title} como concluída`
                        }
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--bg-elevated)] px-6 py-10 text-center shadow-[var(--shadow-1)]">
              <CronogramaRelaxEmptyState
                className="max-w-[280px]"
                imageClassName="w-[180px]"
                copyClassName="text-[13px]"
              />
            </div>
          )}
        </div>
      </section>

      <section className={cn("hidden overflow-hidden rounded-2xl border border-border bg-surface sm:block", className)}>
        <div className="grid lg:grid-cols-[380px_minmax(0,1fr)]">
          <aside className="border-b border-border px-5 py-6 lg:border-b-0 lg:border-r lg:px-7">
            <div>
              <div className="text-label italic text-muted">{dayEyebrow}</div>
              <div className="mt-1 text-h1 font-bold leading-none text-text">{dayNumber}</div>
              <div className="mt-1 text-body text-muted">{dayLabel}</div>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-1">
                  {weekStrip.map((day) => (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => onSelectStripDay?.(day.id)}
                  className={cn(
                    "rounded-xl border px-1 py-2 text-center transition",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2",
                    day.isSelected
                      ? "border-[color:var(--accent-outline)] bg-[var(--accent-soft)] text-[var(--label)] shadow-[var(--shadow-1)]"
                      : day.isToday
                        ? "border-[color:var(--brand-purple)] bg-surface text-text"
                        : "border-border bg-surface text-text hover:border-[rgba(122,77,255,0.35)]",
                  )}
                >
                  <div
                    className={cn(
                      "text-tiny font-semibold uppercase tracking-wide",
                      day.isSelected
                        ? "text-[var(--accent-on-soft)]"
                        : day.isToday
                          ? "text-[color:var(--brand-purple)]"
                          : "text-muted",
                    )}
                  >
                    {day.weekdayLabel}
                  </div>
                  <div className="mt-0.5 text-h5 font-bold leading-none">{day.dayNumber}</div>
                  <span
                    className={cn(
                      "mx-auto mt-1 block h-1 w-1 rounded-full",
                      day.hasSessions
                        ? day.isSelected
                          ? "bg-[var(--accent)]"
                          : "bg-[color:var(--brand-purple)]"
                        : "bg-transparent",
                    )}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>

            <div className="mt-7">
              <div className="text-label italic text-muted">resumo do dia</div>
              <div className="mt-2 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg viewBox="0 0 80 80" className="h-20 w-20">
                      <circle cx="40" cy="40" r="34" fill="none" stroke="var(--sep)" strokeWidth="8" />
                      <circle
                        cx="40"
                        cy="40"
                        r="34"
                        fill="none"
                        stroke="var(--brand-purple)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={`${2 * Math.PI * 34}`}
                        strokeDashoffset={`${2 * Math.PI * 34 * (1 - normalizedSummaryPercent / 100)}`}
                        transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-ui font-semibold text-text">
                      {normalizedSummaryPercent}%
                    </span>
                  </div>

                  <div>
                    <div className="text-h4 font-bold text-text">{summaryTotalLabel}</div>
                    <div className="text-body text-muted">{summarySessionsLabel}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-7">
              <div className="text-label italic text-muted">mês</div>
              <div className="mt-3 flex flex-wrap items-center gap-5">
                <CronogramaMetricRing
                  size="sm"
                  label="Estudo"
                  valueLabel={monthStudyDoneLabel}
                  goalLabel={monthStudyGoalLabel}
                  progress={monthStudyProgress}
                  color="var(--brand-purple)"
                />
                <CronogramaMetricRing
                  size="sm"
                  label="Questões"
                  valueLabel={monthQuestionsDoneLabel}
                  goalLabel={monthQuestionsGoalLabel}
                  progress={monthQuestionsProgress}
                  color="#35b46a"
                />
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-xl">
                    🔥
                  </span>
                  <span className="text-h5 font-bold text-text">{streakDays}</span>
                </div>
              </div>
            </div>
          </aside>

          <div className="px-5 py-6 lg:px-8">
            <div className="text-label italic text-muted">sessões de hoje</div>
            <h2 className="mt-1 text-h2 font-bold text-text">{headlineLabel}</h2>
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

            <div className="mt-5 min-h-[260px]">
              {sessionsLoading ? (
                <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface)]">
                  <div className="inline-flex items-center gap-2 text-body font-medium text-muted">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Carregando sessões...
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {sessions.length ? (
                    sessions.map((session) => {
                      const Icon = session.isQuestionLike ? BookOpen : Clock3
                      const borderColor = session.color || "var(--brand-purple)"

                      return (
                        <div key={session.id} className="flex items-stretch gap-3">
                          <div className="w-14 pt-4 text-right text-body font-semibold tabular-nums text-muted">
                            {session.timeLabel}
                          </div>

                          <div
                            className="flex flex-1 items-center gap-3 rounded-2xl border border-border bg-[color:var(--ds-surface)] px-4 py-4"
                            style={{ borderLeftWidth: 4, borderLeftColor: borderColor }}
                          >
                            <span
                              className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
                              style={{ backgroundColor: `${borderColor}22`, color: borderColor }}
                            >
                              <Icon className="h-6 w-6" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="truncate text-h5 font-bold capitalize text-text">{session.title}</div>
                              <div className="text-body text-muted">{session.detailLabel}</div>
                            </div>

                            {session.isCompleted ? (
                              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-white">
                                <Check className="h-4 w-4" />
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onQuickCompleteSession?.(session.id)}
                                disabled={!onQuickCompleteSession || Boolean(completingSessionId)}
                                className={cn(
                                  "inline-flex h-9 w-9 items-center justify-center rounded-full border-2 transition",
                                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2",
                                  session.isStartable
                                    ? "border-[color:var(--brand-purple)] bg-[color:var(--accent-soft)] text-[color:var(--brand-purple)]"
                                    : "border-border bg-surface text-muted hover:border-[color:var(--brand-purple)] hover:text-[color:var(--brand-purple)]",
                                  "disabled:cursor-not-allowed disabled:opacity-60",
                                )}
                                aria-label={`Marcar ${session.title} como concluída`}
                              >
                                {completingSessionId === session.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })
                  ) : (
                    <div className="rounded-2xl border border-border bg-[color:var(--ds-surface)] px-5 py-10 text-body italic text-muted">
                      Sem registros.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}


