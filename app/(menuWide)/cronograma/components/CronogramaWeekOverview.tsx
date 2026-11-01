"use client"

import { cn } from "@/lib/cn"
import { CronogramaMetricRing } from "./CronogramaMetricRing"

type CronogramaWeekOverviewProps = {
  title: string
  monthLabel: string
  plannedSessions: number
  studyDoneLabel: string
  studyGoalLabel: string
  studyProgress: number
  questionsDoneLabel: string
  questionsGoalLabel: string
  questionsProgress: number
  streakDays: number
  className?: string
}

export function CronogramaWeekOverview({
  title,
  monthLabel,
  plannedSessions,
  studyDoneLabel,
  studyGoalLabel,
  studyProgress,
  questionsDoneLabel,
  questionsGoalLabel,
  questionsProgress,
  streakDays,
  className,
}: CronogramaWeekOverviewProps) {
  const sessionsLabel = plannedSessions === 1 ? "sessão" : "sessões"
  const streakDaysLabel = streakDays === 1 ? "dia" : "dias"

  return (
    <section
      className={cn("rounded-2xl border border-border bg-surface px-4 py-5 sm:px-6", className)}
    >
      <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <div className="text-label italic text-muted">semana de</div>
          <h2 className="mt-1 text-h1 font-bold text-text">{title}</h2>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-body text-muted">
            <span>{monthLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="font-semibold text-brand-blue">
                {plannedSessions.toLocaleString("pt-BR")} {sessionsLabel}
              </span>{" "}
              planejadas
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
    </section>
  )
}
