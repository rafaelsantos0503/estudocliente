"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { TrialAdsSlot } from "@/components/ads/TrialAdsSlot"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { SubjectPieChart } from "@/components/progresso/SubjectPieChart"
import { ApiError, apiFetch } from "@/lib/http"
import {
  getCurrentPathWithSearch,
  logoutToLogin,
} from "@/lib/session"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowLeft,
  CalendarClock,
  Clock3,
  Eye,
  FileText,
  Filter,
  Flag,
  Info,
  Landmark,
  ListChecks,
  ListFilter,
  Rocket,
  Search,
  Target,
} from "lucide-react"
import { toast } from "sonner"
import { PAYMENTS_ENABLED } from "@/lib/features"

const Spinner = ({ className }: { className?: string }) => (
  <span
    aria-label="Carregando"
    className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-[rgba(30,42,79,0.18)] border-t-brand-blue ${className ?? ""}`}
    style={{ animation: "spin 1s linear infinite" }}
  />
)

const Skeleton = ({ className }: { className?: string }) => (
  <div className={`animate-pulse rounded-md bg-[rgba(30,42,79,0.10)] ${className ?? ""}`} />
)

function RemainingReportsBadge({ remaining }: { remaining: number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-brand-blue/25 bg-brand-blue/10 px-2 py-1 text-micro font-semibold text-brand-blue">
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-blue px-1.5 text-micro font-semibold leading-none text-white">
        {remaining}
      </span>
      Relatórios restantes neste concurso
    </span>
  )
}

function AdditionalReportsBadge({ remaining }: { remaining: number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-micro font-semibold text-emerald-700">
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-micro font-semibold leading-none text-white">
        {remaining}
      </span>
      Creditos adicionais de relatorio
    </span>
  )
}

function PaceThermometer({ currentTimeSec }: { currentTimeSec: number }) {
  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) return null

  const maxTime = 180
  const progress = Math.max(0, Math.min(100, (currentTimeSec / maxTime) * 100))
  const markerProgress = 100 - progress

  const getIndicatorColor = () => {
    if (progress <= 40) return "bg-emerald-500"
    if (progress <= 67) return "bg-amber-500"
    return "bg-red-500"
  }

  return (
    <div className="mt-2 w-full">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400">
        <div
          className="absolute top-1/2 -translate-y-1/2 transition-all duration-300"
          style={{ left: `${markerProgress}%`, transform: "translateX(-50%) translateY(-50%)" }}
        >
          <div
            className={`h-4 w-4 rounded-full border-2 border-white shadow-md ${getIndicatorColor()}`}
          />
        </div>
      </div>

      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>Lento</span>
        <span>Ideal</span>
        <span>Excelente</span>
      </div>

      <div className="mt-2 flex items-start gap-1.5 rounded-md border border-border bg-[rgba(30,42,79,0.06)] p-2">
        <Info className="mt-0.5 h-3 w-3 flex-shrink-0 text-brand-blue" />
        <p className="text-[11px] leading-tight text-muted">
          O ideal para concursos é responder entre{" "}
          <span className="font-medium text-text">1m30s e 2m</span> por questão. Quanto mais rápido,
          mais verde a barra fica!
        </p>
      </div>
    </div>
  )
}

type StatsResponse = {
  period_days: number
  report_scope?: {
    contest_id: string | null
    contest_name: string | null
  } | null
  cards: {
    points: number
    questions_answered: number
    accuracy_percent: number
    streak_days: number
    review_pending: number
    estimated_review_time_sec: number
    avg_time_per_question_sec: number
    study_time_today_sec: number
    simulations_completed: number
  }
  datasets: {
    by_subject: Array<{
      subject_id: string
      name: string
      total_questions: number
      total_correct: number
      accuracy_percent: number
    }>
    by_board: Array<{
      exam_board_id: string
      name: string
      total_questions: number
      total_correct: number
      accuracy_percent: number
    }>
    by_career: Array<{
      career_id: string
      name: string
      total_questions: number
      total_correct: number
      accuracy_percent: number
    }>
    boards_pie: Array<{ exam_board_id: string; name: string; count: number }>
    accuracy_trend: Array<{ date: string; total_questions: number; accuracy_percent: number }>
    accuracy_by_block: Array<{
      date: string
      total_questions: number
      total_correct: number
      accuracy_percent: number
    }>
    accuracy_by_time_bucket: Array<{
      bucket: string
      total_questions: number
      total_correct: number
      accuracy_percent: number
    }>
  }
}

type GoalsResponse = {
  daily_goal_questions: number
  weekly_goal_questions: number
  timezone: string
  updated_at: string
  progress: {
    today_answered: number
    week_answered: number
    today_percent: number
  }
}

type StatsQuotaResponse = {
  performance_insights: {
    scope: "MONTHLY" | "TRIAL"
    limit_type: string
    monthly_limit: number | null
    accumulated_months: number | null
    limit: number
    used: number
    remaining: number
    additional_remaining?: number
    remaining_total?: number
  }
}

type ActivityItem =
  | {
    type: "questoes"
    id: string
    finished_at: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
    total_time_sec: number
  }
  | {
    type: "simulado"
    id: string
    finished_at: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
    avg_time_sec: number
    career: string | null
    board: string | null
  }

type ActivityResponse = {
  data: ActivityItem[]
  pagination: { page: number; page_size: number; total: number; total_pages: number }
}

type GeneratedReport = {
  id: string
  generated_at: string
  period_days: number
  report_scope: {
    contest_id: string | null
    contest_name: string | null
  }
  stats: StatsResponse
}

type GeneratedReportsResponse = {
  data: Array<{
    id: string
    generated_at: string
    period_days: number
    stats: unknown
  }>
}

type CareerOption = {
  id: string
  name: string
  image_url?: string | null
  imageUrl?: string | null
  is_blocked?: boolean
}

type CareersResponse = {
  careers?: CareerOption[]
}

type ContestOption = {
  id: string
  name?: string
  nome?: string
  title?: string
  image_url?: string | null
  imageUrl?: string | null
  career_id?: string | null
  careerId?: string | null
}

type ContestListResponse = {
  data?: ContestOption[]
  contests?: ContestOption[]
  pagination?: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
}

type ContestDetailsResponse = {
  id?: string
  image_url?: string | null
  imageUrl?: string | null
}

type ContestSuggestion = {
  id: string
  name: string
  imageUrl: string | null
  careerId: string | null
  careerName: string | null
  examDate: string | null
  questions_answered: number
  last_answered_at: string | null
}

type ContestSuggestionsResponse = {
  data?: Array<{
    id?: string
    contest_id?: string
    name?: string
    contest_name?: string
    image_url?: string | null
    career_id?: string | null
    career_name?: string | null
    exam_date?: string | null
    questions_answered?: number
    last_answered_at?: string | null
  }>
}

type ReportContestFilterOption = {
  id: string
  label: string
}

const toTwoDigits = (value: number) => String(value).padStart(2, "0")

const formatDuration = (totalSec: number) => {
  const clamped = Math.max(0, Math.floor(totalSec))
  const hours = Math.floor(clamped / 3600)
  const minutes = Math.floor((clamped % 3600) / 60)
  const seconds = clamped % 60
  if (hours > 0) return `${hours}h ${toTwoDigits(minutes)}m`
  if (minutes > 0) return `${minutes}m ${toTwoDigits(seconds)}s`
  return `${seconds}s`
}

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })

const getAccuracyPillClassName = (accuracy: number) => {
  if (accuracy >= 80) return "border-emerald-200 bg-emerald-500/10 text-emerald-700"
  if (accuracy >= 60) return "border-amber-200 bg-amber-500/10 text-amber-700"
  return "border-rose-200 bg-rose-500/10 text-rose-700"
}

const extractContestYear = (name: string, examDate?: string | null): string | null => {
  if (examDate) {
    const parsed = new Date(examDate)
    if (!Number.isNaN(parsed.getTime())) return String(parsed.getFullYear())
  }
  const match = name.match(/(19|20)\d{2}/)
  return match ? match[0] : null
}

const PERFORMANCE_INSIGHT_LIMIT_TYPES = new Set([
  "PERFORMANCE_INSIGHTS_MONTHLY",
  "PERFORMANCE_INSIGHTS_TRIAL_TOTAL",
])
const MIN_QUESTIONS_FOR_REPORT = 1
const CONTESTS_PAGE_SIZE = 20
const CONTESTS_SCROLL_THRESHOLD_PX = 24

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const resolveLimitType = (details: unknown): string | null => {
  if (!isRecord(details)) return null
  const limitType = details.limit_type
  return typeof limitType === "string" ? limitType : null
}

const isValidStatsResponse = (value: unknown): value is StatsResponse =>
  isRecord(value) && isRecord(value.cards) && isRecord(value.datasets)

const normalizeReportScope = (value: unknown): { contest_id: string | null; contest_name: string | null } => {
  if (!isRecord(value)) {
    return {
      contest_id: null,
      contest_name: null,
    }
  }

  const contestId = typeof value.contest_id === "string" ? value.contest_id : null
  const contestName = typeof value.contest_name === "string" ? value.contest_name : null

  return {
    contest_id: contestId,
    contest_name: contestName,
  }
}

const normalizeGeneratedReports = (value: unknown): GeneratedReport[] => {
  if (!isRecord(value)) return []
  const data = value.data
  if (!Array.isArray(data)) return []

  return data
    .map((item) => {
      if (!isRecord(item)) return null

      const id = typeof item.id === "string" ? item.id : null
      const generatedAt = typeof item.generated_at === "string" ? item.generated_at : null
      const periodDays = typeof item.period_days === "number" ? item.period_days : null
      const stats = item.stats

      if (!id || !generatedAt || !periodDays || !isValidStatsResponse(stats)) {
        return null
      }

      return {
        id,
        generated_at: generatedAt,
        period_days: periodDays,
        report_scope: normalizeReportScope(stats.report_scope),
        stats,
      }
    })
    .filter((item): item is GeneratedReport => item !== null)
}

const normalizeContestOptions = (
  list: ContestOption[],
): Array<{ id: string; name: string; imageUrl: string | null; careerId: string | null }> =>
  list.map((contest) => ({
    id: contest.id,
    name: contest.name ?? contest.nome ?? contest.title ?? "Concurso",
    imageUrl: contest.image_url ?? contest.imageUrl ?? null,
    careerId: contest.career_id ?? contest.careerId ?? null,
  }))

export default function ProgressoPage() {
  const searchParams = useSearchParams()
  const autoOpenGenerateDialog = searchParams.get("open_generate") === "1"
  const autoSelectedContestId = useMemo(() => {
    const value = searchParams.get("contest_id")
    if (typeof value !== "string") return null
    const normalized = value.trim()
    return normalized.length > 0 ? normalized : null
  }, [searchParams])
  const autoSelectedContestName = useMemo(() => {
    const value = searchParams.get("contest_name")
    if (typeof value !== "string") return null
    const normalized = value.trim()
    return normalized.length > 0 ? normalized : null
  }, [searchParams])

  const [periodDays] = useState(30)

  const [generatedReports, setGeneratedReports] = useState<GeneratedReport[]>([])
  const [initialReportsLoading, setInitialReportsLoading] = useState(true)
  const [reportsRefreshing, setReportsRefreshing] = useState(false)
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null)
  const [goals, setGoals] = useState<GoalsResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [overviewBusy, setOverviewBusy] = useState(true)
  const [isGeneratingStats, setIsGeneratingStats] = useState(false)

  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false)
  const [goalDaily, setGoalDaily] = useState("20")
  const [goalWeekly, setGoalWeekly] = useState("100")
  const [savingGoals, setSavingGoals] = useState(false)

  const [activityType, setActivityType] = useState<"all" | "questoes" | "simulado">("all")
  const [activityRange, setActivityRange] = useState<"7" | "30" | "all">("30")
  const [activitySearch, setActivitySearch] = useState("")
  const [activityPage, setActivityPage] = useState(1)
  const [activity, setActivity] = useState<ActivityResponse | null>(null)
  const [activityBusy, setActivityBusy] = useState(false)
  const [remainingReports, setRemainingReports] = useState<number | null>(null)
  const [additionalRemainingReports, setAdditionalRemainingReports] = useState<number | null>(null)
  const [remainingTotalReports, setRemainingTotalReports] = useState<number | null>(null)
  const [quotaLoading, setQuotaLoading] = useState(true)
  const [quotaScope, setQuotaScope] = useState<"MONTHLY" | "TRIAL" | null>(null)
  const [quotaContestId, setQuotaContestId] = useState<string | null>(null)
  const [selectedContestFilterId, setSelectedContestFilterId] = useState<string>("all")
  const [reportContestImageById, setReportContestImageById] = useState<Record<string, string | null>>({})

  const [isGenerateDialogOpen, setIsGenerateDialogOpen] = useState(false)
  const [isInsufficientDataDialogOpen, setIsInsufficientDataDialogOpen] = useState(false)
  const [insufficientDataContestName, setInsufficientDataContestName] = useState<string | null>(null)
  const [hasFetchedCareersForDialog, setHasFetchedCareersForDialog] = useState(false)
  const [hasFetchedSuggestionsForDialog, setHasFetchedSuggestionsForDialog] = useState(false)
  const [careers, setCareers] = useState<Array<{ id: string; name: string; imageUrl: string | null }>>([])
  const [careersLoading, setCareersLoading] = useState(false)
  const [careersError, setCareersError] = useState<string | null>(null)
  const [careerSearch, setCareerSearch] = useState("")
  const [selectedCareerId, setSelectedCareerId] = useState<string | null>(null)
  const [contests, setContests] = useState<Array<{ id: string; name: string; imageUrl: string | null; careerId: string | null }>>([])
  const [contestsLoading, setContestsLoading] = useState(false)
  const [contestsLoadingMore, setContestsLoadingMore] = useState(false)
  const [contestsHasMore, setContestsHasMore] = useState(false)
  const [contestsPage, setContestsPage] = useState(1)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [contestSuggestions, setContestSuggestions] = useState<ContestSuggestion[]>([])
  const [contestSuggestionsLoading, setContestSuggestionsLoading] = useState(false)
  const [contestSuggestionsError, setContestSuggestionsError] = useState<string | null>(null)
  const [contestSearch, setContestSearch] = useState("")
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null)
  const contestsQueryKeyRef = useRef("")
  const quotaRequestSeqRef = useRef(0)
  const autoGenerateDialogHandledRef = useRef(false)
  const autoContestSelectionHandledRef = useRef(false)

  const selectedReport = useMemo(
    () => generatedReports.find((report) => report.id === selectedReportId) ?? null,
    [generatedReports, selectedReportId],
  )
  const stats = selectedReport?.stats ?? null
  const hasGeneratedReports = generatedReports.length > 0
  const hasGeneratedStats = Boolean(selectedReport)
  const lastUpdatedAt = selectedReport?.generated_at ?? null

  const statsLoading = isGeneratingStats
  const goalsLoading = overviewBusy && !goals

  const dailyGoalLabel = useMemo(() => {
    if (!goals) return "Defina sua meta para ficar ainda mais motivado."
    return `Hoje: ${goals.progress.today_answered}/${goals.daily_goal_questions} questões`
  }, [goals])

  const dailyGoalPill = useMemo(() => {
    if (!goals) return "0/0"
    return `${goals.progress.today_answered}/${goals.daily_goal_questions}`
  }, [goals])

  const dailyGoalFill = useMemo(() => {
    if (!goals) return 0
    return Math.max(0, Math.min(100, goals.progress.today_percent))
  }, [goals])

  const reviewTimeLabel = useMemo(() => {
    const seconds =
      stats?.cards.avg_time_per_question_sec ?? stats?.cards.estimated_review_time_sec ?? 0
    return formatDuration(seconds)
  }, [stats])

  const reviewPending = stats?.cards.review_pending ?? 0

  const quickSummaryHasData = useMemo(() => {
    const reviewPending = stats?.cards.review_pending ?? 0
    const simulations = stats?.cards.simulations_completed ?? 0
    const avgTime = stats?.cards.avg_time_per_question_sec ?? 0
    const estimated = stats?.cards.estimated_review_time_sec ?? 0
    return reviewPending > 0 || simulations > 0 || avgTime > 0 || estimated > 0
  }, [stats])

  const paceThermometer = stats?.cards.avg_time_per_question_sec ? (
    <PaceThermometer currentTimeSec={stats.cards.avg_time_per_question_sec} />
  ) : null

  const lastUpdatedLabel = useMemo(() => {
    if (!lastUpdatedAt) return "Ainda nao gerado"
    return `Atualizado em ${formatDateTime(lastUpdatedAt)}`
  }, [lastUpdatedAt])

  const quotaRemainingLabel = useMemo(() => {
    if (quotaLoading) return "Carregando saldo..."
    if (remainingReports === null && additionalRemainingReports === null) return ""

    const planText =
      remainingReports === null
        ? ""
        : remainingReports === 1
          ? "1 relatorio restante no plano neste concurso"
          : `${remainingReports} relatorios restantes no plano neste concurso`
    const additionalText =
      additionalRemainingReports && additionalRemainingReports > 0
        ? `+ ${additionalRemainingReports} creditos adicionais`
        : ""

    return [planText, additionalText].filter(Boolean).join(" ")
  }, [additionalRemainingReports, quotaLoading, remainingReports])

  const quotaRemainingBadgeCount = useMemo(() => {
    if (quotaLoading) return null
    if (remainingReports === null) return null
    return remainingReports
  }, [quotaLoading, remainingReports])

  const additionalReportsBadgeCount = useMemo(() => {
    if (quotaLoading) return null
    if (additionalRemainingReports === null || additionalRemainingReports <= 0) return null
    return additionalRemainingReports
  }, [additionalRemainingReports, quotaLoading])

  const isSelectedContestQuotaLoading = useMemo(
    () => Boolean(selectedContestId && quotaContestId === selectedContestId && quotaLoading),
    [quotaContestId, quotaLoading, selectedContestId],
  )

  const shouldShowHeaderQuota = selectedContestFilterId !== "all"

  const reportContestFilterOptions = useMemo<ReportContestFilterOption[]>(() => {
    const options: ReportContestFilterOption[] = [{ id: "all", label: "Todos os concursos" }]
    const seen = new Set<string>()

    for (const report of generatedReports) {
      const contestId = report.report_scope.contest_id
      const contestName = report.report_scope.contest_name
      if (!contestId || seen.has(contestId)) continue
      seen.add(contestId)
      options.push({
        id: contestId,
        label: contestName ?? "Concurso sem nome",
      })
    }

    return options
  }, [generatedReports])

  const filteredGeneratedReports = useMemo(() => {
    if (selectedContestFilterId === "all") return generatedReports
    return generatedReports.filter((report) => report.report_scope.contest_id === selectedContestFilterId)
  }, [generatedReports, selectedContestFilterId])

  const filteredReportsSummary = useMemo(() => {
    if (!filteredGeneratedReports.length) {
      return {
        reports: 0,
        averageAccuracy: 0,
        totalQuestions: 0,
        totalSimulations: 0,
        averageTimePerQuestionSec: 0,
      }
    }

    const aggregate = filteredGeneratedReports.reduce(
      (acc, report) => {
        acc.totalAccuracy += report.stats.cards.accuracy_percent ?? 0
        acc.totalQuestions += report.stats.cards.questions_answered ?? 0
        acc.totalSimulations += report.stats.cards.simulations_completed ?? 0
        acc.totalTimePerQuestion += report.stats.cards.avg_time_per_question_sec ?? 0
        return acc
      },
      { totalAccuracy: 0, totalQuestions: 0, totalSimulations: 0, totalTimePerQuestion: 0 },
    )

    return {
      reports: filteredGeneratedReports.length,
      averageAccuracy: Math.round(aggregate.totalAccuracy / filteredGeneratedReports.length),
      totalQuestions: aggregate.totalQuestions,
      totalSimulations: aggregate.totalSimulations,
      averageTimePerQuestionSec: Math.round(aggregate.totalTimePerQuestion / filteredGeneratedReports.length),
    }
  }, [filteredGeneratedReports])

  const filteredCareers = useMemo(() => {
    const query = careerSearch.trim().toLowerCase()
    if (!query) return careers
    return careers.filter((career) => career.name.toLowerCase().includes(query))
  }, [careers, careerSearch])

  const filteredContests = useMemo(() => {
    const query = contestSearch.trim().toLowerCase()
    if (!query) return contests
    return contests.filter((contest) => contest.name.toLowerCase().includes(query))
  }, [contests, contestSearch])

  const contestImageLookup = useMemo(() => {
    const lookup: Record<string, string | null> = { ...reportContestImageById }

    for (const contest of contests) {
      if (!contest.id || !contest.imageUrl) continue
      if (lookup[contest.id] == null) {
        lookup[contest.id] = contest.imageUrl
      }
    }

    for (const suggestion of contestSuggestions) {
      if (!suggestion.id || !suggestion.imageUrl) continue
      if (lookup[suggestion.id] == null) {
        lookup[suggestion.id] = suggestion.imageUrl
      }
    }

    return lookup
  }, [contestSuggestions, contests, reportContestImageById])

  const highlightedSuggestions = useMemo(() => contestSuggestions.slice(0, 3), [contestSuggestions])

  const selectedCareerName = useMemo(
    () => careers.find((career) => career.id === selectedCareerId)?.name ?? null,
    [careers, selectedCareerId],
  )

  const selectedContestName = useMemo(() => {
    if (!selectedContestId) return null
    return (
      contests.find((contest) => contest.id === selectedContestId)?.name ??
      contestSuggestions.find((contest) => contest.id === selectedContestId)?.name ??
      null
    )
  }, [contestSuggestions, contests, selectedContestId])

  const isSelectedContestQuotaExhausted = useMemo(() => {
    if (!selectedContestId) return false
    if (remainingTotalReports === null || remainingTotalReports > 0) return false
    if (quotaContestId !== selectedContestId) return false
    return true
  }, [quotaContestId, quotaScope, remainingTotalReports, selectedContestId])

  const isGenerateActionDisabled = useMemo(
    () =>
      !selectedContestId ||
      isGeneratingStats ||
      isSelectedContestQuotaExhausted ||
      isSelectedContestQuotaLoading,
    [isGeneratingStats, isSelectedContestQuotaExhausted, isSelectedContestQuotaLoading, selectedContestId],
  )

  const fetchGeneratedReports = useCallback(async (): Promise<GeneratedReport[]> => {
    const response = await apiFetch<GeneratedReportsResponse>("/stats/reports", {
      method: "GET",
      cache: "no-store",
    })
    const reports = normalizeGeneratedReports(response)
    setGeneratedReports(reports)
    return reports
  }, [])

  const fetchQuotaSnapshot = useCallback(async (contestId: string | null) => {
    if (!PAYMENTS_ENABLED) {
      setQuotaContestId(contestId)
      setQuotaLoading(false)
      return
    }
    const requestSeq = quotaRequestSeqRef.current + 1
    quotaRequestSeqRef.current = requestSeq
    setQuotaContestId(contestId)
    setQuotaLoading(true)
    setRemainingReports(null)
    setAdditionalRemainingReports(null)
    setRemainingTotalReports(null)
    try {
      const path = contestId
        ? `/stats/quota?contest_id=${encodeURIComponent(contestId)}`
        : "/stats/quota"
      const quota = await apiFetch<StatsQuotaResponse>(path, {
        method: "GET",
        cache: "no-store",
      })
      if (quotaRequestSeqRef.current !== requestSeq) return
      const remaining = quota.performance_insights?.remaining
      const additional = quota.performance_insights?.additional_remaining
      const total = quota.performance_insights?.remaining_total
      const scope = quota.performance_insights?.scope
      setRemainingReports(typeof remaining === "number" ? Math.max(0, remaining) : null)
      setAdditionalRemainingReports(typeof additional === "number" ? Math.max(0, additional) : 0)
      setRemainingTotalReports(
        typeof total === "number"
          ? Math.max(0, total)
          : Math.max(
              0,
              (typeof remaining === "number" ? remaining : 0) +
                (typeof additional === "number" ? additional : 0),
            ),
      )
      setQuotaScope(scope === "MONTHLY" || scope === "TRIAL" ? scope : null)
      setQuotaContestId(contestId)
    } catch (error) {
      if (quotaRequestSeqRef.current !== requestSeq) return
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }
      setRemainingReports(null)
      setAdditionalRemainingReports(null)
      setRemainingTotalReports(null)
      setQuotaScope(null)
      setQuotaContestId(contestId)
    } finally {
      if (quotaRequestSeqRef.current === requestSeq) {
        setQuotaLoading(false)
      }
    }
  }, [])

  const fetchCareers = useCallback(async () => {
    setCareersLoading(true)
    setCareersError(null)
    try {
      const response = await apiFetch<CareersResponse>("/filters/careers", {
        method: "GET",
        cache: "no-store",
      })
      const list = Array.isArray(response.careers) ? response.careers : []
      const next = list
        .filter((career) => !career.is_blocked)
        .map((career) => ({
          id: career.id,
          name: career.name,
          imageUrl: career.image_url ?? career.imageUrl ?? null,
        }))
      setCareers(next)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }
      setCareers([])
      setCareersError(error instanceof Error ? error.message : "Falha ao carregar profissões.")
    } finally {
      setCareersLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isGenerateDialogOpen) {
      setHasFetchedCareersForDialog(false)
      return
    }
    if (hasFetchedCareersForDialog || careersLoading) return
    setHasFetchedCareersForDialog(true)
    void fetchCareers()
  }, [careersLoading, fetchCareers, hasFetchedCareersForDialog, isGenerateDialogOpen])

  const fetchContestPickerPage = useCallback(
    async (
      query: string,
      page: number,
      careerId: string | null,
    ): Promise<{
      contests: Array<{ id: string; name: string; imageUrl: string | null; careerId: string | null }>
      pagination: ContestListResponse["pagination"]
    }> => {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(CONTESTS_PAGE_SIZE),
        with_questions: "true",
      })
      if (query.trim()) {
        params.set("q", query.trim())
      }
      if (careerId) {
        params.set("career_id", careerId)
      }

      const response = await apiFetch<ContestListResponse>(`/public/contests/picker?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      })

      return {
        contests: normalizeContestOptions(response.data ?? response.contests ?? []),
        pagination: response.pagination,
      }
    },
    [],
  )

  const fetchContestSuggestions = useCallback(async () => {
    setContestSuggestionsLoading(true)
    setContestSuggestionsError(null)
    try {
      const response = await apiFetch<ContestSuggestionsResponse>(`/stats/contests/suggestions?limit=3&period=${periodDays}`, {
        method: "GET",
        cache: "no-store",
      })
      const list = Array.isArray(response.data) ? response.data : []
      const normalized = list
        .map((item) => {
          const id = typeof item.id === "string" ? item.id : typeof item.contest_id === "string" ? item.contest_id : null
          if (!id) return null
          return {
            id,
            name:
              typeof item.name === "string"
                ? item.name
                : typeof item.contest_name === "string"
                  ? item.contest_name
                  : "Concurso",
            imageUrl: typeof item.image_url === "string" ? item.image_url : null,
            careerId: typeof item.career_id === "string" ? item.career_id : null,
            careerName: typeof item.career_name === "string" ? item.career_name : null,
            examDate: typeof item.exam_date === "string" ? item.exam_date : null,
            questions_answered: typeof item.questions_answered === "number" ? Math.max(0, Math.floor(item.questions_answered)) : 0,
            last_answered_at: typeof item.last_answered_at === "string" ? item.last_answered_at : null,
          }
        })
        .filter((item): item is ContestSuggestion => item !== null)

      setContestSuggestions(normalized)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }
      setContestSuggestions([])
      setContestSuggestionsError(error instanceof Error ? error.message : "Falha ao carregar sugestões.")
    } finally {
      setContestSuggestionsLoading(false)
    }
  }, [periodDays])

  useEffect(() => {
    if (!isGenerateDialogOpen) {
      setHasFetchedSuggestionsForDialog(false)
      return
    }
    if (hasFetchedSuggestionsForDialog || contestSuggestionsLoading) return
    setHasFetchedSuggestionsForDialog(true)
    void fetchContestSuggestions()
  }, [contestSuggestionsLoading, fetchContestSuggestions, hasFetchedSuggestionsForDialog, isGenerateDialogOpen])

  useEffect(() => {
    if (!isGenerateDialogOpen) return

    const normalizedSearch = contestSearch.trim()
    const normalizedSearchLower = normalizedSearch.toLowerCase()
    const queryKey = `career:${selectedCareerId ?? "all"}:q:${normalizedSearchLower}`
    contestsQueryKeyRef.current = queryKey
    let cancelled = false

    const timeout = window.setTimeout(() => {
      void (async () => {
        setContestsLoading(true)
        setContestsLoadingMore(false)
        setContestsError(null)
        try {
          const response = await fetchContestPickerPage(normalizedSearch, 1, selectedCareerId)
          if (cancelled || contestsQueryKeyRef.current !== queryKey) return

          setContests(response.contests)
          setContestsPage(1)

          const hasMore = response.pagination
            ? response.pagination.page < response.pagination.total_pages
            : response.contests.length >= CONTESTS_PAGE_SIZE
          setContestsHasMore(hasMore)
        } catch (error) {
          if (cancelled || contestsQueryKeyRef.current !== queryKey) return
          if (error instanceof ApiError && error.status === 401) {
            logoutToLogin(getCurrentPathWithSearch())
            return
          }
          setContests([])
          setContestsHasMore(false)
          setContestsPage(1)
          setContestsError(error instanceof Error ? error.message : "Falha ao carregar concursos.")
        } finally {
          if (!cancelled && contestsQueryKeyRef.current === queryKey) {
            setContestsLoading(false)
          }
        }
      })()
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [contestSearch, fetchContestPickerPage, isGenerateDialogOpen, selectedCareerId])

  const loadMoreContests = useCallback(async () => {
    if (!isGenerateDialogOpen) return
    const normalizedSearch = contestSearch.trim()
    if (!contestsHasMore || contestsLoading || contestsLoadingMore) return

    const nextPage = contestsPage + 1
    const queryKey = `career:${selectedCareerId ?? "all"}:q:${normalizedSearch.toLowerCase()}`

    setContestsLoadingMore(true)
    try {
      const response = await fetchContestPickerPage(normalizedSearch, nextPage, selectedCareerId)
      if (contestsQueryKeyRef.current !== queryKey) return

      setContests((current) => {
        const ids = new Set(current.map((contest) => contest.id))
        const merged = [...current]
        for (const contest of response.contests) {
          if (ids.has(contest.id)) continue
          merged.push(contest)
        }
        return merged
      })
      setContestsPage(nextPage)

      const hasMore = response.pagination
        ? response.pagination.page < response.pagination.total_pages
        : response.contests.length >= CONTESTS_PAGE_SIZE
      setContestsHasMore(hasMore)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }
      setContestsError(error instanceof Error ? error.message : "Falha ao carregar mais concursos.")
    } finally {
      if (contestsQueryKeyRef.current === queryKey) {
        setContestsLoadingMore(false)
      }
    }
  }, [
    contestSearch,
    contestsHasMore,
    contestsLoading,
    contestsLoadingMore,
    contestsPage,
    fetchContestPickerPage,
    isGenerateDialogOpen,
    selectedCareerId,
  ])

  const handleContestListScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      const target = event.currentTarget
      const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
      if (remaining > CONTESTS_SCROLL_THRESHOLD_PX) return
      void loadMoreContests()
    },
    [loadMoreContests],
  )

  useEffect(() => {
    let cancelled = false
    const loadGeneratedReports = async () => {
      setInitialReportsLoading(true)
      try {
        if (cancelled) return
        await fetchGeneratedReports()
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          logoutToLogin(getCurrentPathWithSearch())
          return
        }
        setGeneratedReports([])
      } finally {
        if (!cancelled) setInitialReportsLoading(false)
      }
    }

    void loadGeneratedReports()
    return () => {
      cancelled = true
    }
  }, [fetchGeneratedReports])

  useEffect(() => {
    if (selectedContestFilterId === "all") {
      quotaRequestSeqRef.current += 1
      setQuotaScope(null)
      setQuotaContestId(null)
      setRemainingReports(null)
      setAdditionalRemainingReports(null)
      setRemainingTotalReports(null)
      setQuotaLoading(false)
      return
    }
    void fetchQuotaSnapshot(selectedContestFilterId)
  }, [fetchQuotaSnapshot, selectedContestFilterId])

  useEffect(() => {
    if (!isGenerateDialogOpen || !selectedContestId) return
    void fetchQuotaSnapshot(selectedContestId)
  }, [fetchQuotaSnapshot, isGenerateDialogOpen, selectedContestId])

  useEffect(() => {
    if (!selectedReportId) return
    if (generatedReports.some((report) => report.id === selectedReportId)) return
    setSelectedReportId(null)
  }, [generatedReports, selectedReportId])

  useEffect(() => {
    const contestIds = Array.from(
      new Set(
        generatedReports
          .map((report) => report.report_scope.contest_id)
          .filter((contestId): contestId is string => Boolean(contestId)),
      ),
    )

    if (!contestIds.length) return

    const missingContestIds = contestIds.filter((contestId) => {
      if (reportContestImageById[contestId] !== undefined) return false
      if (contests.some((contest) => contest.id === contestId && Boolean(contest.imageUrl))) return false
      if (contestSuggestions.some((suggestion) => suggestion.id === contestId && Boolean(suggestion.imageUrl))) return false
      return true
    })

    if (!missingContestIds.length) return

    let cancelled = false

    void (async () => {
      const entries = await Promise.all(
        missingContestIds.map(async (contestId) => {
          try {
            const response = await apiFetch<ContestDetailsResponse>(`/public/contests/${encodeURIComponent(contestId)}`, {
              method: "GET",
              cache: "no-store",
            })
            const imageUrl =
              typeof response.image_url === "string"
                ? response.image_url
                : typeof response.imageUrl === "string"
                  ? response.imageUrl
                  : null
            return [contestId, imageUrl] as const
          } catch {
            return [contestId, null] as const
          }
        }),
      )

      if (cancelled) return

      setReportContestImageById((current) => {
        const next = { ...current }
        for (const [contestId, imageUrl] of entries) {
          if (next[contestId] !== undefined) continue
          next[contestId] = imageUrl
        }
        return next
      })
    })()

    return () => {
      cancelled = true
    }
  }, [contestSuggestions, contests, generatedReports, reportContestImageById])

  useEffect(() => {
    if (selectedContestFilterId === "all") return
    const hasSelectedOption = reportContestFilterOptions.some((option) => option.id === selectedContestFilterId)
    if (!hasSelectedOption) {
      setSelectedContestFilterId("all")
    }
  }, [reportContestFilterOptions, selectedContestFilterId])

  useEffect(() => {
    if (!selectedContestId) return
    if (contestsLoading || contestsLoadingMore) return
    const stillExists = contests.some((contest) => contest.id === selectedContestId)
    if (!stillExists) {
      if (autoSelectedContestId && selectedContestId === autoSelectedContestId) {
        return
      }
      setSelectedContestId(null)
    }
  }, [autoSelectedContestId, contests, contestsLoading, contestsLoadingMore, selectedContestId])

  useEffect(() => {
    let cancelled = false

    const loadGoals = async () => {
      setOverviewBusy(true)
      setErrorMessage(null)
      try {
        const goalsResult = await apiFetch<GoalsResponse>("/goals", { method: "GET", cache: "no-store" })
        if (cancelled) return
        setGoals(goalsResult)
        setGoalDaily(String(goalsResult.daily_goal_questions))
        setGoalWeekly(String(goalsResult.weekly_goal_questions))
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          logoutToLogin(getCurrentPathWithSearch())
          return
        }
        setGoals(null)
        setErrorMessage("Falha ao carregar metas.")
      } finally {
        if (!cancelled) setOverviewBusy(false)
      }
    }

    void loadGoals()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (autoGenerateDialogHandledRef.current) return
    if (!autoOpenGenerateDialog) return
    autoGenerateDialogHandledRef.current = true
    setErrorMessage(null)
    setIsGenerateDialogOpen(true)
  }, [autoOpenGenerateDialog])

  useEffect(() => {
    if (!isGenerateDialogOpen) return
    if (autoContestSelectionHandledRef.current) return
    autoContestSelectionHandledRef.current = true
    if (!autoSelectedContestId) return

    setSelectedContestId(autoSelectedContestId)
    if (autoSelectedContestName) {
      setContests((current) => {
        if (current.some((contest) => contest.id === autoSelectedContestId)) return current
        return [{ id: autoSelectedContestId, name: autoSelectedContestName, imageUrl: null, careerId: null }, ...current]
      })
    }
  }, [autoSelectedContestId, autoSelectedContestName, isGenerateDialogOpen])

  useEffect(() => {
    if (!autoGenerateDialogHandledRef.current) return
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    if (!url.searchParams.has("open_generate")) return
    url.searchParams.delete("open_generate")
    url.searchParams.delete("contest_id")
    url.searchParams.delete("contest_name")
    const nextSearch = url.searchParams.toString()
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash ?? ""}`
    window.history.replaceState(window.history.state, "", nextUrl)
  }, [isGenerateDialogOpen])

  const openGenerateDialog = () => {
    setErrorMessage(null)
    setIsGenerateDialogOpen(true)
  }

  const closeGenerateDialog = () => {
    setIsGenerateDialogOpen(false)
  }

  const openInsufficientDataDialog = (contestName?: string | null) => {
    setInsufficientDataContestName(contestName ?? null)
    setIsInsufficientDataDialogOpen(true)
  }

  const closeInsufficientDataDialog = () => {
    setIsInsufficientDataDialogOpen(false)
    setInsufficientDataContestName(null)
  }

  const handleGenerateStats = async ({
    openAfterGenerate = false,
    contestId = selectedContestId,
    contestName = filteredContests.find((contest) => contest.id === selectedContestId)?.name ?? null,
  }: {
    openAfterGenerate?: boolean
    contestId?: string | null
    contestName?: string | null
  } = {}) => {
    if (!contestId) {
      setErrorMessage("Selecione um concurso para gerar o relatório.")
      return
    }
    if (
      !quotaLoading &&
      remainingTotalReports === 0 &&
      quotaContestId === contestId
    ) {
      const isTrialLimit = quotaScope === "TRIAL"
      setErrorMessage(
        isTrialLimit
          ? "Voce atingiu o limite de 3 relatorios para este concurso neste ciclo de trial."
          : "Voce ja atingiu o limite de relatorios para este concurso no mes atual.",
      )
      toast.error(
        isTrialLimit
          ? "Limite de 3 relatorios por concurso no ciclo de trial atingido."
          : "Limite de relatorios deste concurso atingido no mes.",
        {
          action: {
            label: "Ver planos",
            onClick: () => {
              window.location.assign("/conta/planos")
            },
          },
        })
      return
    }

    const query = new URLSearchParams({ period: String(periodDays) })
    query.set("contest_id", contestId)

    setIsGeneratingStats(true)
    setErrorMessage(null)
    try {
      const snapshot = await apiFetch<StatsResponse>(`/stats?${query.toString()}`, {
        method: "GET",
        cache: "no-store",
      })
      const answeredQuestions = snapshot.cards.questions_answered ?? 0
      if (answeredQuestions < MIN_QUESTIONS_FOR_REPORT) {
        closeGenerateDialog()
        setErrorMessage(null)
        openInsufficientDataDialog(contestName)
        return
      }

      await apiFetch<StatsResponse>(`/stats/generate?${query.toString()}`, {
        method: "POST",
        cache: "no-store",
      })
      setReportsRefreshing(true)
      const reports = await fetchGeneratedReports()
      closeGenerateDialog()
      setSelectedContestFilterId(contestId)
      await fetchQuotaSnapshot(contestId)
      if (openAfterGenerate) {
        setSelectedReportId(reports[0]?.id ?? null)
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }

      const limitType = error instanceof ApiError ? resolveLimitType(error.details) : null
      if (error instanceof ApiError && error.code === "PLAN_LIMIT_REACHED" && limitType && PERFORMANCE_INSIGHT_LIMIT_TYPES.has(limitType)) {
        await fetchQuotaSnapshot(contestId)

        const contestLabel = contestName ?? selectedContestName ?? "este concurso"
        const isTrialLimit = limitType === "PERFORMANCE_INSIGHTS_TRIAL_TOTAL"
        const isMonthlyPerContestLimit = limitType === "PERFORMANCE_INSIGHTS_MONTHLY"
        const message = isTrialLimit
          ? "Voce atingiu o limite de 3 relatorios para este concurso neste ciclo de trial."
          : isMonthlyPerContestLimit
            ? `Voce atingiu o limite de relatorios para ${contestLabel} neste mes.`
            : "Voce atingiu o limite de geracao de progresso do seu plano."

        toast.error(message, {
          action: {
            label: "Ver planos",
            onClick: () => {
              window.location.assign("/conta/planos")
            },
          },
        })
        setErrorMessage(
          isTrialLimit
            ? "Os 3 relatorios deste concurso neste ciclo de trial ja foram utilizados."
            : isMonthlyPerContestLimit
              ? "Este concurso ja atingiu o limite mensal. Escolha outro concurso para continuar."
              : "Limite de geracao de progresso atingido para o seu plano.",
        )
        return
      }

      if (error instanceof ApiError && error.status === 422) {
        closeGenerateDialog()
        setErrorMessage(null)
        openInsufficientDataDialog(contestName)
        return
      }

      setErrorMessage(error instanceof Error ? error.message : "Falha ao gerar estatísticas.")
    } finally {
      setReportsRefreshing(false)
      setIsGeneratingStats(false)
    }
  }

  useEffect(() => {
    setActivityPage(1)
  }, [activityType, activityRange, activitySearch])

  useEffect(() => {
    let cancelled = false
    const timeout = window.setTimeout(() => {
      void (async () => {
        setActivityBusy(true)
        try {
          const query = new URLSearchParams()
          query.set("type", activityType)
          query.set("range", activityRange)
          if (activitySearch.trim()) query.set("q", activitySearch.trim())
          query.set("page", String(activityPage))
          query.set("page_size", "20")

          const response = await apiFetch<ActivityResponse>(`/activity?${query.toString()}`, {
            method: "GET",
            cache: "no-store",
          })
          if (cancelled) return
          setActivity(response)
        } catch (error) {
          if (cancelled) return
          if (error instanceof ApiError && error.status === 401) {
            logoutToLogin(getCurrentPathWithSearch())
            return
          }
          setActivity(null)
        } finally {
          if (!cancelled) setActivityBusy(false)
        }
      })()
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [activityPage, activityRange, activitySearch, activityType])

  const saveGoals = async () => {
    const daily = Number(goalDaily)
    const weekly = Number(goalWeekly)
    if (!Number.isFinite(daily) || daily < 1) {
      setErrorMessage("Meta diária inválida.")
      return
    }
    if (!Number.isFinite(weekly) || weekly < 1) {
      setErrorMessage("Meta semanal inválida.")
      return
    }

    setSavingGoals(true)
    setErrorMessage(null)
    try {
      const updated = await apiFetch<GoalsResponse>("/goals", {
        method: "PUT",
        body: JSON.stringify({ daily_goal_questions: daily, weekly_goal_questions: weekly }),
      })
      setGoals(updated)
      setGoalDaily(String(updated.daily_goal_questions))
      setGoalWeekly(String(updated.weekly_goal_questions))
      setIsGoalsModalOpen(false)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Falha ao salvar metas.")
    } finally {
      setSavingGoals(false)
    }
  }

  if (!hasGeneratedStats) {
    return (
      <main className="w-full px-4 py-6 sm:px-6 sm:py-8">
        {/* ── Header ── */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <p className="text-small text-muted">
              Gere relatórios e acompanhe seu desempenho.
              {shouldShowHeaderQuota && quotaRemainingLabel ? (
                <span className="ml-2">({quotaRemainingLabel})</span>
              ) : null}
            </p>
          </div>
          {hasGeneratedReports ? (
            <Button onClick={openGenerateDialog} disabled={isGeneratingStats} className="w-full sm:w-auto">
              {isGeneratingStats ? (
                <>
                  <Spinner />
                  Gerando...
                </>
              ) : (
                "Gerar relatório"
              )}
            </Button>
          ) : null}
        </div>

        <TrialAdsSlot page="progresso" mode="immediate" className="mb-6" />


        {/* ── KPI Cards ── */}
        {!initialReportsLoading && hasGeneratedReports ? (
          <section className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <Card className="relative overflow-hidden border-border shadow-sm">
              <div className="absolute inset-y-0 left-0 w-1 rounded-l-lg bg-brand-blue" />
              <CardContent className="flex items-center gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue sm:h-11 sm:w-11">
                  <FileText className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">Relatórios</div>
                  <div className="mt-0.5 text-h5 font-display text-text sm:mt-1">{filteredReportsSummary.reports}</div>
                </div>
              </CardContent>
            </Card>
            <Card className="relative overflow-hidden border-border shadow-sm">
              <div className="absolute inset-y-0 left-0 w-1 rounded-l-lg bg-emerald-500" />
              <CardContent className="flex items-center gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 sm:h-11 sm:w-11">
                  <i className="fas fa-bullseye text-sm sm:text-base" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">Acerto médio</div>
                  <div className="mt-0.5 text-h5 font-display text-text sm:mt-1">{`${filteredReportsSummary.averageAccuracy}%`}</div>
                </div>
              </CardContent>
            </Card>
            <Card className="relative overflow-hidden border-border shadow-sm">
              <div className="absolute inset-y-0 left-0 w-1 rounded-l-lg bg-cyan-500" />
              <CardContent className="flex items-center gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700 sm:h-11 sm:w-11">
                  <i className="fas fa-list-ol text-sm sm:text-base" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">Questões</div>
                  <div className="mt-0.5 text-h5 font-display text-text sm:mt-1">{filteredReportsSummary.totalQuestions}</div>
                </div>
              </CardContent>
            </Card>
            <Card className="relative overflow-hidden border-border shadow-sm">
              <div className="absolute inset-y-0 left-0 w-1 rounded-l-lg bg-amber-500" />
              <CardContent className="flex items-center gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 sm:h-11 sm:w-11">
                  <i className="fas fa-flag-checkered text-sm sm:text-base" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">Simulados</div>
                  <div className="mt-0.5 text-h5 font-display text-text sm:mt-1">{filteredReportsSummary.totalSimulations}</div>
                </div>
              </CardContent>
            </Card>
            <Card className="relative col-span-2 overflow-hidden border-border shadow-sm lg:col-span-1">
              <div className="absolute inset-y-0 left-0 w-1 rounded-l-lg bg-indigo-500" />
              <CardContent className="flex items-center gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-700 sm:h-11 sm:w-11">
                  <Rocket className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">Tempo médio</div>
                  <div className="mt-0.5 text-h5 font-display text-text sm:mt-1">
                    {formatDuration(filteredReportsSummary.averageTimePerQuestionSec)}
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        ) : null}

        {/* ── Filter Bar ── */}
        {hasGeneratedReports ? (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="inline-flex items-center gap-2 text-ui text-text">
              <ListFilter className="h-4 w-4 text-brand-blue" />
              <span className="font-semibold">{filteredGeneratedReports.length} relatórios</span>
            </div>
            <label className="flex w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 sm:w-auto sm:max-w-[360px]">
              <Filter className="h-4 w-4 shrink-0 text-muted" />
              <select
                className="w-full bg-transparent text-small text-text outline-none"
                value={selectedContestFilterId}
                onChange={(event) => setSelectedContestFilterId(event.target.value)}
              >
                {reportContestFilterOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {/* ── Loading / Empty states ── */}
        {initialReportsLoading && !hasGeneratedReports ? (
          <section className="min-h-[42vh] rounded-lg border border-dashed border-brand-blue/35 bg-brand-blue/5 px-4 py-10 sm:px-6 sm:py-12">
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue/15 text-brand-blue">
                <Spinner className="h-6 w-6" />
              </div>
              <h2 className="text-h5 font-display text-text">Carregando relatórios</h2>
              <p className="mt-2 text-small text-muted">Estamos buscando seus relatórios gerados.</p>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Card key={`report-skeleton-${index}`} className="border-border shadow-sm">
                  <CardContent className="space-y-3 p-5">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-10 w-full rounded-md" />
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        ) : !hasGeneratedReports ? (
          <section className="min-h-[42vh] rounded-lg border border-dashed border-brand-blue/35 bg-brand-blue/5 px-4 py-10 sm:px-6 sm:py-12">
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue/15 text-brand-blue">
                <FileText className="h-7 w-7" />
              </div>
              <h2 className="text-h5 font-display text-text">Nenhum relatório gerado ainda</h2>
              <p className="mt-2 text-small text-muted">
                Selecione profissão e concurso para gerar seu primeiro relatório.
              </p>
              <Button className="mt-5 w-full sm:w-auto" onClick={openGenerateDialog} disabled={isGeneratingStats}>
                Gerar meu primeiro relatório
              </Button>
            </div>
          </section>
        ) : !filteredGeneratedReports.length ? (
          <section className="min-h-[42vh] rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] px-4 py-10 sm:px-6 sm:py-12">
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <h2 className="text-h5 font-display text-text">Nenhum relatório neste concurso</h2>
              <p className="mt-2 text-small text-muted">
                Troque o filtro de concurso ou gere um novo relatório para este contexto.
              </p>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {reportsRefreshing ? (
              <div className="flex items-center justify-center gap-2 text-small text-muted">
                <Spinner />
                Atualizando relatórios...
              </div>
            ) : null}

            {/* ── Mobile: Stacked report cards (< lg) ── */}
            <div className="flex flex-col gap-3 lg:hidden">
              {filteredGeneratedReports.map((report) => {
                const contestId = report.report_scope.contest_id
                const contestName = report.report_scope.contest_name ?? "Relatório geral"
                const roundedAccuracy = Math.round(report.stats.cards.accuracy_percent)
                const contestImageUrl = contestId ? contestImageLookup[contestId] ?? null : null

                return (
                  <article
                    key={report.id}
                    className="group relative overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition-shadow hover:shadow-md"
                  >
                    {/* Top accent line */}
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-blue to-indigo-500" />

                    {/* Contest header */}
                    <div className="flex items-center gap-3 px-4 pb-3 pt-5">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[color:var(--ds-surface-2)] text-brand-blue">
                        {contestImageUrl ? (
                          <img src={contestImageUrl} alt={contestName} className="h-full w-full object-cover" />
                        ) : (
                          <Landmark className="h-5 w-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-ui font-semibold text-text">{contestName}</p>
                        <p className="mt-0.5 text-micro text-muted">
                          {contestId ? "Com filtro por concurso" : "Sem filtro"}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-micro font-bold ${getAccuracyPillClassName(roundedAccuracy)}`}
                      >
                        {`${roundedAccuracy}%`}
                      </span>
                    </div>

                    {/* Secondary info */}
                    <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-[color:var(--ds-surface-2)] px-2.5 py-1 text-[11px] font-semibold text-muted">
                        <CalendarClock className="h-3 w-3" />
                        {formatDateTime(report.generated_at)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-[color:var(--ds-surface-2)] px-2.5 py-1 text-[11px] font-semibold text-muted">
                        <FileText className="h-3 w-3" />
                        {`${report.period_days} dias`}
                      </span>
                    </div>

                    {/* 2×2 Stats grid */}
                    <div className="mx-4 mb-3 grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[color:var(--ds-surface-2)] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          <Target className="h-3 w-3 text-emerald-500" />
                          Acerto
                        </div>
                        <div className="mt-1 text-ui font-bold text-text">{`${roundedAccuracy}%`}</div>
                      </div>
                      <div className="rounded-xl bg-[color:var(--ds-surface-2)] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          <ListChecks className="h-3 w-3 text-cyan-500" />
                          Questões
                        </div>
                        <div className="mt-1 text-ui font-bold text-text">{report.stats.cards.questions_answered}</div>
                      </div>
                      <div className="rounded-xl bg-[color:var(--ds-surface-2)] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          <Flag className="h-3 w-3 text-amber-500" />
                          Simulados
                        </div>
                        <div className="mt-1 text-ui font-bold text-text">{report.stats.cards.simulations_completed}</div>
                      </div>
                      <div className="rounded-xl bg-[color:var(--ds-surface-2)] px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          <Clock3 className="h-3 w-3 text-indigo-500" />
                          Tempo médio
                        </div>
                        <div className="mt-1 text-ui font-bold text-text">{formatDuration(report.stats.cards.avg_time_per_question_sec)}</div>
                      </div>
                    </div>

                    {/* Action */}
                    <div className="border-t border-border px-4 py-3">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => setSelectedReportId(report.id)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Ver relatório
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>

            {/* ── Desktop: Table layout (lg+) ── */}
            <section className="hidden overflow-hidden rounded-2xl border border-border bg-surface shadow-sm lg:block">
              <div className="overflow-x-auto">
                <table className="min-w-max w-full border-collapse">
                  <thead className="bg-[color:var(--ds-surface-2)]">
                    <tr className="border-b border-border">
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Landmark className="h-3.5 w-3.5" />
                          Concurso
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Data geração
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5" />
                          Período
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Target className="h-3.5 w-3.5" />
                          Acerto
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <ListChecks className="h-3.5 w-3.5" />
                          Questões
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Flag className="h-3.5 w-3.5" />
                          Simulados
                        </span>
                      </th>
                      <th className="px-4 py-3 text-left text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 className="h-3.5 w-3.5" />
                          Tempo médio
                        </span>
                      </th>
                      <th className="px-4 py-3 text-right text-micro font-semibold uppercase tracking-wide text-muted">
                        <span className="inline-flex items-center justify-end gap-1.5">
                          <Eye className="h-3.5 w-3.5" />
                          Ação
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGeneratedReports.map((report) => {
                      const contestId = report.report_scope.contest_id
                      const contestName = report.report_scope.contest_name ?? "Relatório geral"
                      const roundedAccuracy = Math.round(report.stats.cards.accuracy_percent)
                      const contestImageUrl = contestId ? contestImageLookup[contestId] ?? null : null

                      return (
                        <tr key={report.id} className="border-b border-border transition-colors hover:bg-[color:var(--ds-surface-2)] last:border-none">
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[color:var(--ds-surface-2)] text-brand-blue">
                                {contestImageUrl ? (
                                  <img
                                    src={contestImageUrl}
                                    alt={contestName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Landmark className="h-4 w-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-ui font-semibold text-text">
                                  {contestName}
                                </p>
                                <p className="text-micro text-muted">
                                  {contestId ? "Com filtro por concurso" : "Sem filtro"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 align-middle text-small text-text">
                            {formatDateTime(report.generated_at)}
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <span className="inline-flex items-center rounded-full border border-border px-2 py-1 text-micro font-semibold text-muted">
                              {`${report.period_days} dias`}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-1 text-micro font-semibold ${getAccuracyPillClassName(roundedAccuracy)}`}
                            >
                              {`${roundedAccuracy}%`}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle text-ui font-semibold text-text">
                            {report.stats.cards.questions_answered}
                          </td>
                          <td className="px-4 py-3 align-middle text-ui font-semibold text-text">
                            {report.stats.cards.simulations_completed}
                          </td>
                          <td className="px-4 py-3 align-middle text-ui font-semibold text-text">
                            {formatDuration(report.stats.cards.avg_time_per_question_sec)}
                          </td>
                          <td className="px-4 py-3 text-right align-middle">
                            <Button variant="outline" size="sm" onClick={() => setSelectedReportId(report.id)}>
                              Ver relatório
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {errorMessage ? (
          <div className="mt-6 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-small text-[rgba(153,27,27,1)]">
            {errorMessage}
          </div>
        ) : null}

        {isGenerateDialogOpen ? (
          <div className="fixed inset-0 z-[1300]">
            <div className="absolute inset-0 bg-[rgba(0,0,0,0.45)]" onClick={closeGenerateDialog} />
            <div className="relative z-[1301] flex h-full items-start justify-center overflow-y-auto px-2 py-2 sm:px-5 sm:py-6">
              <div className="flex w-full max-w-[1100px] max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-2xl border border-border bg-surface-modal shadow-xl sm:max-h-[calc(100dvh-3rem)]">
                <div className="relative border-b border-border px-4 py-4 sm:px-5">
                  <div className="flex min-w-0 items-start gap-3 pr-12">
                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue text-white">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="whitespace-nowrap font-display text-h6 text-text sm:text-h5">Gerar relatório</h3>
                      <p className="mt-1 whitespace-nowrap text-small text-muted">Escolha um concurso.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="absolute right-4 top-4 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-muted cursor-pointer hover:text-text sm:right-5"
                    onClick={closeGenerateDialog}
                    aria-label="Fechar"
                  >
                    <i className="fas fa-times" aria-hidden="true" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
                  <section className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                    <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                      <div className="flex items-center gap-2">
                        <Rocket className="h-4 w-4 text-brand-blue" />
                        <h4 className="text-ui font-semibold text-text">Concursos Sugeridos</h4>
                      </div>
                      <span className="text-[11px] font-medium text-muted">
                        {contestSuggestions.length ? `${contestSuggestions.length} sugestões` : "Sem sugestões ainda"}
                      </span>
                    </div>

                    <div className="mt-3">
                      {contestSuggestionsLoading ? (
                        <div className="flex items-center gap-2 text-small text-muted">
                          <Spinner className="h-3 w-3" />
                          Carregando sugestões...
                        </div>
                      ) : contestSuggestionsError ? (
                        <div className="rounded-xl border border-[rgba(239,68,68,0.25)] bg-[rgba(239,68,68,0.06)] p-3 text-small text-[rgba(153,27,27,1)]">
                          {contestSuggestionsError}
                        </div>
                      ) : highlightedSuggestions.length ? (
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                          {highlightedSuggestions.map((suggestion) => {
                            const year = extractContestYear(suggestion.name, suggestion.examDate)
                            return (
                              <button
                                key={suggestion.id}
                                type="button"
                                className={`w-full min-w-0 rounded-xl border p-3 text-left cursor-pointer transition [&_*]:cursor-inherit ${selectedContestId === suggestion.id
                                    ? "border-brand-blue bg-brand-blue/10"
                                    : "border-border bg-surface hover:border-brand-blue/50"
                                  }`}
                                onClick={() => {
                                  setSelectedContestId(suggestion.id)
                                  setContests((current) => {
                                    if (current.some((contest) => contest.id === suggestion.id)) return current
                                    return [
                                      {
                                        id: suggestion.id,
                                        name: suggestion.name,
                                        imageUrl: suggestion.imageUrl,
                                        careerId: suggestion.careerId,
                                      },
                                      ...current,
                                    ]
                                  })
                                }}
                              >
                                <div className="flex min-w-0 items-start gap-2 sm:gap-3">
                                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[color:var(--ds-surface-2)] sm:h-12 sm:w-12">
                                    {suggestion.imageUrl ? (
                                      <img
                                        src={suggestion.imageUrl}
                                        alt={suggestion.name}
                                        className="h-full w-full object-cover pointer-events-none"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-brand-blue/70">
                                        <i className="fas fa-landmark text-sm" aria-hidden="true" />
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-small font-semibold leading-tight text-text">{suggestion.name}</p>
                                    <p className="mt-0.5 text-micro text-muted">
                                      {[suggestion.careerName ?? "Concurso", year].filter(Boolean).join(" · ")}
                                    </p>
                                    <p className="mt-1 text-micro text-muted">
                                      {suggestion.last_answered_at
                                        ? `Última interação: ${formatDateTime(suggestion.last_answered_at)}`
                                        : `${suggestion.questions_answered} questões respondidas`}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-border p-4 text-small text-muted">
                          Sem sugestões ainda. Responda questões para aparecerem aqui.
                        </div>
                      )}
                    </div>
                  </section>

                  <div className="min-w-0">
                    <section className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className="fas fa-landmark text-brand-blue" aria-hidden="true" />
                          <h4 className="text-ui font-semibold text-text">Concursos</h4>
                        </div>
                        <span className="text-[11px] font-medium text-muted">{filteredContests.length} disponíveis</span>
                      </div>
                      <label className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2">
                        <Search className="h-4 w-4 text-muted" />
                        <input
                          value={contestSearch}
                          onChange={(event) => setContestSearch(event.target.value)}
                          placeholder="Busque um concurso..."
                          className="w-full bg-transparent text-small text-text outline-none"
                        />
                      </label>
                      <div className="max-h-[28vh] space-y-2 overflow-y-auto overflow-x-hidden pr-1 md:max-h-[320px]" onScroll={handleContestListScroll}>
                        {contestsLoading ? (
                          <div className="flex items-center gap-2 text-small text-muted">
                            <Spinner className="h-3 w-3" />
                            Carregando concursos...
                          </div>
                        ) : contestsError ? (
                          <div className="rounded-xl border border-[rgba(239,68,68,0.25)] bg-[rgba(239,68,68,0.06)] p-3 text-small text-[rgba(153,27,27,1)]">
                            {contestsError}
                          </div>
                        ) : filteredContests.length ? (
                          <>
                            {filteredContests.map((contest) => {
                              const year = extractContestYear(contest.name)
                              const isSelected = selectedContestId === contest.id
                              return (
                                <button
                                  key={contest.id}
                                  type="button"
                                  className={`w-full min-w-0 overflow-hidden rounded-xl border p-3 text-left cursor-pointer transition [&_*]:cursor-inherit ${isSelected
                                      ? "border-brand-blue bg-brand-blue/10 text-text"
                                      : "border-border bg-surface text-text hover:border-brand-blue/50"
                                    }`}
                                  onClick={() => setSelectedContestId(contest.id)}
                                >
                                  <div className="flex min-w-0 items-start gap-2 sm:gap-3">
                                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[color:var(--ds-surface-2)] sm:h-12 sm:w-12">
                                      {contest.imageUrl ? (
                                        <img
                                          src={contest.imageUrl}
                                          alt={contest.name}
                                          className="h-full w-full object-cover pointer-events-none"
                                        />
                                      ) : (
                                        <div className="flex h-full w-full items-center justify-center text-brand-blue/70">
                                          <i className="fas fa-file-alt text-sm" aria-hidden="true" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-small font-semibold leading-tight text-text">{contest.name}</p>
                                      <p className="text-micro text-muted">
                                        {[selectedCareerName ?? "Concurso", year].filter(Boolean).join(" · ")}
                                      </p>
                                    </div>
                                    {isSelected ? (
                                      <div className="inline-flex h-7 w-7 shrink-0 self-start items-center justify-center rounded-full bg-brand-blue text-white sm:self-center">
                                        <i className="fas fa-check text-[11px]" aria-hidden="true" />
                                      </div>
                                    ) : null}
                                  </div>
                                </button>
                              )
                            })}

                            {contestsLoadingMore ? (
                              <div className="flex items-center justify-center gap-2 py-2 text-small text-muted">
                                <Spinner className="h-3 w-3" />
                                Carregando mais concursos...
                              </div>
                            ) : null}

                            {contestsHasMore && !contestsLoadingMore ? (
                              <div className="py-2 text-center text-small text-muted">Role para carregar mais</div>
                            ) : null}
                          </>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border p-4 text-small text-muted">
                            {contestSearch.trim().length > 0
                              ? "Nenhum concurso encontrado para essa busca."
                              : "Nenhum concurso disponível no momento."}
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-3 border-t border-border px-4 py-4 sm:px-5">
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
                    {selectedContestId && quotaContestId === selectedContestId ? (
                      isSelectedContestQuotaLoading ? (
                        <div className="flex w-full justify-center sm:justify-end">
                          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-micro text-muted">
                            <Spinner className="h-3 w-3" />
                            Carregando saldo...
                          </span>
                        </div>
                      ) : quotaRemainingBadgeCount !== null || additionalReportsBadgeCount !== null ? (
                        <div className="flex w-full flex-wrap justify-center gap-2 sm:justify-end">
                          {quotaRemainingBadgeCount !== null ? (
                            <RemainingReportsBadge remaining={quotaRemainingBadgeCount} />
                          ) : null}
                          {additionalReportsBadgeCount !== null ? (
                            <AdditionalReportsBadge remaining={additionalReportsBadgeCount} />
                          ) : null}
                        </div>
                      ) : (
                        <div className="w-full text-center text-micro text-muted sm:text-right">Saldo indisponível no momento.</div>
                      )
                    ) : null}
                    <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={closeGenerateDialog} disabled={isGeneratingStats}>
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        className={`w-full sm:w-auto ${isSelectedContestQuotaLoading
                          ? "bg-none bg-[color:var(--ds-surface-2)] text-muted shadow-none hover:brightness-100 active:brightness-100 disabled:opacity-100"
                          : ""
                          }`}
                        onClick={() =>
                          void handleGenerateStats({
                            contestId: selectedContestId,
                            contestName: selectedContestName,
                          })
                        }
                        disabled={isGenerateActionDisabled}
                      >
                        {isGeneratingStats ? (
                          <>
                            <Spinner />
                            Gerando...
                          </>
                        ) : isSelectedContestQuotaLoading ? (
                          <>
                            <Spinner />
                            Carregando saldo...
                          </>
                        ) : (
                          "Gerar relatório"
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {isInsufficientDataDialogOpen ? (
          <div className="fixed inset-0 z-[1310]">
            <div className="absolute inset-0 bg-[rgba(0,0,0,0.45)]" onClick={closeInsufficientDataDialog} />
            <div className="relative mx-auto mt-[20vh] w-[min(560px,95vw)] rounded-2xl border border-border bg-surface-modal shadow-xl">
              <div className="border-b border-border px-5 py-4">
                <h3 className="font-display text-h5 text-text">Ainda não dá para gerar este relatório</h3>
                <p className="mt-1 text-small text-muted">
                  {insufficientDataContestName
                    ? `Você ainda não tem respostas suficientes em ${insufficientDataContestName}.`
                    : "Você ainda não tem respostas suficientes para este concurso."}
                </p>
              </div>
              <div className="space-y-2 px-5 py-4 text-small text-muted">
                <p>Responda pelo menos 1 questão deste concurso para habilitar a geração de relatório.</p>
                <p>Depois volte aqui e gere novamente.</p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    closeInsufficientDataDialog()
                    openGenerateDialog()
                  }}
                >
                  Escolher outro concurso
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    closeInsufficientDataDialog()
                    window.location.assign("/questoes")
                  }}
                >
                  Responder questões
                </Button>
              </div>
            </div>
          </div>
        ) : null}
        <TrialAdsSlot page="progresso" mode="engagement" className="mt-6" />
      </main>
    )
  }

  return (
    <main className="w-full px-6 py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            className="mb-3 inline-flex items-center gap-2 text-small font-semibold text-brand-blue hover:opacity-85"
            onClick={() => setSelectedReportId(null)}
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para relatórios
          </button>
          <p className="text-small text-muted">{lastUpdatedLabel}</p>
        </div>
      </div>
      <TrialAdsSlot page="progresso" mode="immediate" className="mb-6" />


      <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <div className="p-6">
            <div className="flex items-start gap-3">
              <h2 className="font-display text-h5 text-text flex items-center gap-2">
                <i className="fas fa-bolt text-brand-blue" aria-hidden="true" /> Panorama
              </h2>
            </div>



            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Kpi
                icon="fa-star"
                label="Pontos"
                valueId="kpiPoints"
                value={stats?.cards.points ?? 0}
                isLoading={statsLoading}
              />
              <Kpi
                icon="fa-check-circle"
                label="Questões respondidas"
                valueId="kpiAnswered"
                value={stats?.cards.questions_answered ?? 0}
                isLoading={statsLoading}
              />
              <Kpi
                icon="fa-bullseye"
                label="Taxa de acerto"
                valueId="kpiAccuracy"
                value={`${Math.round(stats?.cards.accuracy_percent ?? 0)}%`}
                isLoading={statsLoading}
              />
              <Kpi
                icon="fa-fire"
                label="Sequência (dias)"
                valueId="kpiStreak"
                value={stats?.cards.streak_days ?? 0}
                isLoading={statsLoading}
              />
            </div>

            <div className="mt-6 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <strong className="block text-text">Meta do dia</strong>
                  <div className="text-small text-muted" id="dailyGoalLabel">
                    {goalsLoading ? <Skeleton className="h-4 w-64" /> : dailyGoalLabel}
                  </div>
                </div>
                <div
                  className="inline-flex items-center rounded-full border border-border bg-surface px-3 py-1 text-ui font-semibold text-text"
                  id="dailyGoalPill"
                >
                  {goalsLoading ? <Skeleton className="h-4 w-14 rounded-full" /> : dailyGoalPill}
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-border">
                {goalsLoading ? (
                  <div className="h-full w-[40%] animate-pulse bg-[rgba(30,42,79,0.10)]" />
                ) : (
                  <div
                    className="h-full bg-brand-gradient"
                    id="dailyGoalFill"
                    style={{ width: `${dailyGoalFill}%` }}
                  />
                )}
              </div>
            </div>

            <SubjectPieChart
              subjects={stats?.datasets.by_subject ?? []}
              overallAccuracy={stats?.cards.accuracy_percent ?? 0}
              isLoading={statsLoading}
            />
          </div>
        </section>

        <aside className="h-full">
          <section className="h-full rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
            <div className="h-1 bg-brand-gradient" />
            <div className="flex h-full flex-col p-6">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-h5 text-text flex items-center gap-2">
                  <i className="fas fa-medal text-brand-blue" aria-hidden="true" /> Resumo rápido
                </h2>
              </div>

              <div className="mt-5 flex-1">
                {statsLoading ? (
                  <Skeleton className="h-[260px] w-full rounded-xl" />
                ) : !quickSummaryHasData ? (
                  <EmptyState
                    title={hasGeneratedStats ? "Sem dados ainda" : "Estatísticas ainda não geradas"}
                    description={
                      hasGeneratedStats
                        ? "Você ainda não possui dados suficientes para exibir o resumo rápido. Responda algumas questões e volte aqui."
                        : "Clique em \"Gerar estatísticas\" para atualizar seu resumo de desempenho."
                    }
                    actionHref={hasGeneratedStats ? "/questoes" : undefined}
                    actionLabel={hasGeneratedStats ? "Ir para questões" : undefined}
                  />
                ) : (
                  <div className="grid gap-3">
                    <MiniKpi
                      icon="fa-redo"
                      label="Para revisar"
                      valueId="kpiReview"
                      value={stats?.cards.review_pending ?? 0}
                      iconBg={false}
                      helper={
                        <div className="mt-1 space-y-2">
                          <div className="text-[11px] leading-tight text-muted">
                            Esse é o quantitativo de questões erradas, as quais necessitam de sua atenção.
                          </div>
                          {!statsLoading && reviewPending > 0 ? (
                            <Button
                              asChild
                              size="sm"
                              className="h-8 w-full rounded-full bg-brand-gradient px-3"
                            >
                              <Link href="/revisao?origin=progresso" prefetch={false}>
                                Revisar
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      }
                      isLoading={statsLoading}
                    />
                    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl text-indigo-600 flex items-center justify-center">
                          <Rocket className="h-6 w-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-ui font-semibold text-text">Tempo Por Questão</div>
                            <div className="text-lg font-bold text-text shrink-0" id="kpiTime">
                              {statsLoading ? <Skeleton className="h-6 w-20" /> : reviewTimeLabel}
                            </div>
                          </div>

                          {!statsLoading ? paceThermometer : null}
                        </div>
                      </div>
                    </div>
                    <MiniKpi
                      icon="fa-flag-checkered"
                      label="Simulados"
                      iconBg={false}
                      valueId="kpiSims"
                      value={stats?.cards.simulations_completed ?? 0}
                      isLoading={statsLoading}
                    />
                  </div>
                )}
              </div>

      
            </div>
          </section>

        </aside>
      </section>

      <section className="mt-6 rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
        <div className="h-1 bg-brand-gradient" />
        <div className="p-6">
          <h2 className="font-display text-h5 text-text flex items-center gap-2">
            <i className="fas fa-chart-bar text-brand-blue" aria-hidden="true" /> Onde você está
            mais forte
          </h2>

          <div className="mt-5 grid gap-6 lg:grid-cols-2">


            <ChartCard
              title="Desempenho por materia"
              hintId="subjectsHint"
              hintText=""
              chartId="subjectChart"
              emptyId="subjectEmpty"
              content={
                <ScrollableBarList
                  rows={stats?.datasets.by_subject ?? []}
                  isLoading={statsLoading}
                />
              }
            />

            <ChartCard
              title="Desempenho por banca"
              hintId="boardsHint"
              hintText=""
              chartId="boardChart"
              emptyId="bpEmpty"
              content={
                statsLoading ? (
                  <ScrollableBarList rows={[]} isLoading />
                ) : (stats?.datasets.by_board ?? []).length ? (
                  <ScrollableBarList rows={stats?.datasets.by_board ?? []} />
                ) : (
                  <EmptyState
                    title="Sem dados por banca"
                    description="Responda questoes de algumas bancas para ver o ranking aqui."
                    actionHref="/questoes"
                    actionLabel="Ir para questoes"
                  />
                )
              }
            />

            <div className="lg:col-span-2">
              <ChartCard
                title="Taxa de acerto"
                hintId="accuracyHint"
                hintText="Geral e por bloco"
                chartId="accuracyChart"
                emptyId="trendEmpty"
                content={
                  statsLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-28" />
                      <div className="space-y-2">
                        {[0, 1, 2].map((idx) => (
                          <div key={idx} className="flex items-center justify-between gap-3">
                            <Skeleton className="h-4 w-20" />
                            <Skeleton className="h-4 w-10" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <AccuracyTrendLineChart rows={stats?.datasets.accuracy_trend ?? []} />
                      <div className="text-small text-muted">{`Geral: ${Math.round(stats?.cards.accuracy_percent ?? 0)}%`}</div>
                      <AccuracyByBlockChart rows={stats?.datasets.accuracy_by_block ?? []} />
                    </div>
                  )
                }
                extra={
                  statsLoading ? (
                    <div id="accuracyLegend" className="mt-3 space-y-2">
                      {[0, 1, 2].map((idx) => (
                        <Skeleton key={idx} className="h-4 w-44" />
                      ))}
                    </div>
                  ) : (
                    <div id="accuracyLegend" className="mt-3 text-small text-muted">
                      {(stats?.datasets.accuracy_by_time_bucket ?? []).length ? (
                        <AccuracyByTimeBucketChart
                          rows={stats?.datasets.accuracy_by_time_bucket ?? []}
                        />
                      ) : (
                        <EmptyState
                          title="Sem dados de acerto"
                          description="Complete alguns blocos para aparecer a distribuição por tempo aqui."
                        />
                      )}
                    </div>
                  )
                }
              />
            </div>

            <div className="hidden" id="boardsPie" />
          </div>
        </div>
      </section>

      <section className="mt-6">
        <details
          className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden"
          id="historyDropdown"
        >
          <summary className="cursor-pointer select-none px-6 py-5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-h5 text-text flex items-center gap-2">
                <i className="fas fa-stream text-brand-blue" aria-hidden="true" /> Histórico
              </h2>
              <p className="text-small text-muted mt-1">
                Um registro simples do que você fez (questões e simulados).
              </p>
            </div>
            <i className="fas fa-chevron-down text-muted" aria-hidden="true" />
          </summary>

          <div className="px-6 pb-6">
            <div className="grid gap-3 md:grid-cols-3">
              <label className="space-y-2">
                <span className="text-label font-semibold text-muted uppercase tracking-wide">
                  Tipo
                </span>
                <select
                  id="activityType"
                  className="w-full h-11 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text"
                  value={activityType}
                  onChange={(event) => setActivityType(event.target.value as typeof activityType)}
                >
                  <option value="all">Tudo</option>
                  <option value="questoes">Questões</option>
                  <option value="simulado">Simulado</option>
                </select>
              </label>

              <label className="space-y-2">
                <span className="text-label font-semibold text-muted uppercase tracking-wide">
                  Período
                </span>
                <select
                  id="activityRange"
                  className="w-full h-11 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text"
                  value={activityRange}
                  onChange={(event) => setActivityRange(event.target.value as typeof activityRange)}
                >
                  <option value="7">7 dias</option>
                  <option value="30">30 dias</option>
                  <option value="all">Tudo</option>
                </select>
              </label>

              <label className="space-y-2 md:col-span-1">
                <span className="text-label font-semibold text-muted uppercase tracking-wide">
                  Buscar
                </span>
                <input
                  id="activitySearch"
                  type="text"
                  placeholder="Ex.: Enfermagem, SUS, banca..."
                  className="w-full h-11 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text"
                  value={activitySearch}
                  onChange={(event) => setActivitySearch(event.target.value)}
                />
              </label>
            </div>

            <div className="mt-5 space-y-2" id="activityList">
              {activityBusy ? (
                <div className="flex items-center gap-2 text-small text-muted">
                  <Spinner className="h-3 w-3" />
                  Carregando...
                </div>
              ) : activity?.data?.length ? (
                activity.data.map((item) => (
                  <div
                    key={`${item.type}-${item.id}`}
                    className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-ui font-semibold text-text">
                          {item.type === "questoes" ? "Questões" : "Simulado"}
                        </div>
                        <div className="mt-1 text-small text-muted">{formatDateTime(item.finished_at)}</div>
                        {item.type === "simulado" ? (
                          <div className="mt-1 text-small text-muted">
                            {`Carreira: ${item.career ?? "—"} • Banca: ${item.board ?? "—"}`}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border border-border bg-surface p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Acertos
                        </div>
                        <div className="mt-1 text-ui font-semibold text-text">{`${item.total_correct}/${item.total_questions}`}</div>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Taxa de Acerto
                        </div>
                        <div className="mt-1 text-ui font-semibold text-text">{`${Math.round(item.accuracy_percent)}%`}</div>
                      </div>

                      <div className="rounded-lg border border-border bg-surface p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          {item.type === "questoes" ? "Tempo total" : "Tempo médio"}
                        </div>
                        <div className="mt-1 text-ui font-semibold text-text">
                          {item.type === "questoes"
                            ? formatDuration(item.total_time_sec)
                            : `${formatDuration(item.avg_time_sec)} / questão`}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-small text-muted" id="activityEmpty">
                  Sem histórico ainda. Faça algumas questões ou simulados e volte aqui.
                </div>
              )}
            </div>

            {activity?.pagination?.total_pages && activity.pagination.total_pages > 1 ? (
              <div className="mt-4 flex items-center justify-between gap-3">
                <button
                  className="btn btn-secondary"
                  type="button"
                  disabled={activityPage <= 1}
                  onClick={() => setActivityPage((v) => Math.max(1, v - 1))}
                >
                  Anterior
                </button>
                <div className="text-small text-muted">{`Página ${activity.pagination.page} de ${activity.pagination.total_pages}`}</div>
                <button
                  className="btn btn-secondary"
                  type="button"
                  disabled={activityPage >= activity.pagination.total_pages}
                  onClick={() => setActivityPage((v) => v + 1)}
                >
                  Próxima
                </button>
              </div>
            ) : null}
          </div>
        </details>

      </section>

      <div
        className="fixed inset-0 z-[1300]"
        id="goalsModal"
        style={{ display: isGoalsModalOpen ? "block" : "none" }}
      >
        <div
          className="absolute inset-0 bg-[rgba(0,0,0,0.35)]"
          id="goalsBackdrop"
          onClick={() => setIsGoalsModalOpen(false)}
        />
        <div className="relative mx-auto mt-24 w-[min(520px,92vw)] rounded-lg border border-border bg-surface shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <h3 className="font-display text-h5 text-text flex items-center gap-2">
              <i className="fas fa-sliders-h text-brand-blue" aria-hidden="true" /> Metas
            </h3>
            <button
              className="btn btn-secondary"
              id="closeGoalsBtn"
              type="button"
              aria-label="Fechar"
              onClick={() => setIsGoalsModalOpen(false)}
            >
              <i className="fas fa-times" aria-hidden="true" />
            </button>
          </div>

          <div className="px-6 py-5">
            <p className="text-small text-muted">
              Defina metas realistas. Consistência vale mais do que exagero.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-2">
                <span className="text-label font-semibold text-muted uppercase tracking-wide">
                  Meta diária (questões)
                </span>
                <input
                  id="goalDaily"
                  type="number"
                  min={1}
                  max={500}
                  value={goalDaily}
                  onChange={(event) => setGoalDaily(event.target.value)}
                  className="w-full h-11 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text"
                />
              </label>

              <label className="space-y-2">
                <span className="text-label font-semibold text-muted uppercase tracking-wide">
                  Meta semanal (questões)
                </span>
                <input
                  id="goalWeekly"
                  type="number"
                  min={1}
                  max={2000}
                  value={goalWeekly}
                  onChange={(event) => setGoalWeekly(event.target.value)}
                  className="w-full h-11 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text"
                />
              </label>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                className="btn btn-secondary"
                id="goalsCancel"
                type="button"
                onClick={() => setIsGoalsModalOpen(false)}
                disabled={savingGoals}
              >
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                id="goalsSave"
                type="button"
                onClick={saveGoals}
                disabled={savingGoals}
              >
                <i className="fas fa-check" aria-hidden="true" /> Salvar
              </button>
            </div>

            <div className="mt-3 text-small text-muted">Seu progresso fica salvo na sua conta.</div>
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div className="mt-6 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-small text-[rgba(153,27,27,1)]">
          {errorMessage}
        </div>
      ) : null}
      <TrialAdsSlot page="progresso" mode="engagement" className="mt-6" />
    </main>
  )
}

function Kpi({
  icon,
  label,
  valueId,
  value,
  isLoading,
}: {
  icon: string
  label: string
  valueId: string
  value: string | number
  isLoading?: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
        <i className={`fas ${icon}`} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="text-label font-semibold text-muted uppercase tracking-wide">{label}</div>
        <div className="text-xl font-bold text-text" id={valueId}>
          {isLoading ? <Skeleton className="h-7 w-16" /> : value}
        </div>
      </div>
    </div>
  )
}

function MiniKpi({
  icon,
  label,
  valueId,
  value,
  helper,
  iconBg = true,
  isLoading,
}: {
  icon: string
  label: string
  valueId: string
  value: string | number
  helper?: React.ReactNode
  iconBg?: boolean
  isLoading?: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center justify-between gap-3">
      <div className="flex flex-1 items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl text-brand-blue flex items-center justify-center ${iconBg ? "bg-[rgba(79,107,255,0.12)]" : "bg-transparent"}`}
        >
          <i className={`fas ${icon}`} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-ui font-semibold text-text">{label}</div>
          {helper ? helper : <></>}
        </div>
      </div>
      <div className="text-lg font-bold text-text" id={valueId}>
        {isLoading ? <Skeleton className="h-6 w-12" /> : value}
      </div>
    </div>
  )
}

function ChartCard({
  title,
  hintId,
  hintText,
  chartId,
  emptyId,
  extra,
  content,
}: {
  title: string
  hintId: string
  hintText: string
  chartId: string
  emptyId: string
  extra?: React.ReactNode
  content?: React.ReactNode
}) {
  return (
    <div className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-h6 text-text flex items-center gap-2">
            <i className="fas fa-book text-brand-blue" aria-hidden="true" /> {title}
          </h3>
          <span className="text-small text-muted" id={hintId}>
            {hintText}
          </span>
        </div>
        <div className="mt-4" id={chartId}>
          {content}
        </div>
        {!content ? (
          <div className="mt-3" id={emptyId}>
            <EmptyState
              title="Sem dados por aqui ainda"
              description="Responda algumas questões para começar a ver seus gráficos."
            />
          </div>
        ) : null}
        {extra}
      </div>
    </div>
  )
}

function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string
  description: string
  actionHref?: string
  actionLabel?: string
}) {
  return (
    <Card className="border-dashed bg-[color:var(--ds-surface-2)]">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-md bg-[rgba(79,107,255,0.12)] text-brand-blue">
            <i className="fas fa-circle-info" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-ui font-semibold text-text">{title}</div>
            <div className="mt-1 text-small text-muted">{description}</div>
            {actionHref && actionLabel ? (
              <div className="mt-3">
                <Button variant="outline" size="sm" asChild>
                  <a href={actionHref}>{actionLabel}</a>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function BarList({
  rows,
  isLoading,
}: {
  rows: Array<{
    name: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
  }>
  isLoading?: boolean
}) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    )
  }

  if (!rows.length) {
    return (
      <EmptyState
        title="Sem dados ainda"
        description="Quando você responder questões, o desempenho vai aparecer aqui automaticamente."
        actionHref="/questoes"
        actionLabel="Ir para questões"
      />
    )
  }

  return (
    <div className="space-y-2">
      {rows.map((row, idx) => (
        <div key={`${row.name}-${idx}`} className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <div className="text-small text-text truncate">{row.name}</div>
            <div className="text-small text-muted">{`${Math.round(row.accuracy_percent)}% (${row.total_questions})`}</div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-border">
            <div
              className="h-full bg-brand-gradient"
              style={{ width: `${Math.max(0, Math.min(100, row.accuracy_percent))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function ScrollableBarList({
  rows,
  isLoading,
}: {
  rows: Array<{
    name: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
  }>
  isLoading?: boolean
}) {
  const pageSize = 6
  const [page, setPage] = useState(1)
  const sortedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        if (b.accuracy_percent !== a.accuracy_percent) {
          return b.accuracy_percent - a.accuracy_percent
        }
        return b.total_questions - a.total_questions
      }),
    [rows],
  )
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const visibleRows = sortedRows.slice(0, page * pageSize)

  useEffect(() => {
    setPage(1)
  }, [rows.length])

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (isLoading) return
    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining > 24) return
    setPage((current) => (current >= totalPages ? current : current + 1))
  }

  return (
    <div className="stats-scroll max-h-[260px] overflow-y-auto pr-2" onScroll={handleScroll}>
      <BarList rows={visibleRows} isLoading={isLoading} />
      {!isLoading && visibleRows.length < rows.length ? (
        <div className="py-2 text-center text-small text-muted">Role para ver mais</div>
      ) : null}
    </div>
  )
}

function AccuracyByBlockChart({
  rows,
}: {
  rows: Array<{
    date: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
  }>
}) {
  if (!rows.length) {
    return <div className="text-small text-muted">Sem blocos concluídos no período.</div>
  }

  const latest = rows.slice(-6)

  return (
    <div className="space-y-2">
      {latest.map((row, idx) => (
        <div key={`${row.date}-${idx}`} className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <div className="text-small text-muted">{row.date}</div>
            <div className="text-small text-muted">{`${row.total_correct}/${row.total_questions} • ${Math.round(row.accuracy_percent)}%`}</div>
          </div>
          <Progress value={row.accuracy_percent} />
        </div>
      ))}
    </div>
  )
}

function AccuracyByTimeBucketChart({
  rows,
}: {
  rows: Array<{
    bucket: string
    total_questions: number
    total_correct: number
    accuracy_percent: number
  }>
}) {
  return (
    <div className="space-y-2">
      {rows.map((row, idx) => (
        <div key={`${row.bucket}-${idx}`} className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <div className="text-small text-muted">{row.bucket}</div>
            <div className="text-small text-muted">{`${row.total_correct}/${row.total_questions} • ${Math.round(row.accuracy_percent)}%`}</div>
          </div>
          <Progress value={row.accuracy_percent} />
        </div>
      ))}
    </div>
  )
}

function AccuracyTrendLineChart({
  rows,
}: {
  rows: Array<{ date: string; total_questions: number; accuracy_percent: number }>
}) {
  if (!rows.length) return null

  const width = 320
  const height = 90
  const paddingX = 10
  const paddingY = 10
  const max = 100
  const min = 0

  const points = rows.map((row, index) => {
    const x =
      rows.length === 1
        ? width / 2
        : paddingX + (index / (rows.length - 1)) * (width - paddingX * 2)
    const clamped = Math.max(min, Math.min(max, row.accuracy_percent))
    const y = height - paddingY - (clamped / 100) * (height - paddingY * 2)
    return { x, y, value: clamped, date: row.date }
  })

  const pathD = points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ")
  const areaD = `${pathD} L ${width - paddingX} ${height - paddingY} L ${paddingX} ${height - paddingY
    } Z`
  const lastPoint = points[points.length - 1]

  return (
    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3">
      <div className="flex items-center justify-between text-[11px] text-muted mb-2">
        <span>Evolucao</span>
        <span>{rows.length ? rows[rows.length - 1].date : ""}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[90px]"
        role="img"
        aria-label="Gráfico de linha da taxa de acerto"
      >
        <defs>
          <linearGradient id="accuracyLine" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(79,107,255,0.45)" />
            <stop offset="100%" stopColor="rgba(79,107,255,0)" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#accuracyLine)" />
        <path d={pathD} fill="none" stroke="rgba(79,107,255,1)" strokeWidth="2.4" />
        <circle cx={lastPoint.x} cy={lastPoint.y} r="3.5" fill="white" stroke="rgba(79,107,255,1)" />
      </svg>
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
        <span>{points[0]?.date ?? ""}</span>
        <span className="text-text font-semibold">{`${Math.round(lastPoint.value)}%`}</span>
      </div>
    </div>
  )
}


