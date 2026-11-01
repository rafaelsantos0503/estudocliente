"use client"

import { useEffect, useMemo, useState } from "react"
import { apiFetch } from "@/lib/http"

type DashboardResponse = {
  weekly_goal_questions: number
  weekly_answered: number
  weekly_goal_percent: number
  weekly_accuracy_percent: number
  weekly_wrong: number
  simulations_week: number
  streak_days: number
  timezone: string
}

export function HeroOverview() {
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isMounted = true

    const loadDashboard = async () => {
      try {
        const response = await apiFetch<DashboardResponse>("/dashboard", {
          method: "GET",
          cache: "no-store",
        })

        if (isMounted) setData(response)
      } catch (error) {
        console.error("Falha ao carregar o dashboard", error)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    loadDashboard()

    return () => {
      isMounted = false
    }
  }, [])

  const dashboard = useMemo<DashboardResponse>(
    () =>
      data ?? {
        weekly_goal_questions: 0,
        weekly_answered: 0,
        weekly_goal_percent: 0,
        weekly_accuracy_percent: 0,
        weekly_wrong: 0,
        simulations_week: 0,
        streak_days: 0,
        timezone: "UTC",
      },
    [data]
  )

  const safeStreakDays = Number.isFinite(dashboard.streak_days) ? dashboard.streak_days : 0
  const weeklyGoalLabel = `${dashboard.weekly_answered} / ${dashboard.weekly_goal_questions} questoes`
  const weeklyGoalPercent = Number.isFinite(dashboard.weekly_goal_percent)
    ? Math.max(0, Math.min(100, dashboard.weekly_goal_percent))
    : 0
  const weeklyAccuracyLabel = `${Math.round(dashboard.weekly_accuracy_percent)}%`
  const skeleton = "animate-pulse bg-[rgba(30,42,79,0.10)] rounded"
  const streakLabel = safeStreakDays === 1 ? "1 dia" : `${safeStreakDays} dias`

  return (
    <div className="hero-panel hero-overview">
      <div className="hero-overview-header">
        <div className="hero-overview-title">
          <h3>Seu painel de hoje</h3>
          <p>Consistencia vence. Uma questao por vez.</p>
        </div>

        <div className="hero-overview-streak" aria-label="Sequencia de estudos">
          <i className="fas fa-fire" aria-hidden="true" />
          {isLoading ? (
            <span className={`${skeleton} inline-block h-4 w-12`} />
          ) : (
            <span>{streakLabel}</span>
          )}
        </div>
      </div>

      <div className="hero-overview-progress" aria-label="Meta semanal">
        <div className="hero-overview-progress-top">
          <span>Meta da semana</span>
          <strong>
            {isLoading ? <span className={`${skeleton} inline-block h-4 w-28`} /> : weeklyGoalLabel}
          </strong>
        </div>

        <div
          className="hero-progress"
          role="progressbar"
          aria-valuenow={weeklyGoalPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${weeklyGoalPercent}%` }} />
        </div>
      </div>

      <div className="hero-kpis" aria-label="Metricas rapidas">
        <div className="hero-kpi">
          <span>Acerto</span>
          <strong>
            {isLoading ? <span className={`${skeleton} inline-block h-5 w-10`} /> : weeklyAccuracyLabel}
          </strong>
        </div>

        <div className="hero-kpi">
          <span>Semana</span>
          <strong>
            {isLoading ? <span className={`${skeleton} inline-block h-5 w-8`} /> : dashboard.weekly_answered}
          </strong>
        </div>

        <div className="hero-kpi">
          <span>Revisoes</span>
          <strong>
            {isLoading ? <span className={`${skeleton} inline-block h-5 w-8`} /> : dashboard.weekly_wrong}
          </strong>
        </div>

        <div className="hero-kpi">
          <span>Simulados</span>
          <strong>
            {isLoading ? <span className={`${skeleton} inline-block h-5 w-8`} /> : dashboard.simulations_week}
          </strong>
        </div>
      </div>
    </div>
  )
}
