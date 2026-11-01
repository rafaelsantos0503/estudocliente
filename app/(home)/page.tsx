"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { toast } from "sonner"
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Ellipsis,
  Flame,
  FileText,
  Settings,
  Target,
  Timer,
} from "lucide-react"
import { apiFetch, ApiError } from "@/lib/http"
import { resolveImageUrl } from "@/lib/images"
import { fetchHomeStudyPlans } from "@/lib/study-plans"
import { getCurrentPathWithSearch, logoutToLogin } from "@/lib/session"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { TrialAdsSlot } from "@/components/ads/TrialAdsSlot"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const weekdayShort = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"] as const
const HOME_DASHBOARD_REFRESH_EVENT = "qs-home-dashboard-refresh"
const HOME_ACTIVE_CONTEST_EVENT = "qs-home-active-contest-change"
const HOME_ACTIVE_CONTEST_STORAGE_KEY = "qs-home-active-contest-id"
const HOME_AGENDA_DATA_EVENT = "qs-home-agenda-data"
const SESSION_SYNC_PENDING_STORAGE_KEY = "presenq_session_sync_pending"
const SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY = "presenq_session_finalization_nav_toast_pending"
const SESSION_FINALIZATION_PENDING_ID_KEY = "presenq_session_finalization_pending_id"
const SESSION_FINALIZATION_PENDING_USER_ID_KEY = "presenq_session_finalization_pending_user_id"
const SESSION_FINALIZATION_REFRESH_EVENT = "session:finalization:refresh"
const SESSION_SYNC_PENDING_FALLBACK_MS = 30_000
const ENABLE_ROLLING_NUMBER_ANIMATION = true
const ROLLING_DIGIT_STEP_EM = 1

// Use a <span> so it can be safely nested inside <p> without breaking HTML/hydration.
const Skeleton = ({ className }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={`block animate-pulse rounded-md bg-[color:var(--ds-border)] ${className ?? ""}`}
  />
)

const RollingDigit = ({ digit }: { digit: number }) => {
  const safeDigit = Number.isFinite(digit) ? Math.max(0, Math.min(9, Math.floor(digit))) : 0
  return (
    <span
      className="relative inline-block select-none overflow-hidden align-baseline"
      style={{ width: "1.02ch", height: `${ROLLING_DIGIT_STEP_EM}em`, lineHeight: `${ROLLING_DIGIT_STEP_EM}em` }}
    >
      <span
        className="pointer-events-none absolute inset-x-0 top-0 transition-transform duration-700 ease-out"
        style={{ transform: `translateY(-${safeDigit * ROLLING_DIGIT_STEP_EM}em)` }}
      >
        {Array.from({ length: 10 }).map((_, index) => (
          <span
            key={index}
            className="flex w-full items-center justify-center text-center"
            style={{ height: `${ROLLING_DIGIT_STEP_EM}em`, lineHeight: `${ROLLING_DIGIT_STEP_EM}em` }}
          >
            {index}
          </span>
        ))}
      </span>
    </span>
  )
}

const RollingNumber = ({
  value,
  loading,
  className,
  suffix,
}: {
  value: number
  loading?: boolean
  className?: string
  suffix?: string
}) => {
  if (loading) {
    return <span className={className}>--</span>
  }
  const normalizedValue = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
  const formatted = new Intl.NumberFormat("pt-BR").format(normalizedValue)
  const plainText = `${formatted}${suffix ?? ""}`

  if (!ENABLE_ROLLING_NUMBER_ANIMATION) {
    return <span className={`font-numeric ${className ?? ""}`}>{plainText}</span>
  }

  return (
    <span className={`font-numeric relative inline-flex items-end ${className ?? ""}`} aria-live="polite" aria-atomic="true">
      <span className="select-text opacity-0">{plainText}</span>
      <span className="pointer-events-none absolute inset-0 inline-flex select-none items-end" aria-hidden="true">
        {formatted.split("").map((char, index) =>
          /\d/.test(char) ? (
            <RollingDigit key={`digit-${index}`} digit={Number(char)} />
          ) : (
            <span
              key={`sep-${index}`}
              className="inline-flex items-center leading-none"
              style={{ height: `${ROLLING_DIGIT_STEP_EM}em`, lineHeight: `${ROLLING_DIGIT_STEP_EM}em` }}
            >
              {char}
            </span>
          ),
        )}
        {suffix ? (
          <span className="ml-0.5 inline-flex items-center leading-none" style={{ lineHeight: `${ROLLING_DIGIT_STEP_EM}em` }}>
            {suffix}
          </span>
        ) : null}
      </span>
    </span>
  )
}

const periodLabels = {
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
} as const

const periodWindowDays = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
} as const

type CronogramaPlan = {
  id: string
  name: string
  timezone: string
  weekly_goal_minutes: number
  cycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  cycle_days: number[]
  career_id?: string | null
  contest_id?: string | null
}

type CronogramaItem = {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  label: string
  type: string
  subject?: string | null
  target_questions?: number | null
  contest_id?: string | null
}

type CronogramaSummary = {
  weekly_goal_minutes: number
  planned_week_minutes: number
  planned_today_minutes: number
  planned_today_items: number
  days: Array<{ day_of_week: number; total_minutes: number; total_items: number }>
}

type CronogramaResponse = {
  plan: CronogramaPlan | null
  items: CronogramaItem[]
  summary: CronogramaSummary
}

type CronogramaRecord = {
  id: string
  title: string
  type: string
  subject?: string | null
  started_at: string
  ended_at: string
  duration_minutes: number
  questions_count?: number | null
  notes?: string | null
  completion_key?: string | null
}

type CronogramaRecordsResponse = {
  data: CronogramaRecord[]
}

type CronogramaPlansResponse = {
  plans: Array<{
    id: string
    contest_id?: string | null
    is_active?: boolean
  }>
}

type RankingRow = {
  user_id: string
  name: string
  total_minutes: number
  total_questions: number
  position: number
}

type RankingResponse = {
  me: RankingRow | null
  global: {
    me: RankingRow | null
  }
}

type StudyPlanGoal = {
  id: string
  type: "questoes" | "provas" | "revisoes" | "horarios" | "estudo"
  target: string
  start_time: string
  end_time: string
  cycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  cycle_days: number[]
  limit_to_exam_date: boolean
}

type StudyPlanSubject = {
  id: string
  name: string
  color: string
  goals: StudyPlanGoal[]
}

type StudyPlanSession = {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  order: number
  subject_id?: string
  subject_name?: string
  questions_target?: number
}

type StudyPlan = {
  id: string
  name: string
  updated_at: string
  subjects: StudyPlanSubject[]
  sessions?: StudyPlanSession[]
  career_id: string | null
  contest_id: string | null
}

type StudyPlanListResponse = {
  data: StudyPlan[]
}

type ContestSummary = {
  id: string
  nome?: string | null
  title?: string | null
  exam_date?: string | null
  examDate?: string | null
  edital_url?: string | null
  editalUrl?: string | null
  image_url?: string | null
  imageUrl?: string | null
}

type ContestListResponse = {
  data?: ContestSummary[]
}

type HomeDashboardRefreshDetail = {
  phase?: "start" | "done"
  shouldRefresh?: boolean
  planId?: string | null
  contestId?: string | null
  record?: CronogramaRecord
  source?: "goal-completion" | "session-sync"
}

type TodayMetaStatus = "completed" | "in-progress" | "pending"

const startOfDay = (date: Date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

const parseDateOnly = (value?: string | null) => {
  if (!value) return null
  const datePart = value.includes("T") ? value.split("T")[0] : value
  const [yearStr, monthStr, dayStr] = datePart.split("-")
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
  const parsed = new Date(year, month - 1, day)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const parseTimeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(":").map((part) => Number(part))
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return Math.max(0, hours * 60 + minutes)
}

const formatMinutes = (minutes: number) => {
  if (!Number.isFinite(minutes)) return "0m"
  const safeMinutes = Math.max(0, Math.round(minutes))
  const hours = Math.floor(safeMinutes / 60)
  const rest = safeMinutes % 60
  if (hours > 0 && rest > 0) return `${hours}h ${rest}m`
  if (hours > 0) return `${hours}h`
  return `${rest}m`
}

const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()

const isQuestionType = (value?: string | null) => normalizeText(value ?? "").includes("quest")

const mapPlannedTypeToRecordType = (value?: string | null) => {
  const normalized = normalizeText(value ?? "")
  if (normalized.includes("quest")) return "questoes"
  if (normalized.includes("prova") || normalized.includes("simulado")) return "simulado"
  if (normalized.includes("revisa")) return "revisao"
  return "teoria"
}

const isQuestionPlannedItem = (item: Pick<CronogramaItem, "type" | "target_questions">) => {
  if (isQuestionType(item.type)) return true
  const targetQuestions = Number(item.target_questions ?? 0)
  return Number.isFinite(targetQuestions) && targetQuestions > 0
}

const getPlannedStudyDurationMinutes = (item: CronogramaItem) => {
  if (isQuestionPlannedItem(item)) return 0
  return Math.max(0, parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time))
}

const getQuestionsCount = (value: unknown) => {
  const parsed = Number(value ?? 0)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.floor(parsed)
}

const isQuestionRecord = (record: Pick<CronogramaRecord, "type">) => isQuestionType(record.type)

const resolveTodayPlanItemStatus = (
  item: {
    title: string
    subject?: string | null
    startTime: string
    endTime: string
    type: string
    targetQuestions?: number | null
  },
  records: CronogramaRecord[],
  day: Date,
): TodayMetaStatus => {
  const itemDateKey = formatDateInput(startOfDay(day))
  const itemType = mapPlannedTypeToRecordType(item.type)
  const itemSubject = normalizeText((item.subject ?? item.title ?? "").trim())

  const matchedRecords = records.filter((record) => {
    const recordDateKey = formatDateInput(startOfDay(new Date(record.started_at)))
    if (recordDateKey !== itemDateKey) return false

    const recordType = mapPlannedTypeToRecordType(record.type)
    if (recordType !== itemType) return false

    const recordSubject = normalizeText((record.subject ?? record.title ?? "").trim())
    if (itemSubject && recordSubject && itemSubject !== recordSubject) return false

    return true
  })

  if (!matchedRecords.length) return "pending"

  const isQuestionDrivenItem = itemType === "questoes" || getQuestionsCount(item.targetQuestions) > 0
  if (isQuestionDrivenItem) {
    const targetQuestions = Math.max(1, getQuestionsCount(item.targetQuestions))
    const completedQuestions = matchedRecords.reduce((acc, record) => acc + getQuestionsCount(record.questions_count), 0)
    if (completedQuestions >= targetQuestions) return "completed"
    if (completedQuestions > 0) return "in-progress"
    return "pending"
  }

  const plannedMinutes = Math.max(0, parseTimeToMinutes(item.endTime) - parseTimeToMinutes(item.startTime))
  if (plannedMinutes <= 0) return "completed"

  const completedMinutes = matchedRecords.reduce((acc, record) => {
    const value = Number(record.duration_minutes ?? 0)
    if (!Number.isFinite(value) || value <= 0) return acc
    return acc + Math.floor(value)
  }, 0)

  if (completedMinutes >= plannedMinutes) return "completed"
  if (completedMinutes > 0) return "in-progress"
  return "pending"
}

const pad2 = (value: number) => String(value).padStart(2, "0")

const formatDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const getActivityDateKey = (value?: string | null) => {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return formatDateInput(startOfDay(parsed))
}

const addDays = (date: Date, amount: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

const computeRhythmStreakDays = (activityDayKeys: Set<string>, anchor: Date) => {
  let streak = 0
  for (let offset = 0; offset < 3650; offset += 1) {
    const dayKey = formatDateInput(addDays(anchor, -offset))
    if (!activityDayKeys.has(dayKey)) break
    streak += 1
  }
  return streak
}

const parseDateKey = (value: string): Date | null => {
  const [yearText, monthText, dayText] = value.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null

  const parsed = new Date(year, month - 1, day)
  if (Number.isNaN(parsed.getTime())) return null
  return startOfDay(parsed)
}

const getRhythmStreakAnchor = (activityDayKeys: Set<string>, today: Date): Date | null => {
  if (!activityDayKeys.size) return null

  const todayKey = formatDateInput(today)
  if (activityDayKeys.has(todayKey)) return today

  let latestKey: string | null = null
  for (const key of activityDayKeys) {
    if (!latestKey || key > latestKey) latestKey = key
  }
  if (!latestKey) return null
  return parseDateKey(latestKey)
}

const addMonths = (date: Date, amount: number) => {
  const next = new Date(date)
  next.setMonth(next.getMonth() + amount)
  return next
}

const startOfWeek = (date: Date) => {
  const next = startOfDay(date)
  const diff = (next.getDay() + 6) % 7
  next.setDate(next.getDate() - diff)
  return next
}

const endOfWeek = (date: Date) => addDays(startOfWeek(date), 6)

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0)

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

const getTodayDow = (timezone: string) => {
  try {
    const label = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(
      new Date(),
    )
    const normalized = label.toLowerCase()
    const map: Record<string, number> = {
      sun: 0,
      mon: 1,
      tue: 2,
      wed: 3,
      thu: 4,
      fri: 5,
      sat: 6,
    }
    return map[normalized] ?? new Date().getDay()
  } catch {
    return new Date().getDay()
  }
}

const cycleMonthsMap = {
  monthly: 1,
  quarterly: 3,
  "four-monthly": 4,
  semiannual: 6,
  annual: 12,
} as const

const buildPlannedItemsFromSessions = (studyPlan: StudyPlan, date: Date): CronogramaItem[] => {
  const sessions = Array.isArray(studyPlan.sessions) ? studyPlan.sessions : []
  if (!sessions.length) return []

  const dayOfWeek = date.getDay()
  const daySessions = sessions
    .filter((session) => Number(session.day_of_week) === dayOfWeek)
    .slice()
    .sort((left, right) => {
      const leftOrder = Number.isFinite(left.order) ? left.order : Number.MAX_SAFE_INTEGER
      const rightOrder = Number.isFinite(right.order) ? right.order : Number.MAX_SAFE_INTEGER
      if (leftOrder !== rightOrder) return leftOrder - rightOrder
      return left.start_time.localeCompare(right.start_time)
    })

  const items: CronogramaItem[] = []
  daySessions.forEach((session, index) => {
    const itemKey = `${session.id || `${dayOfWeek}-${index}`}-${formatDateInput(date)}`
    const subjectName = session.subject_name?.trim() || "Sessao de estudo"
    items.push({
      id: `session-study-${itemKey}`,
      day_of_week: dayOfWeek,
      start_time: session.start_time,
      end_time: session.end_time,
      label: subjectName,
      type: "teoria",
      subject: subjectName,
      contest_id: studyPlan.contest_id ?? null,
      target_questions: undefined,
    })

    const questionsTarget = Number(session.questions_target ?? 0)
    if (Number.isFinite(questionsTarget) && questionsTarget > 0) {
      items.push({
        id: `session-questions-${itemKey}`,
        day_of_week: dayOfWeek,
        start_time: session.start_time,
        end_time: session.end_time,
        label: `${subjectName} - Questoes`,
        type: "questoes",
        subject: subjectName,
        contest_id: studyPlan.contest_id ?? null,
        target_questions: questionsTarget,
      })
    }
  })

  return items
}

const dedupePlannedItems = (items: CronogramaItem[]) => {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = `${item.start_time}|${item.end_time}|${item.label}|${item.subject ?? ""}|${item.type}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const getPeriodWindowStart = (period: keyof typeof periodWindowDays, referenceDay: Date) =>
  addDays(referenceDay, -(periodWindowDays[period] - 1))

const normalizeContestSummary = (contest: ContestSummary) => ({
  id: contest.id,
  name: contest.nome ?? contest.title ?? "Concurso",
  examDate: contest.exam_date ?? contest.examDate ?? null,
  editalUrl: contest.edital_url ?? contest.editalUrl ?? null,
  imageUrl: resolveImageUrl(contest.image_url ?? contest.imageUrl ?? null) || null,
})

const mergeRecordsById = (current: CronogramaRecord[], incoming: CronogramaRecord[]) => {
  const map = new Map<string, CronogramaRecord>()
  for (const record of current) {
    map.set(record.id, record)
  }
  for (const record of incoming) {
    map.set(record.id, record)
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime(),
  )
}

const buildRecordsEndpoint = (from: string, to: string, planId?: string) => {
  const params = new URLSearchParams()
  params.set("from", from)
  params.set("to", to)
  if (planId) {
    params.set("plan_id", planId)
    params.set("strict_plan", "1")
  }
  return `/cronograma/records?${params.toString()}`
}

const buildRankingEndpoint = (contestId: string | null, from: string, to: string) => {
  const params = new URLSearchParams()
  params.set("from", from)
  params.set("to", to)
  if (contestId) {
    params.set("contest_id", contestId)
  }
  return `/ranking?${params.toString()}`
}

const buildAgendaCompletionKey = (dateKey: string, itemId: string) => `home-agenda:${dateKey}:${itemId}`

const getStoredHomeActiveContestId = (): string | null => {
  if (typeof window === "undefined") return null
  const stored = window.localStorage.getItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)
  const normalized = (stored ?? "").trim()
  return normalized || null
}

export default function Home() {
  const [cronograma, setCronograma] = useState<CronogramaResponse | null>(null)
  const [cronogramaPlans, setCronogramaPlans] = useState<CronogramaPlansResponse["plans"]>([])
  const [records, setRecords] = useState<CronogramaRecord[]>([])
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([])
  const [contestMap, setContestMap] = useState<
    Record<string, { name: string; examDate: string | null; editalUrl: string | null; imageUrl: string | null }>
  >({})
  const [targetCardLoading, setTargetCardLoading] = useState(true)
  const [contestsLoading, setContestsLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [periodLoading, setPeriodLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [selectedPeriod, setSelectedPeriod] = useState<"7d" | "30d" | "90d">("7d")
  const [activeContestId, setActiveContestId] = useState<string | null>(() => getStoredHomeActiveContestId())
  const [greetingFirstName, setGreetingFirstName] = useState("Estudante")
  const [todayCompletedTasks, setTodayCompletedTasks] = useState(0)
  const [rankScore, setRankScore] = useState(0)
  const [platformStreakDays, setPlatformStreakDays] = useState(0)
  const [overallMetricsLoaded, setOverallMetricsLoaded] = useState(false)
  const [recordsRefreshing, setRecordsRefreshing] = useState(false)
  const [, setOverallMetricsLoading] = useState(false)
  const [visualPulse, setVisualPulse] = useState(false)
  const [recordsReloadTick, setRecordsReloadTick] = useState(0)
  const [plansReloadTick, setPlansReloadTick] = useState(0)
  const [launchingTodayMetaId, setLaunchingTodayMetaId] = useState<string | null>(null)
  const [sessionSyncPending, setSessionSyncPending] = useState(false)
  const todayCompletedRecordIdsRef = useRef<Set<string>>(new Set())
  const homeInsightsCarouselRef = useRef<HTMLDivElement | null>(null)
  const [homeInsightsCarouselIndex, setHomeInsightsCarouselIndex] = useState(0)
  const [homeInsightsCarouselHeight, setHomeInsightsCarouselHeight] = useState(0)

  const homeInsightsCarouselStyle = useMemo(
    () =>
      ({
        "--home-insights-height": `${Math.max(homeInsightsCarouselHeight, 360)}px`,
      }) as CSSProperties,
    [homeInsightsCarouselHeight],
  )

  useEffect(() => {
    if (typeof window === "undefined") return
    const rawProfile = window.localStorage.getItem("qs_user_profile_v1")
    if (!rawProfile) return
    try {
      const parsed = JSON.parse(rawProfile) as { nomeCompleto?: string }
      const firstName = parsed?.nomeCompleto?.trim().split(/\s+/)[0]
      if (firstName) {
        setGreetingFirstName(firstName)
      }
    } catch {
      // Ignore invalid local storage payload and keep fallback greeting.
    }
  }, [])

  useEffect(() => {
    if (!visualPulse) return
    const timeout = window.setTimeout(() => setVisualPulse(false), 900)
    return () => window.clearTimeout(timeout)
  }, [visualPulse])

  // Verifica na montagem se há sincronização de sessão pendente (flag setada pela página de questões)
  useEffect(() => {
    if (typeof window === "undefined") return
    const pending = window.localStorage.getItem(SESSION_SYNC_PENDING_STORAGE_KEY)
    if (pending === "1") {
      setSessionSyncPending(true)
    }
  }, [])

  // Enquanto há sincronização pendente, aguarda o tracker global (AppChrome)
  // confirmar conclusão e limpar a flag de pendência.
  useEffect(() => {
    if (!sessionSyncPending) return
    let cancelled = false

    const clearFinalizationSyncStorage = () => {
      try {
        window.localStorage.removeItem(SESSION_SYNC_PENDING_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_ID_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
      } catch {
        // best effort
      }
    }

    const finish = () => {
      if (cancelled) return
      cancelled = true
      clearFinalizationSyncStorage()
      setSessionSyncPending(false)
      setRecordsReloadTick((t) => t + 1)
      setPlansReloadTick((t) => t + 1)
      window.dispatchEvent(
        new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
          detail: { phase: "done" as const, shouldRefresh: true },
        }),
      )
    }

    const checkPendingFlag = () => {
      try {
        const stillPending = window.localStorage.getItem(SESSION_SYNC_PENDING_STORAGE_KEY) === "1"
        if (!stillPending) {
          finish()
        }
      } catch {
        // best effort; waits for refresh event as fallback
      }
    }

    checkPendingFlag()
    const interval = window.setInterval(checkPendingFlag, 1000)
    const timeout = window.setTimeout(finish, SESSION_SYNC_PENDING_FALLBACK_MS)

    const handleFinalizationRefresh = () => finish()
    window.addEventListener(SESSION_FINALIZATION_REFRESH_EVENT, handleFinalizationRefresh)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.clearTimeout(timeout)
      window.removeEventListener(SESSION_FINALIZATION_REFRESH_EVENT, handleFinalizationRefresh)
    }
  }, [sessionSyncPending])

  useEffect(() => {
    const carousel = homeInsightsCarouselRef.current
    if (!carousel) return

    const updateActiveSlide = () => {
      const slides = Array.from(carousel.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
      if (!slides.length) {
        setHomeInsightsCarouselIndex(0)
        setHomeInsightsCarouselHeight(0)
        return
      }

      const viewportCenter = carousel.scrollLeft + carousel.clientWidth / 2
      let closestIndex = 0
      let closestDistance = Number.POSITIVE_INFINITY

      slides.forEach((slide, index) => {
        const slideCenter = slide.offsetLeft + slide.offsetWidth / 2
        const distance = Math.abs(slideCenter - viewportCenter)
        if (distance < closestDistance) {
          closestDistance = distance
          closestIndex = index
        }
      })

      setHomeInsightsCarouselIndex(closestIndex)
      setHomeInsightsCarouselHeight(slides[closestIndex]?.offsetHeight ?? 0)
    }

    updateActiveSlide()
    carousel.addEventListener("scroll", updateActiveSlide, { passive: true })
    window.addEventListener("resize", updateActiveSlide)

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            updateActiveSlide()
          })
        : null

    if (resizeObserver) {
      resizeObserver.observe(carousel)
      Array.from(carousel.children).forEach((slide) => {
        if (slide instanceof HTMLElement) {
          resizeObserver.observe(slide)
        }
      })
    }

    return () => {
      carousel.removeEventListener("scroll", updateActiveSlide)
      window.removeEventListener("resize", updateActiveSlide)
      resizeObserver?.disconnect()
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const handleAuthError = (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return true
      }
      return false
    }

    const load = async () => {
      setLoading(true)
      setTargetCardLoading(true)
      setPeriodLoading(false)
      setErrorMessage(null)

      const [cronogramaResult, cronogramaPlansResult] = await Promise.allSettled([
        apiFetch<CronogramaResponse>("/cronograma", { method: "GET", cache: "no-store" }),
        apiFetch<CronogramaPlansResponse>("/cronograma/plans", { method: "GET", cache: "no-store" }),
      ])

      if (cancelled) return

      const defaultCronograma = cronogramaResult.status === "fulfilled" ? cronogramaResult.value : null
      const studyPlanParams = new URLSearchParams()
      studyPlanParams.set("limit", "200")

      const studyPlansResult = await Promise.allSettled([
        fetchHomeStudyPlans<StudyPlanListResponse>({
          init: { method: "GET", cache: "no-store" },
          params: studyPlanParams,
        }),
      ])

      if (cancelled) return

      const studyPlansRequest = studyPlansResult[0]

      if (cronogramaResult.status === "fulfilled") {
        setCronograma(cronogramaResult.value)
      } else {
        setCronograma(null)
        if (handleAuthError(cronogramaResult.reason)) return
      }

      setRecords([])

      if (studyPlansRequest.status === "fulfilled") {
        setStudyPlans(studyPlansRequest.value.data ?? [])
      } else {
        setStudyPlans([])
        if (handleAuthError(studyPlansRequest.reason)) return
      }

      if (cronogramaPlansResult.status === "fulfilled") {
        setCronogramaPlans(cronogramaPlansResult.value.plans ?? [])
      } else {
        setCronogramaPlans([])
        if (handleAuthError(cronogramaPlansResult.reason)) return
      }

      if (
        cronogramaResult.status === "rejected" ||
        cronogramaPlansResult.status === "rejected" ||
        studyPlansRequest.status === "rejected"
      ) {
        setErrorMessage("Falha ao carregar seu painel. Tente novamente.")
      }

      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const targetContestIdsKey = useMemo(() => {
    const ids = new Set<string>()
    for (const studyPlan of studyPlans) {
      if (studyPlan.contest_id) ids.add(studyPlan.contest_id)
    }
    return Array.from(ids).join("|")
  }, [studyPlans])

  const targetContestIds = useMemo(
    () => targetContestIdsKey.split("|").filter((contestId) => contestId.length > 0),
    [targetContestIdsKey],
  )
  const shouldDeferContestScopedLoads = targetContestIds.length > 0 && !activeContestId

  useEffect(() => {
    let cancelled = false

    const loadContests = async () => {
      const requestedIds = targetContestIds
      if (!requestedIds.length) {
        setContestMap({})
        setContestsLoading(false)
        if (!loading) {
          setTargetCardLoading(false)
        }
        return
      }

      try {
        setTargetCardLoading(true)
        setContestsLoading(true)
        const nextMap: Record<string, { name: string; examDate: string | null; editalUrl: string | null; imageUrl: string | null }> = {}

        const applyContest = (contest: ContestSummary) => {
          const normalized = normalizeContestSummary(contest)
          nextMap[normalized.id] = {
            name: normalized.name,
            examDate: normalized.examDate,
            editalUrl: normalized.editalUrl,
            imageUrl: normalized.imageUrl,
          }
        }

        const params = new URLSearchParams()
        params.set("view", "summary")
        params.set("page_size", String(requestedIds.length))
        params.set("page", "1")
        params.set("ids", requestedIds.join(","))

        try {
          const batchResponse = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`, {
            method: "GET",
            cache: "no-store",
          })
          if (cancelled) return
          for (const contest of batchResponse.data ?? []) {
            if (!requestedIds.includes(contest.id)) continue
            applyContest(contest)
          }
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            logoutToLogin(getCurrentPathWithSearch())
            return
          }
        }

        // Only request detailed data for contests that actually exist in the batch response.
        // This avoids noisy 404s when local state still references stale/deleted contest IDs.
        const contestsNeedingDetails = Object.entries(nextMap)
          .filter(([, current]) => !current.imageUrl)
          .map(([contestId]) => contestId)
        if (contestsNeedingDetails.length > 0) {
          const detailsResponses = await Promise.allSettled(
            contestsNeedingDetails.map((contestId) =>
              apiFetch<ContestSummary>(`/contests/${encodeURIComponent(contestId)}`, {
                method: "GET",
                cache: "no-store",
              }),
            ),
          )
          if (cancelled) return

          for (const response of detailsResponses) {
            if (response.status === "fulfilled") {
              applyContest(response.value)
              continue
            }
            if (response.reason instanceof ApiError && response.reason.status === 401) {
              logoutToLogin(getCurrentPathWithSearch())
              return
            }
          }
        }

        setContestMap(nextMap)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          logoutToLogin(getCurrentPathWithSearch())
          return
        }
        if (!cancelled) setContestMap({})
      } finally {
        if (!cancelled) {
          setContestsLoading(false)
          setTargetCardLoading(false)
        }
      }
    }

    void loadContests()
    return () => {
      cancelled = true
    }
  }, [targetContestIds, loading])

  const plan = cronograma?.plan ?? null
  const items = cronograma?.items ?? []
  const studyCycle = plan?.cycle ?? "daily"
  const studyDays = plan?.cycle_days?.length ? plan.cycle_days : [1, 2, 3, 4, 5]
  const timezone = plan?.timezone ?? "America/Sao_Paulo"
  const selectedPlanIds = useMemo(() => {
    const norm = (v?: string | null) => (v ?? "").trim() || null

    let id: string | null = null
    if (activeContestId) {
      id =
        norm(cronogramaPlans.find((p) => p.contest_id === activeContestId && p.is_active)?.id) ??
        norm(cronogramaPlans.find((p) => p.contest_id === activeContestId)?.id) ??
        norm(studyPlans.find((sp) => sp.contest_id === activeContestId)?.id)
    } else {
      id =
        norm(plan?.id) ??
        norm(cronogramaPlans.find((p) => p.is_active)?.id) ??
        norm(cronogramaPlans[0]?.id) ??
        norm(studyPlans[0]?.id)
    }

    return id ? [id] : []
  }, [activeContestId, cronogramaPlans, plan?.id, studyPlans])
  const selectedPlanIdsKey = useMemo(() => selectedPlanIds.join("|"), [selectedPlanIds])
  const hasDashboardPlanScope = selectedPlanIds.length > 0 && targetContestIds.length > 0
  const recordsSelectionReloadKey = useMemo(
    () => `${selectedPlanIdsKey}|${recordsReloadTick}`,
    [selectedPlanIdsKey, recordsReloadTick],
  )
  const loadRecordsBySelection = useCallback(
    async (fromDate: Date, toDateExclusive: Date) => {
      const from = formatDateInput(fromDate)
      const to = formatDateInput(toDateExclusive)
      const requests =
        selectedPlanIds.length > 0
          ? selectedPlanIds.map((planId) =>
              apiFetch<CronogramaRecordsResponse>(
                buildRecordsEndpoint(from, to, planId),
                {
                  method: "GET",
                  cache: "no-store",
                },
              ),
            )
          : []

      if (!requests.length) {
        return { records: [], partialError: false }
      }

      const responses = await Promise.allSettled(requests)
      let partialError = false
      let mergedRecords: CronogramaRecord[] = []

      for (const response of responses) {
        if (response.status === "fulfilled") {
          mergedRecords = mergeRecordsById(mergedRecords, response.value.data ?? [])
          continue
        }
        if (response.reason instanceof ApiError && response.reason.status === 401) {
          throw response.reason
        }
        partialError = true
      }

      return { records: mergedRecords, partialError }
    },
    [activeContestId, selectedPlanIds],
  )

  useEffect(() => {
    if (loading || shouldDeferContestScopedLoads) return
    if (typeof window === "undefined") return
    let cancelled = false

    const loadOverallMetrics = async () => {
      setOverallMetricsLoading(true)
      setVisualPulse(true)
      if (!hasDashboardPlanScope) {
        todayCompletedRecordIdsRef.current = new Set()
        setRecords([])
        setTodayCompletedTasks(0)
        setRankScore(0)
        setPlatformStreakDays(0)
        setOverallMetricsLoaded(true)
        setOverallMetricsLoading(false)
        return
      }

      const today = startOfDay(new Date())
      const todayFrom = formatDateInput(today)
      const todayTo = formatDateInput(addDays(today, 1))
      const allRecordsFrom = "2000-01-01"
      const activityDayKeys = new Set<string>()

      const dailyRecordsRequests = selectedPlanIds.map((planId) =>
        apiFetch<CronogramaRecordsResponse>(
          buildRecordsEndpoint(todayFrom, todayTo, planId),
          {
            method: "GET",
            cache: "no-store",
          },
        ),
      )

      if (!dailyRecordsRequests.length) {
        todayCompletedRecordIdsRef.current = new Set()
        setTodayCompletedTasks(0)
      } else {
        const recordsResults = await Promise.allSettled(dailyRecordsRequests)

        if (cancelled) return

        const uniqueRecordIds = new Set<string>()
        for (const result of recordsResults) {
          if (result.status === "fulfilled") {
            for (const record of result.value.data ?? []) {
              if (record.id) uniqueRecordIds.add(record.id)
              const dayKey = getActivityDateKey(record.started_at)
              if (dayKey) activityDayKeys.add(dayKey)
            }
            continue
          }
          if (result.reason instanceof ApiError && result.reason.status === 401) {
            logoutToLogin(getCurrentPathWithSearch())
            return
          }
        }
        todayCompletedRecordIdsRef.current = uniqueRecordIds
        setTodayCompletedTasks(uniqueRecordIds.size)
      }

      const recordsRequests = selectedPlanIds.map((planId) =>
        apiFetch<CronogramaRecordsResponse>(
          buildRecordsEndpoint(allRecordsFrom, todayTo, planId),
          {
            method: "GET",
            cache: "no-store",
          },
        ),
      )

      if (recordsRequests.length) {
        const recordsResults = await Promise.allSettled(recordsRequests)

        if (cancelled) return

        for (const result of recordsResults) {
          if (result.status === "fulfilled") {
            for (const record of result.value.data ?? []) {
              const dayKey = getActivityDateKey(record.started_at)
              if (dayKey) activityDayKeys.add(dayKey)
            }
            continue
          }
          if (result.reason instanceof ApiError && result.reason.status === 401) {
            logoutToLogin(getCurrentPathWithSearch())
            return
          }
        }
      }

      const streakAnchor = getRhythmStreakAnchor(activityDayKeys, today)
      setPlatformStreakDays(streakAnchor ? computeRhythmStreakDays(activityDayKeys, streakAnchor) : 0)

      const rankingUrl = buildRankingEndpoint(activeContestId, todayFrom, todayTo)
      const rankingResult = await Promise.allSettled([
        apiFetch<RankingResponse>(rankingUrl, {
          method: "GET",
          cache: "no-store",
        }),
      ])

      if (cancelled) return

      const currentRanking = rankingResult[0]
      if (currentRanking.status === "fulfilled") {
        const contestMinutes = currentRanking.value.me?.total_minutes
        const globalMinutes = currentRanking.value.global?.me?.total_minutes
        const scoreSource = activeContestId
          ? contestMinutes
          : Number.isFinite(globalMinutes)
            ? globalMinutes
            : contestMinutes
        setRankScore(Number.isFinite(scoreSource) ? Math.max(0, Math.floor(scoreSource ?? 0)) : 0)
      } else if (currentRanking.reason instanceof ApiError && currentRanking.reason.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      } else {
        setRankScore(0)
      }

      if (!cancelled) {
        setOverallMetricsLoaded(true)
        setOverallMetricsLoading(false)
      }
    }

    const handleRefresh = (event: Event) => {
      const detail = (event as CustomEvent<HomeDashboardRefreshDetail> | undefined)?.detail
      const isGoalCompletion = detail?.source === "goal-completion"
      if (detail?.phase === "start") {
        setVisualPulse(true)
        if (!isGoalCompletion) {
          setOverallMetricsLoading(true)
        }
        return
      }
      if (detail?.phase === "done" && detail.shouldRefresh === false) {
        if (!isGoalCompletion) {
          setOverallMetricsLoading(false)
        }
        return
      }
      if (detail?.phase === "done" && detail.record) {
        const detailContestId = detail.contestId ?? null
        const detailPlanId = detail.planId ?? null
        const shouldIncludeRecord =
          !activeContestId ||
          detailContestId === activeContestId ||
          (detailPlanId ? selectedPlanIds.includes(detailPlanId) : false)
        if (shouldIncludeRecord) {
          if (
            isGoalCompletion &&
            detail.record.id &&
            isSameDay(new Date(detail.record.started_at), todayAnchor) &&
            !todayCompletedRecordIdsRef.current.has(detail.record.id)
          ) {
            todayCompletedRecordIdsRef.current = new Set(todayCompletedRecordIdsRef.current).add(detail.record.id)
            setTodayCompletedTasks(todayCompletedRecordIdsRef.current.size)
          }
          setRecords((current) => mergeRecordsById(current, [detail.record as CronogramaRecord]))
        }
      }
      if (isGoalCompletion) {
        return
      }
      setPlansReloadTick((current) => current + 1)
      setRecordsReloadTick((current) => current + 1)
      void loadOverallMetrics()
    }

    void loadOverallMetrics()
    window.addEventListener(HOME_DASHBOARD_REFRESH_EVENT, handleRefresh as EventListener)
    return () => {
      cancelled = true
      window.removeEventListener(HOME_DASHBOARD_REFRESH_EVENT, handleRefresh as EventListener)
    }
  }, [activeContestId, hasDashboardPlanScope, selectedPlanIdsKey, loading, shouldDeferContestScopedLoads])

  const todayAnchor = useMemo(() => startOfDay(new Date()), [])
  const todayDow = useMemo(() => getTodayDow(timezone), [timezone])
  const monthRange = useMemo(
    () => ({
      start: startOfMonth(todayAnchor),
      end: endOfMonth(todayAnchor),
    }),
    [todayAnchor],
  )
  useEffect(() => {
    if (loading) return
    setOverallMetricsLoaded(false)
    todayCompletedRecordIdsRef.current = new Set()
    setTodayCompletedTasks(0)
    setRankScore(0)
  }, [activeContestId, selectedPlanIdsKey, loading])

  useEffect(() => {
    if (loading || plansReloadTick === 0) return

    let cancelled = false
    const reloadPlans = async () => {
      try {
        const response = await apiFetch<CronogramaPlansResponse>("/cronograma/plans", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        setCronogramaPlans(response.plans ?? [])
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          logoutToLogin(getCurrentPathWithSearch())
        }
      }
    }

    void reloadPlans()
    return () => {
      cancelled = true
    }
  }, [plansReloadTick, loading])

  useEffect(() => {
    if (loading || shouldDeferContestScopedLoads) {
      setPeriodLoading(false)
      return
    }
    if (!hasDashboardPlanScope) {
      setRecords([])
      setPeriodLoading(false)
      setRecordsRefreshing(false)
      return
    }

    let cancelled = false
    const loadScopedRecords = async () => {
      setPeriodLoading(true)
      setRecordsRefreshing(true)
      setVisualPulse(true)
      setRecords([])
      try {
        const monthStart = startOfMonth(todayAnchor)
        const periodStart = getPeriodWindowStart(selectedPeriod, todayAnchor)
        const fromDate = periodStart.getTime() < monthStart.getTime() ? periodStart : monthStart
        const toDateExclusive = addDays(todayAnchor, 1)
        const { records: scopedRecords, partialError } = await loadRecordsBySelection(fromDate, toDateExclusive)
        if (cancelled) return

        setRecords(scopedRecords)
        if (partialError) {
          setErrorMessage((current) => current ?? "Falha parcial ao atualizar os dados de desempenho.")
        }
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          logoutToLogin(getCurrentPathWithSearch())
          return
        }
      } finally {
        if (!cancelled) {
          setPeriodLoading(false)
          setRecordsRefreshing(false)
        }
      }
    }

    void loadScopedRecords()
    return () => {
      cancelled = true
    }
  }, [
    selectedPeriod,
    recordsSelectionReloadKey,
    todayAnchor,
    loading,
    shouldDeferContestScopedLoads,
    hasDashboardPlanScope,
    loadRecordsBySelection,
  ])

  const cycleRange = useMemo(() => {
    if (studyCycle === "daily") return null
    const start = startOfMonth(todayAnchor)
    const end = addMonths(start, cycleMonthsMap[studyCycle])
    return { start, end }
  }, [studyCycle, todayAnchor])
  const activeStudyPlan = useMemo(() => {
    if (!studyPlans.length) return null

    if (activeContestId) {
      const selectedPlan = studyPlans.find((studyPlan) => studyPlan.contest_id === activeContestId)
      return selectedPlan ?? null
    }

    if (plan?.contest_id) {
      const primaryPlan = studyPlans.find((studyPlan) => studyPlan.contest_id === plan.contest_id)
      if (primaryPlan) return primaryPlan
    }

    if (plan?.id || cronogramaPlans.length) return null

    return studyPlans[0] ?? null
  }, [activeContestId, cronogramaPlans.length, plan?.contest_id, plan?.id, studyPlans])
  const activeAgendaPlanId = useMemo(() => {
    if (activeContestId && activeStudyPlan?.id) return activeStudyPlan.id
    return (
      selectedPlanIds[0] ??
      activeStudyPlan?.id ??
      (activeContestId
        ? cronogramaPlans.find((entry) => entry.contest_id === activeContestId)?.id ?? null
        : null) ??
      plan?.id ??
      cronogramaPlans.find((entry) => entry.is_active && entry.id)?.id ??
      cronogramaPlans[0]?.id ??
      null
    )
  }, [activeContestId, activeStudyPlan?.id, cronogramaPlans, plan?.id, selectedPlanIds])
  const scopedCronogramaItems = useMemo(() => {
    if (!items.length) return []
    if (!activeContestId) return items
    return items.filter((item) => (item.contest_id ?? plan?.contest_id ?? null) === activeContestId)
  }, [activeContestId, items, plan?.contest_id])
  const activeStudyPlanExamDate = useMemo(() => {
    const contestId = activeStudyPlan?.contest_id ?? null
    if (!contestId) return null
    return contestMap[contestId]?.examDate ?? null
  }, [activeStudyPlan?.contest_id, contestMap])
  const planExamDay = useMemo(() => parseDateOnly(activeStudyPlanExamDate), [activeStudyPlanExamDate])
  const activeStudyPlanEndDate = useMemo(
    () => (planExamDay ? startOfDay(planExamDay) : null),
    [planExamDay],
  )

  const plannedForDate = (date: Date) => {
    if (!hasDashboardPlanScope) return []

    const plannedItems: CronogramaItem[] = []
    const normalizedDate = startOfDay(date)
    const goalCycleAnchor = startOfMonth(todayAnchor)

    if (activeStudyPlan) {
      if (Array.isArray(activeStudyPlan.sessions) && activeStudyPlan.sessions.length) {
        plannedItems.push(...buildPlannedItemsFromSessions(activeStudyPlan, normalizedDate))
      } else {
        for (const subject of activeStudyPlan.subjects) {
          for (const goal of subject.goals) {
            if (goal.limit_to_exam_date && activeStudyPlanEndDate && normalizedDate > activeStudyPlanEndDate) {
              continue
            }
            const cycleDays = goal.cycle_days?.length ? goal.cycle_days : [0, 1, 2, 3, 4, 5, 6]
            if (!cycleDays.includes(normalizedDate.getDay())) continue
            if (goal.cycle !== "daily") {
              const months = cycleMonthsMap[goal.cycle]
              const rangeStart = goalCycleAnchor
              const rangeEnd = addMonths(rangeStart, months)
              if (normalizedDate < rangeStart || normalizedDate >= rangeEnd) {
                continue
              }
            }
            plannedItems.push({
              id: `study-plan-${subject.id}-${goal.id}-${formatDateInput(normalizedDate)}`,
              day_of_week: normalizedDate.getDay(),
              start_time: goal.start_time,
              end_time: goal.end_time,
              label: subject.name,
              type: goal.type,
              subject: subject.name,
              contest_id: activeStudyPlan.contest_id ?? null,
              target_questions:
                goal.type === "questoes" && goal.target && Number.isFinite(Number(goal.target))
                  ? Number(goal.target)
                  : undefined,
            })
          }
        }
      }
    }

    if (studyCycle !== "daily") {
      if (cycleRange) {
        if (normalizedDate < cycleRange.start || normalizedDate >= cycleRange.end) {
          return dedupePlannedItems(plannedItems).sort((a, b) => a.start_time.localeCompare(b.start_time))
        }
      }
      if (studyDays.length && !studyDays.includes(normalizedDate.getDay())) {
        return dedupePlannedItems(plannedItems).sort((a, b) => a.start_time.localeCompare(b.start_time))
      }
      return dedupePlannedItems([...plannedItems, ...scopedCronogramaItems]).sort((a, b) =>
        a.start_time.localeCompare(b.start_time),
      )
    }

    const dailyItems = scopedCronogramaItems.filter((item) => item.day_of_week === normalizedDate.getDay()).slice()
    return dedupePlannedItems([...plannedItems, ...dailyItems]).sort((a, b) => a.start_time.localeCompare(b.start_time))
  }

  const plannedWeekSummary = useMemo(() => {
    const totals = Array.from({ length: 7 }).map((_, index) => ({
      day_of_week: index,
      total_minutes: 0,
      total_items: 0,
    }))
    const weekStart = startOfWeek(todayAnchor)
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(weekStart, offset)
      const plannedItems = plannedForDate(dayDate)
      const totalMinutes = plannedItems.reduce((acc, item) => {
        return acc + getPlannedStudyDurationMinutes(item)
      }, 0)
      const dayOfWeek = dayDate.getDay()
      totals[dayOfWeek] = {
        day_of_week: dayOfWeek,
        total_minutes: totalMinutes,
        total_items: plannedItems.length,
      }
    }
    const plannedWeek = totals.reduce((acc, day) => acc + day.total_minutes, 0)
    const today = totals[todayDow] ?? { total_minutes: 0, total_items: 0 }
    return {
      planned_week_minutes: plannedWeek,
      planned_today_minutes: today.total_minutes,
      planned_today_items: today.total_items,
      days: totals,
    }
  }, [
    activeStudyPlan,
    activeStudyPlanEndDate,
    cycleRange,
    scopedCronogramaItems,
    hasDashboardPlanScope,
    studyCycle,
    studyDays,
    todayAnchor,
    todayDow,
  ])

  const plannedWeekMinutes = plannedWeekSummary.planned_week_minutes
  const plannedTodayMinutes = plannedWeekSummary.planned_today_minutes
  const weeklyGoalMinutes = plannedWeekMinutes

  const plannedWeekContestMinutes = useMemo(() => {
    const totals = new Map<string, number>()
    const weekStart = startOfWeek(todayAnchor)
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(weekStart, offset)
      const plannedItems = plannedForDate(dayDate)
      for (const item of plannedItems) {
        const contestId = item.contest_id ?? activeContestId ?? plan?.contest_id ?? null
        if (!contestId) continue
        totals.set(contestId, (totals.get(contestId) ?? 0) + getPlannedStudyDurationMinutes(item))
      }
    }
    return totals
  }, [
    activeStudyPlan,
    activeStudyPlanEndDate,
    activeContestId,
    cycleRange,
    scopedCronogramaItems,
    hasDashboardPlanScope,
    plan?.contest_id,
    studyCycle,
    studyDays,
    todayAnchor,
  ])

  const plannedWeekContestQuestions = useMemo(() => {
    const totals = new Map<string, number>()
    const weekStart = startOfWeek(todayAnchor)
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(weekStart, offset)
      const plannedItems = plannedForDate(dayDate)
      for (const item of plannedItems) {
        const contestId = item.contest_id ?? activeContestId ?? plan?.contest_id ?? null
        if (!contestId) continue
        const plannedQuestions = getQuestionsCount(item.target_questions)
        if (plannedQuestions <= 0) continue
        totals.set(contestId, (totals.get(contestId) ?? 0) + plannedQuestions)
      }
    }
    return totals
  }, [
    activeStudyPlan,
    activeStudyPlanEndDate,
    activeContestId,
    cycleRange,
    scopedCronogramaItems,
    hasDashboardPlanScope,
    plan?.contest_id,
    studyCycle,
    studyDays,
    todayAnchor,
  ])

  const focusedContests = useMemo(() => {
    return targetContestIds
      .map((contestId) => {
        const info = contestMap[contestId]
        const subjects = new Set<string>()
        studyPlans.forEach((studyPlan) => {
          if (studyPlan.contest_id !== contestId) return
          studyPlan.subjects.forEach((subject) => {
            if (subject.name) subjects.add(subject.name)
          })
        })
        return {
          id: contestId,
          name: info?.name ?? "Concurso",
          examDate: info?.examDate ?? null,
          editalUrl: info?.editalUrl ?? null,
          imageUrl: info?.imageUrl ?? null,
          plannedMinutes: plannedWeekContestMinutes.get(contestId) ?? 0,
          plannedQuestions: plannedWeekContestQuestions.get(contestId) ?? 0,
          subjects: Array.from(subjects),
        }
      })
      .sort((a, b) => {
        const minutesDelta = b.plannedMinutes - a.plannedMinutes
        if (minutesDelta !== 0) return minutesDelta
        return b.plannedQuestions - a.plannedQuestions
      })
  }, [contestMap, plannedWeekContestMinutes, plannedWeekContestQuestions, studyPlans, targetContestIds])

  useEffect(() => {
    if (loading) return
    if (!focusedContests.length) {
      setActiveContestId(null)
      return
    }
    if (activeContestId && focusedContests.some((contest) => contest.id === activeContestId)) return
    setActiveContestId(focusedContests[0].id)
  }, [activeContestId, focusedContests, loading])

  useEffect(() => {
    if (typeof window === "undefined") return
    if (activeContestId) {
      window.localStorage.setItem(HOME_ACTIVE_CONTEST_STORAGE_KEY, activeContestId)
    } else {
      window.localStorage.removeItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)
    }
    window.dispatchEvent(
      new CustomEvent(HOME_ACTIVE_CONTEST_EVENT, {
        detail: { contestId: activeContestId ?? null },
      }),
    )
  }, [activeContestId])

  const activeContest = useMemo(
    () => focusedContests.find((contest) => contest.id === activeContestId) ?? focusedContests[0] ?? null,
    [activeContestId, focusedContests],
  )
  const activeContestImageUrl = useMemo(
    () => resolveImageUrl(activeContest?.imageUrl) || "/images/contest-empty.svg",
    [activeContest?.imageUrl],
  )
  const activeContestExamDay = useMemo(
    () => (activeContest?.examDate ? parseDateOnly(activeContest.examDate) : null),
    [activeContest],
  )
  const activeContestDaysRemaining = useMemo(() => {
    if (!activeContestExamDay) return null
    return Math.max(0, Math.ceil((startOfDay(activeContestExamDay).getTime() - todayAnchor.getTime()) / 86400000))
  }, [activeContestExamDay, todayAnchor])
  const weekProgressRange = useMemo(() => {
    const start = startOfWeek(todayAnchor)
    const end = addDays(endOfWeek(todayAnchor), 1)
    return { start, end }
  }, [todayAnchor])
  const achievedWeekMinutes = useMemo(() => {
    return records.reduce((acc, record) => {
      const startedAt = new Date(record.started_at)
      if (startedAt >= weekProgressRange.start && startedAt < weekProgressRange.end) {
        return isQuestionRecord(record) ? acc : acc + (record.duration_minutes || 0)
      }
      return acc
    }, 0)
  }, [records, weekProgressRange])

  const activeContestPlannedMinutes = activeContest?.plannedMinutes ?? 0
  const activeContestPlannedQuestions = activeContest?.plannedQuestions ?? 0
  const activeContestWeekMinutes = useMemo(() => {
    if (!activeContest?.subjects?.length) return 0
    const subjectSet = new Set(activeContest.subjects.map(normalizeText))
    if (!subjectSet.size) return 0

    return records.reduce((acc, record) => {
      const startedAt = new Date(record.started_at)
      if (startedAt < weekProgressRange.start || startedAt >= weekProgressRange.end) return acc

      const rawSubject = record.subject ?? record.title.split(/\s(?:\||-)\s/)[0] ?? ""
      if (!rawSubject) return acc

      return subjectSet.has(normalizeText(rawSubject)) && !isQuestionRecord(record)
        ? acc + (record.duration_minutes || 0)
        : acc
    }, 0)
  }, [activeContest, records, weekProgressRange])
  const activeContestWeekQuestions = useMemo(() => {
    if (!activeContest?.subjects?.length) return 0
    const subjectSet = new Set(activeContest.subjects.map(normalizeText))
    if (!subjectSet.size) return 0

    return records.reduce((acc, record) => {
      const startedAt = new Date(record.started_at)
      if (startedAt < weekProgressRange.start || startedAt >= weekProgressRange.end) return acc

      const rawSubject = record.subject ?? record.title.split(/\s(?:\||-)\s/)[0] ?? ""
      if (!rawSubject || !subjectSet.has(normalizeText(rawSubject))) return acc

      return acc + getQuestionsCount(record.questions_count)
    }, 0)
  }, [activeContest, records, weekProgressRange])
  const activeContestProgressPercent = useMemo(() => {
    const progressBuckets: number[] = []
    if (activeContestPlannedMinutes > 0) {
      progressBuckets.push(Math.min(1, Math.max(0, activeContestWeekMinutes / activeContestPlannedMinutes)))
    }
    if (activeContestPlannedQuestions > 0) {
      progressBuckets.push(Math.min(1, Math.max(0, activeContestWeekQuestions / activeContestPlannedQuestions)))
    }
    if (!progressBuckets.length) return 0
    return Math.round((progressBuckets.reduce((acc, value) => acc + value, 0) / progressBuckets.length) * 100)
  }, [
    activeContestPlannedMinutes,
    activeContestWeekMinutes,
    activeContestPlannedQuestions,
    activeContestWeekQuestions,
  ])
  const activeContestProgressLabel = useMemo(() => {
    const parts: string[] = []
    if (activeContestPlannedMinutes > 0) {
      parts.push(`${formatMinutes(activeContestWeekMinutes)} de ${formatMinutes(activeContestPlannedMinutes)} planejadas`)
    }
    if (activeContestPlannedQuestions > 0) {
      parts.push(
        `${activeContestWeekQuestions.toLocaleString("pt-BR")} de ${activeContestPlannedQuestions.toLocaleString("pt-BR")} questoes`,
      )
    }
    if (!parts.length) return "Sem metas planejadas para esta semana."
    return parts.join(" + ")
  }, [
    activeContestPlannedMinutes,
    activeContestWeekMinutes,
    activeContestPlannedQuestions,
    activeContestWeekQuestions,
  ])
  const todayRecords = useMemo(
    () => {
      if (!hasDashboardPlanScope) return []
      return records.filter((record) => isSameDay(new Date(record.started_at), todayAnchor))
    },
    [hasDashboardPlanScope, records, todayAnchor],
  )
  const todayStudyMinutes = useMemo(
    () => todayRecords.reduce((acc, record) => (isQuestionRecord(record) ? acc : acc + (record.duration_minutes || 0)), 0),
    [todayRecords],
  )


  const achievedMonthMinutes = useMemo(() => {
    const start = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    return records.reduce((acc, record) => {
      const recordDate = startOfDay(new Date(record.started_at))
      if (recordDate >= start && recordDate <= end) {
        return isQuestionRecord(record) ? acc : acc + (record.duration_minutes || 0)
      }
      return acc
    }, 0)
  }, [records, monthRange.start, monthRange.end])

  const plannedMonthMinutes = useMemo(() => {
    let total = 0
    let cursor = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    while (cursor <= end) {
      const plannedItems = plannedForDate(cursor)
      for (const item of plannedItems) {
        total += getPlannedStudyDurationMinutes(item)
      }
      cursor = addDays(cursor, 1)
    }
    return total
  }, [
    monthRange.start,
    monthRange.end,
    activeStudyPlan,
    activeStudyPlanEndDate,
    cycleRange,
    hasDashboardPlanScope,
    scopedCronogramaItems,
    studyCycle,
    studyDays,
    todayAnchor,
  ])

  const monthlyGoalMinutes = plannedMonthMinutes

  const dailyPercent =
    plannedTodayMinutes > 0 ? Math.min(100, Math.round((todayStudyMinutes / plannedTodayMinutes) * 100)) : 0
  const weeklyPercent =
    weeklyGoalMinutes > 0 ? Math.min(100, Math.round((achievedWeekMinutes / weeklyGoalMinutes) * 100)) : 0
  const monthlyPercent =
    monthlyGoalMinutes > 0 ? Math.min(100, Math.round((achievedMonthMinutes / monthlyGoalMinutes) * 100)) : 0
  const remainingTodayMinutes = Math.max(0, plannedTodayMinutes - todayStudyMinutes)
  const todayPlannedItems = useMemo(
    () => plannedForDate(todayAnchor),
    [hasDashboardPlanScope, plannedWeekSummary, todayAnchor],
  )
  const todayPlannedQuestionItems = useMemo(
    () =>
      todayPlannedItems.filter((item) => {
        const targetQuestions = Number(item.target_questions ?? 0)
        return Number.isFinite(targetQuestions) && targetQuestions > 0
      }),
    [todayPlannedItems],
  )
  const todayPlannedQuestions = useMemo(
    () => {
      const concreteQuestionItems = todayPlannedQuestionItems.filter((item) => !item.id.startsWith("study-plan-"))
      const sourceItems = concreteQuestionItems.length ? concreteQuestionItems : todayPlannedQuestionItems
      return sourceItems.reduce((acc, item) => {
        const targetQuestions = Number(item.target_questions ?? 0)
        if (!Number.isFinite(targetQuestions) || targetQuestions <= 0) return acc
        return acc + Math.floor(targetQuestions)
      }, 0)
    },
    [todayPlannedQuestionItems],
  )
  const todayCompletedQuestions = useMemo(
    () =>
      todayRecords.reduce((acc, record) => {
        const questionsCount = Number(record.questions_count ?? 0)
        if (!Number.isFinite(questionsCount) || questionsCount <= 0) return acc
        return acc + Math.floor(questionsCount)
      }, 0),
    [todayRecords],
  )
  const remainingTodayQuestions = Math.max(0, todayPlannedQuestions - todayCompletedQuestions)
  const dailyQuestionsPercent =
    todayPlannedQuestions > 0
      ? Math.min(100, Math.round((todayCompletedQuestions / todayPlannedQuestions) * 100))
      : 0
  const dailyOverallPercent = useMemo(() => {
    const buckets: number[] = []
    if (plannedTodayMinutes > 0) {
      buckets.push(Math.min(1, Math.max(0, todayStudyMinutes / plannedTodayMinutes)))
    }
    if (todayPlannedQuestions > 0) {
      buckets.push(Math.min(1, Math.max(0, todayCompletedQuestions / todayPlannedQuestions)))
    }
    if (!buckets.length) return 0
    return Math.round((buckets.reduce((acc, current) => acc + current, 0) / buckets.length) * 100)
  }, [plannedTodayMinutes, todayStudyMinutes, todayPlannedQuestions, todayCompletedQuestions])

  const todayPlanList = useMemo(() => {
    const dateKey = formatDateInput(todayAnchor)
    return todayPlannedItems
      .slice()
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((item) => ({
        id: item.id,
        rawLabel: item.label,
        title: item.subject ?? item.label ?? "Estudo",
        time: `${item.start_time} - ${item.end_time}`,
        duration: Math.max(0, parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time)),
        startTime: item.start_time,
        endTime: item.end_time,
        type: item.type,
        subject: item.subject ?? item.label ?? "Estudo",
        contestId: item.contest_id ?? null,
        targetQuestions: item.target_questions ?? null,
        planId: activeAgendaPlanId,
        completionKey: buildAgendaCompletionKey(dateKey, item.id),
      }))
  }, [activeAgendaPlanId, todayAnchor, todayPlannedItems])

  const todayPlanStatusById = useMemo(() => {
    const statusMap = new Map<string, TodayMetaStatus>()
    for (const item of todayPlanList) {
      statusMap.set(item.id, resolveTodayPlanItemStatus(item, todayRecords, todayAnchor))
    }
    return statusMap
  }, [todayAnchor, todayPlanList, todayRecords])

  const todayPendingLaunchList = useMemo(
    () => todayPlanList.filter((item) => (todayPlanStatusById.get(item.id) ?? "pending") !== "completed"),
    [todayPlanList, todayPlanStatusById],
  )

  const handleLaunchTodayMeta = useCallback(
    async (item: (typeof todayPlanList)[number]) => {
      if (launchingTodayMetaId === item.id) return

      const status = todayPlanStatusById.get(item.id) ?? "pending"
      if (status === "completed") {
        toast.message("Essa meta já foi concluída.")
        return
      }

      const resolvedPlanId =
        item.planId ??
        activeAgendaPlanId ??
        selectedPlanIds[0] ??
        (item.contestId
          ? cronogramaPlans.find((entry) => entry.contest_id === item.contestId)?.id ?? null
          : null) ??
        plan?.id ??
        cronogramaPlans.find((entry) => entry.is_active && entry.id)?.id ??
        cronogramaPlans[0]?.id ??
        null

      if (!resolvedPlanId) {
        toast.error("Cronograma não encontrado para lançar a meta.")
        return
      }

      const fallbackStart = "07:30"
      const fallbackEnd = "08:30"
      const dateKey = formatDateInput(todayAnchor)
      let startedAt = new Date(`${dateKey}T${item.startTime || fallbackStart}:00`)
      let endedAt = new Date(`${dateKey}T${item.endTime || fallbackEnd}:00`)

      if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime()) || endedAt <= startedAt) {
        startedAt = new Date(`${dateKey}T${fallbackStart}:00`)
        endedAt = new Date(`${dateKey}T${fallbackEnd}:00`)
      }

      const normalizedType = mapPlannedTypeToRecordType(item.type)
      const shouldTrackQuestions = normalizedType === "questoes" || Number(item.targetQuestions ?? 0) > 0
      const questionsCount = shouldTrackQuestions
        ? Math.max(1, Number.isFinite(Number(item.targetQuestions)) ? Number(item.targetQuestions) : 1)
        : undefined

      if (normalizedType === "questoes") {
        endedAt = new Date(startedAt.getTime())
      }

      setLaunchingTodayMetaId(item.id)
      window.dispatchEvent(
        new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
          detail: { phase: "start" as const, source: "goal-completion" as const },
        }),
      )

      try {
        const createdRecord = await apiFetch<CronogramaRecord>("/cronograma/records", {
          method: "POST",
          body: JSON.stringify({
            plan_id: resolvedPlanId,
            title: item.rawLabel?.trim() || item.title,
            type: normalizedType,
            subject: item.subject?.trim() || item.title,
            questions_count: questionsCount,
            started_at: startedAt.toISOString(),
            ended_at: endedAt.toISOString(),
            completion_key: item.completionKey,
            notes: "Meta concluída via Home.",
          }),
        })

        setRecords((current) => mergeRecordsById(current, [createdRecord]))
        setRecordsReloadTick((current) => current + 1)
        setPlansReloadTick((current) => current + 1)
        setVisualPulse(true)

        window.dispatchEvent(
          new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
            detail: {
              phase: "done" as const,
              shouldRefresh: true,
              source: "goal-completion" as const,
              planId: resolvedPlanId,
              contestId: activeContestId ?? item.contestId ?? null,
              record: createdRecord,
            },
          }),
        )
        toast.success("Meta lançada com sucesso.")
      } catch {
        window.dispatchEvent(
          new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
            detail: { phase: "done" as const, shouldRefresh: false, source: "goal-completion" as const },
          }),
        )
        toast.error("Não foi possível lançar esta meta.")
      } finally {
        setLaunchingTodayMetaId(null)
      }
    },
    [
      activeContestId,
      activeAgendaPlanId,
      cronogramaPlans,
      launchingTodayMetaId,
      plan?.id,
      selectedPlanIds,
      todayAnchor,
      todayPlanStatusById,
    ],
  )

  const performanceLoading = loading
  const performanceRefreshing = !loading && periodLoading
  const recordsMinutesByDay = useMemo(() => {
    const totals = new Map<string, number>()
    for (const record of records) {
      const key = formatDateInput(startOfDay(new Date(record.started_at)))
      totals.set(key, (totals.get(key) ?? 0) + (record.duration_minutes || 0))
    }
    return totals
  }, [records])

  const periodDays = useMemo(() => {
    const length = periodWindowDays[selectedPeriod]
    const days: Date[] = []
    for (let i = length - 1; i >= 0; i -= 1) {
      days.push(addDays(todayAnchor, -i))
    }
    return days
  }, [selectedPeriod, todayAnchor])
  const studiedMinutesPeriod = useMemo(() => {
    return periodDays.map((day) => recordsMinutesByDay.get(formatDateInput(day)) ?? 0)
  }, [periodDays, recordsMinutesByDay])
  const plannedMinutesPeriod = useMemo(() => {
    return periodDays.map((day) => {
      const plannedItems = plannedForDate(day)
      return plannedItems.reduce((acc, item) => {
        return acc + getPlannedStudyDurationMinutes(item)
      }, 0)
    })
  }, [periodDays, plannedWeekSummary])
  const adherencePeriod = useMemo(
    () =>
      plannedMinutesPeriod.map((planned, index) =>
        planned > 0 ? Math.min(100, Math.round((studiedMinutesPeriod[index] / planned) * 100)) : 0,
      ),
    [plannedMinutesPeriod, studiedMinutesPeriod],
  )
  const averageAdherence = useMemo(() => {
    if (!adherencePeriod.length) return 0
    const total = adherencePeriod.reduce((acc, value) => acc + value, 0)
    return Math.round(total / adherencePeriod.length)
  }, [adherencePeriod])
  const maxStudiedMinutes = useMemo(() => Math.max(...studiedMinutesPeriod, 1), [studiedMinutesPeriod])

  const subjectStatusStyles = {
    completed:
      "bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)] border-[color:var(--color-success-border)]",
    "in-progress": "bg-brand-blue/10 text-brand-blue border-brand-blue/25",
    pending: "bg-[color:var(--ds-surface)] text-muted border-border",
  } as const

  const subjectStatusLabels = {
    completed: "Concluído",
    "in-progress": "Em andamento",
    pending: "Pendente",
  } as const

  const dashboardDateLabel = useMemo(
    () =>
      todayAnchor.toLocaleDateString("pt-BR", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    [todayAnchor],
  )

  const learningActivityDays = useMemo(() => {
    const start = Math.max(0, periodDays.length - 7)
    return periodDays.slice(start).map((day, index) => {
      const sourceIndex = start + index
      return {
        key: formatDateInput(day),
        weekday: weekdayShort[day.getDay()],
        studied: studiedMinutesPeriod[sourceIndex] ?? 0,
        planned: plannedMinutesPeriod[sourceIndex] ?? 0,
        adherence: adherencePeriod[sourceIndex] ?? 0,
      }
    })
  }, [periodDays, studiedMinutesPeriod, plannedMinutesPeriod, adherencePeriod])

  const progressCardLoading = loading || recordsRefreshing
  const rollingInitialLoading = loading
  const completedCardInitialLoading = hasDashboardPlanScope && !overallMetricsLoaded
  const rankCardInitialLoading = hasDashboardPlanScope && !overallMetricsLoaded
  const streakCardInitialLoading = hasDashboardPlanScope && !overallMetricsLoaded
  const streakDaysLabel = platformStreakDays === 1 ? "1 dia no ritmo" : `${platformStreakDays} dias no ritmo`

  const progressSlices = useMemo(() => {
    const values = [dailyPercent, weeklyPercent, monthlyPercent]
    const total = values.reduce((acc, current) => acc + current, 0)
    if (total <= 0) return { blue: 0, pink: 0, yellow: 0 }
    const blue = Math.round((dailyPercent / total) * 100)
    const pink = Math.round((weeklyPercent / total) * 100)
    const yellow = Math.max(0, 100 - blue - pink)
    return { blue, pink, yellow }
  }, [dailyPercent, weeklyPercent, monthlyPercent])
  const progressDonutBackground =
    progressSlices.blue + progressSlices.pink + progressSlices.yellow > 0
      ? `conic-gradient(
          var(--brand-blue) 0% ${progressSlices.blue}%,
          var(--brand-purple-vibrant) ${progressSlices.blue}% ${progressSlices.blue + progressSlices.pink}%,
          var(--color-warning-border) ${progressSlices.blue + progressSlices.pink}% 100%
        )`
      : "var(--ds-border)"

  useEffect(() => {
    if (typeof window === "undefined") return
    const today = startOfDay(new Date())
    const dateKey = formatDateInput(today)
    const todayLabel = today.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    const detail = {
      loading: progressCardLoading,
      planId: hasDashboardPlanScope ? activeAgendaPlanId : null,
      items: (hasDashboardPlanScope ? todayPlanList : []).map((item) => ({
        id: item.id,
        title: item.title,
        subject: item.subject,
        planId: item.planId,
        completionKey: item.completionKey,
        type: item.type,
        startTime: item.startTime,
        endTime: item.endTime,
        duration: item.duration,
        time: item.time,
        targetQuestions: item.targetQuestions,
        contestId: item.contestId,
        dateKey,
        dateLabel: todayLabel,
        status: todayPlanStatusById.get(item.id) ?? "pending",
      })),
    }
    ;(window as Window & { __homeAgendaData?: typeof detail }).__homeAgendaData = detail
    window.dispatchEvent(new CustomEvent(HOME_AGENDA_DATA_EVENT, { detail }))
  }, [activeAgendaPlanId, hasDashboardPlanScope, todayPlanList, todayPlanStatusById, progressCardLoading])

  return (
    <main className="w-full">
      <div className="flex w-full flex-col gap-5 p-7">
        <div>
          <p className="text-sm text-muted">{dashboardDateLabel}</p>
        </div>

      {errorMessage ? (
        <Card className="border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)]">
          <CardContent className="p-4 text-sm text-[color:var(--color-danger-text)]">{errorMessage}</CardContent>
        </Card>
      ) : null}

      {sessionSyncPending ? (
        <div className="flex items-center gap-2 rounded-lg border border-brand-purple/30 bg-brand-purple/5 px-4 py-3 text-sm text-brand-purple">
          <svg
            className="h-4 w-4 shrink-0 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          <span>Atualizando seu progresso...</span>
        </div>
      ) : null}

      <TrialAdsSlot page="home" mode="immediate" />


      <section className="grid w-full items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="relative h-[210px] overflow-hidden rounded-lg border border-transparent bg-brand-gradient text-white shadow-sm sm:h-[226px] lg:h-[242px]">
          <CardContent className="relative z-[2] flex h-full flex-col justify-center p-4 sm:p-5 lg:p-6">
            <div className="max-w-full sm:max-w-[68%] lg:max-w-[62%] xl:max-w-[60%]">
              <div className="text-[26px] font-semibold leading-[1.05] sm:text-[28px] md:text-[30px] lg:text-[32px] xl:text-[34px] 2xl:text-[40px]">
                Ola, {greetingFirstName}!
              </div>
              <div className="mt-1.5 text-[20px] leading-[1.05] text-white/95 sm:mt-2 sm:text-[22px] md:text-[23px] lg:text-[24px] xl:text-[26px] 2xl:text-[32px]">
                Seja bem-vindo de volta.
              </div>
              <div className="mt-2 text-xs leading-relaxed text-white/85 sm:mt-3 sm:text-[13px] md:text-sm">
                Confira as novidades e continue evoluindo no seu painel.
              </div>
            </div>
          </CardContent>

          <div className="pointer-events-none absolute bottom-0 right-0 z-[1] hidden h-full w-[44%] min-w-[200px] sm:block lg:w-[46%] lg:min-w-[220px]">
            <Image
              src="/images/hero-image-mackbook-3.png"
              alt="Ilustracao de estudante no notebook"
              fill
              className="object-contain object-right-bottom"
              priority
            />
          </div>
        </div>

        <Card className="h-[286px] overflow-hidden border-none bg-surface">
          <CardContent className="h-full p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-lg font-semibold text-text">
                  <Calendar className="h-5 w-5 text-brand-blue" /> Provas Alvo
                </div>
              
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full"
                title="Gerenciar provas"
                aria-label="Gerenciar provas"
                asChild
              >
                <Link href="/cronograma">
                  <Settings className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            {loading || targetCardLoading || contestsLoading ? (
              <div className="mt-4 space-y-3">
                <Skeleton className="h-10 w-full rounded-lg" />
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-full max-w-44" />
                    <Skeleton className="h-3 w-full max-w-36" />
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Skeleton className="h-8 w-20 rounded-lg sm:w-24" />
                    <Skeleton className="h-8 w-20 rounded-lg sm:w-24" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-3 w-10" />
                  </div>
                  <Skeleton className="h-2 w-full" />
                  <Skeleton className="h-3 w-40" />
                </div>
              </div>
            ) : focusedContests.length ? (
              <div className="mt-4 space-y-3">
                <div className="flex justify-center">
                  <div className="relative h-16 w-16 overflow-hidden rounded-full border border-border bg-[color:var(--ds-surface-2)] shadow-sm">
                    <img
                      src={activeContestImageUrl}
                      alt={
                        activeContest?.imageUrl
                          ? `Imagem do concurso ${activeContest.name}`
                          : "Imagem indisponivel"
                      }
                      loading="lazy"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {focusedContests.length > 1 ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-base font-semibold text-text transition hover:bg-[color:var(--ds-surface-2)]"
                            aria-label="Selecionar prova alvo"
                          >
                            <span className="truncate">{activeContest?.name ?? "Selecione uma prova"}</span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-[min(420px,calc(100vw-24px))]">
                          {focusedContests.map((contest) => (
                            <DropdownMenuItem key={contest.id} onSelect={() => setActiveContestId(contest.id)}>
                              <div className="flex w-full items-center justify-between gap-3">
                                <span className="truncate">{contest.name}</span>
                                {activeContest?.id === contest.id ? (
                                  <span className="shrink-0 rounded-md bg-brand-blue/10 px-2 py-0.5 text-xs font-semibold text-brand-blue">
                                    Selecionado
                                  </span>
                                ) : null}
                              </div>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <div className="truncate text-base font-semibold text-text">{activeContest?.name ?? "Concurso"}</div>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5 text-brand-blue" />
                        {activeContest?.examDate
                          ? parseDateOnly(activeContest.examDate)?.toLocaleDateString("pt-BR") ?? "Sem data definida"
                          : "Sem data definida"}
                      </span>
                      {activeContestDaysRemaining != null && activeContestDaysRemaining > 0 ? (
                        <>
                          <span className="text-border">|</span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--color-warning-text)]">
                            <Timer className="h-3.5 w-3.5" />
                            {activeContestDaysRemaining} {activeContestDaysRemaining === 1 ? "dia" : "dias"}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 rounded-lg"
                          aria-label="Acoes da prova alvo"
                        >
                          <Ellipsis className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-40">
                        {activeContest?.editalUrl ? (
                          <DropdownMenuItem
                            onSelect={() => {
                              window.open(activeContest.editalUrl as string, "_blank", "noopener,noreferrer")
                            }}
                          >
                            <FileText className="h-4 w-4" />
                            Ver edital
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem className="cursor-not-allowed opacity-60">
                            <FileText className="h-4 w-4" />
                            Ver edital
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onSelect={() => {
                            window.location.assign("/cronograma")
                          }}
                        >
                          <BookOpen className="h-4 w-4" />
                          Estudar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm text-muted">
                    <span>Progresso do plano</span>
                    <span className="font-numeric font-semibold text-text">{activeContestProgressPercent}%</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full bg-[color:var(--color-success-border)] transition-all duration-700 ease-out"
                      style={{ width: `${activeContestProgressPercent}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {activeContestProgressLabel}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-border bg-surface p-4 text-sm text-muted">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-[color:var(--color-warning-border)]" />
                  <div>
                    <div className="font-semibold text-text">Nenhum plano de estudos criado</div>
                    <div className="mt-1 text-xs text-muted">
                      Crie um plano de estudos no cronograma para acompanhar suas metas por concurso.
                    </div>
                    <div className="mt-3">
                      <Button size="sm" className="rounded-full" asChild>
                        <Link href="/cronograma">Criar plano de estudos</Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

      </section>

      <section className="grid w-full gap-5">
        <div className="min-h-[236px] rounded-lg border border-border bg-surface shadow-sm">
          <CardContent className="h-full p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-lg font-semibold text-text">
                  <Target className="h-5 w-5 text-brand-blue" />
                  <span>Progresso do dia</span>
                </div>
                <div className="mt-1 text-xs text-muted">Resumo das metas do cronograma hoje.</div>
                <div className="mt-2">
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] px-2.5 py-1 text-micro font-semibold text-[color:var(--color-warning-text)]">
                    <Flame className="h-3.5 w-3.5 shrink-0 text-[color:var(--color-warning-text)]" />
                    {streakCardInitialLoading ? (
                      <span className="inline-block w-[88px]">
                        <Skeleton className="h-3 w-full rounded-full" />
                      </span>
                    ) : (
                      <span className="truncate whitespace-nowrap">{streakDaysLabel}</span>
                    )}
                  </span>
                </div>
              </div>
              <RollingNumber
                value={dailyOverallPercent}
                loading={rollingInitialLoading}
                suffix="%"
                className="shrink-0 text-2xl font-semibold text-text"
              />
            </div>

            <div className="mt-4 grid gap-4 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 md:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Horas</div>
                    <div className="mt-1">
                      <span className="font-numeric text-3xl font-bold text-text">{progressCardLoading ? "--" : formatMinutes(todayStudyMinutes)}</span>
                      <span className="ml-2 text-lg text-muted">
                        / {progressCardLoading ? "--" : formatMinutes(plannedTodayMinutes)}
                      </span>
                    </div>
                  </div>
                  <span className="font-numeric text-xs font-semibold text-muted">{progressCardLoading ? "--" : `${dailyPercent}%`}</span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-border">
                  {progressCardLoading ? (
                    <Skeleton className="h-3 w-full" />
                  ) : (
                    <div
                      className="h-full rounded-full bg-brand-blue transition-all duration-700 ease-out"
                      style={{ width: `${dailyPercent}%` }}
                    />
                  )}
                </div>

                <div className="text-sm font-medium text-text">
                  {progressCardLoading ? (
                    <Skeleton className="h-4 w-40" />
                  ) : plannedTodayMinutes > 0 ? (
                    <span></span>
                  ) : (
                    "Sem planejamento definido para hoje."
                  )}
                </div>
              </div>

              <div className="space-y-3 border-t border-border pt-4 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                <div className="flex items-end justify-between">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Questões</div>
                    <div className="mt-1">
                      <RollingNumber
                        value={todayCompletedQuestions}
                        loading={rollingInitialLoading}
                        className="text-3xl font-bold text-text"
                      />
                      <span className="ml-2 text-lg text-muted">
                        /{" "}
                        <RollingNumber
                          value={todayPlannedQuestions}
                          loading={rollingInitialLoading}
                          className="text-lg text-muted"
                        />
                      </span>
                    </div>
                  </div>
                  <span className="font-numeric text-xs font-semibold text-muted">
                    {progressCardLoading ? "--" : `${dailyQuestionsPercent}%`}
                  </span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-border">
                  {progressCardLoading ? (
                    <Skeleton className="h-3 w-full" />
                  ) : (
                    <div
                      className="h-full rounded-full bg-[color:var(--brand-purple-vibrant)] transition-all duration-700 ease-out"
                      style={{ width: `${dailyQuestionsPercent}%` }}
                    />
                  )}
                </div>

                <div className="text-sm font-medium text-text">
                  {progressCardLoading ? (
                    <Skeleton className="h-4 w-44" />
                  ) : todayPlannedQuestions > 0 ? (
                    <span></span>
                  ) : (
                    "Sem meta de questões definida para hoje."
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </div>
      </section>


      <div className="relative -mx-7 md:mx-0">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[color:var(--ds-bg)] to-transparent md:hidden" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[color:var(--ds-bg)] to-transparent md:hidden" />
        <div
          ref={homeInsightsCarouselRef}
          style={homeInsightsCarouselStyle}
          className="scrollbar-hidden h-[var(--home-insights-height)] flex items-start snap-x snap-mandatory gap-4 overflow-x-auto overflow-y-hidden px-7 pb-1 transition-[height] duration-300 md:h-auto md:grid md:gap-5 md:overflow-visible md:px-0 md:pb-0 md:snap-none"
        >
          <div className="w-full shrink-0 snap-center md:w-auto md:shrink md:snap-none">
            <section className="grid w-full gap-5 md:grid-cols-3">
        <Card className="border-none bg-surface">
          <CardContent className="flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
              <Target className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs text-muted">Tarefas ativas</p>
              <RollingNumber
                value={todayPendingLaunchList.length}
                loading={rollingInitialLoading}
                className="text-[24px] font-medium leading-tight text-text"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-none bg-surface">
          <CardContent className="flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs text-muted">Concluídas</p>
              <RollingNumber
                value={todayCompletedTasks}
                loading={completedCardInitialLoading}
                className="text-[24px] font-medium leading-tight text-text"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-none bg-surface">
          <CardContent className="flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
              <BarChart3 className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs text-muted">Pontuação no ranking</p>
              <RollingNumber
                value={rankScore}
                loading={rankCardInitialLoading}
                className="text-[24px] font-medium leading-tight text-text"
              />
            </div>
          </CardContent>
        </Card>
            </section>
          </div>

          <div className="w-full shrink-0 snap-center md:w-auto md:shrink md:snap-none">
            <section className="grid w-full gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="border-none bg-surface">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-text">Atividade de estudo</h3>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="inline-flex h-[30px] items-center gap-2 rounded bg-[color:var(--ds-surface-2)] px-2.5 text-xs font-semibold text-muted disabled:cursor-not-allowed disabled:opacity-70"
                    disabled={periodLoading}
                    aria-busy={periodLoading}
                  >
                    {periodLabels[selectedPeriod]}
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setSelectedPeriod("7d")}>Últimos 7 dias</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSelectedPeriod("30d")}>Últimos 30 dias</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSelectedPeriod("90d")}>Últimos 90 dias</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mt-3 flex items-center gap-4 text-[10px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--brand-blue)]" />
                Estudo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--brand-purple-vibrant)]" />
                Planejado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-warning-border)]" />
                Aderência
              </span>
            </div>

            {performanceLoading ? (
              <div className="mt-4">
                <Skeleton className="h-[168px] w-full" />
              </div>
            ) : (
              <div
                className={`mt-4 grid grid-cols-7 gap-2 transition-all duration-500 ${
                  visualPulse ? "scale-[1.01]" : "scale-100"
                } ${performanceRefreshing ? "opacity-65" : "opacity-100"}`}
                aria-busy={performanceRefreshing}
              >
                {learningActivityDays.map((day, index) => {
                  const studiedHeight =
                    day.studied > 0 ? Math.max(8, Math.round((day.studied / maxStudiedMinutes) * 52)) : 0
                  const plannedHeight =
                    day.planned > 0 ? Math.max(8, Math.round((day.planned / maxStudiedMinutes) * 40)) : 0
                  const adherenceHeight =
                    day.adherence > 0 ? Math.max(8, Math.round((day.adherence / 100) * 34)) : 0
                  return (
                    <div key={day.key} className="flex flex-col items-center gap-2">
                      <div className="flex h-[124px] flex-col justify-end gap-1">
                        <span
                          className="w-5 rounded bg-[color:var(--color-warning-border)] transition-[height] duration-700 ease-out"
                          style={{ height: `${adherenceHeight}px`, transitionDelay: `${index * 30}ms` }}
                        />
                        <span
                          className="w-5 rounded bg-[color:var(--brand-purple-vibrant)] transition-[height] duration-700 ease-out"
                          style={{ height: `${plannedHeight}px`, transitionDelay: `${index * 30 + 40}ms` }}
                        />
                        <span
                          className="w-5 rounded bg-[color:var(--brand-blue)] transition-[height] duration-700 ease-out"
                          style={{ height: `${studiedHeight}px`, transitionDelay: `${index * 30 + 80}ms` }}
                        />
                      </div>
                      <span className="text-[11px] text-muted">{day.weekday}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-none bg-surface">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-text">Meu progresso</h3>
              <span className="text-xs text-muted">...</span>
            </div>

            <div className="mt-4 flex items-center gap-6">
              <div
                className={`relative h-[132px] w-[132px] rounded-full transition-transform duration-700 ${
                  visualPulse ? "scale-[1.03]" : "scale-100"
                }`}
                style={{
                  background: progressDonutBackground,
                }}
              >
                <div className="absolute inset-[13px] flex flex-col items-center justify-center rounded-full bg-surface shadow-[0_0_12px_var(--ds-border)]">
                  <RollingNumber
                    value={todayPlanList.length}
                    loading={rollingInitialLoading}
                    className="text-[26px] font-semibold leading-none text-text"
                  />
                  <span className="text-[10px] text-muted">Total de tarefas</span>
                </div>
              </div>
              <div className="space-y-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[color:var(--brand-blue)]" />
                  <span className="text-muted">Meta diária</span>
                  <RollingNumber
                    value={dailyPercent}
                    loading={rollingInitialLoading}
                    suffix="%"
                    className="font-semibold text-text"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[color:var(--brand-purple-vibrant)]" />
                  <span className="text-muted">Meta semanal</span>
                  <RollingNumber
                    value={weeklyPercent}
                    loading={rollingInitialLoading}
                    suffix="%"
                    className="font-semibold text-text"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[color:var(--color-warning-border)]" />
                  <span className="text-muted">Meta mensal</span>
                  <RollingNumber
                    value={monthlyPercent}
                    loading={rollingInitialLoading}
                    suffix="%"
                    className="font-semibold text-text"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
            </section>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-1.5 md:hidden">
        {[0, 1].map((index) => (
          <button
            key={`home-insights-dot-${index}`}
            type="button"
            aria-label={`Ir para painel ${index + 1}`}
            aria-pressed={homeInsightsCarouselIndex === index}
            onClick={() => {
              const carousel = homeInsightsCarouselRef.current
              if (!carousel) return
              const slide = carousel.children[index]
              if (!(slide instanceof HTMLElement)) return
              carousel.scrollTo({ left: slide.offsetLeft, behavior: "smooth" })
            }}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              homeInsightsCarouselIndex === index ? "w-6 bg-brand-blue" : "w-1.5 bg-border"
            }`}
          />
        ))}
      </div>

      <section className="w-full rounded-2xl bg-surface p-4 sm:p-6">
        <div className="md:hidden">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[18px] font-semibold text-text">Minha agenda</h3>
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface-2)] px-2 text-xs font-semibold text-muted">
              {todayPendingLaunchList.length}
            </span>
          </div>

          <div className="mt-5 rounded-2xl bg-surface">
            {loading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : todayPlanList.length ? (
              <div className="max-h-[56vh] overflow-y-auto overflow-x-hidden pr-1">
                <div className="flex flex-col gap-3">
                  {todayPlanList.slice(0, 6).map((item) => {
                    const status = todayPlanStatusById.get(item.id) ?? "pending"
                    const isQuestionItem = mapPlannedTypeToRecordType(item.type) === "questoes" || Number(item.targetQuestions ?? 0) > 0
                    const category = isQuestionItem ? "Questões" : "Estudo"
                    const timeLabel =
                      isQuestionItem && Number(item.targetQuestions ?? 0) > 0
                        ? `${Math.floor(Number(item.targetQuestions ?? 0))} questões`
                        : item.time

                    return (
                      <article key={item.id} className="rounded-xl bg-[color:var(--ds-surface-2)] p-4">
                        <div className="inline-flex rounded px-2 py-0.5 text-xs font-medium text-text">
                          <span className="rounded px-2 py-0.5 bg-brand-blue/10 text-brand-blue">Hoje</span>
                        </div>

                        <h4 className="mt-2 break-words text-sm font-medium leading-[1.4] text-text [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [overflow-wrap:anywhere] overflow-hidden">
                          {item.title}
                        </h4>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="max-w-full font-semibold text-muted">{category}</span>
                          <span className="h-1 w-1 rounded-full bg-border" />
                          {isQuestionItem ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-muted">
                              <Target className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{timeLabel}</span>
                            </span>
                          ) : (
                            <span>{timeLabel}</span>
                          )}
                          <span className="h-1 w-1 rounded-full bg-border" />
                          <span>{formatMinutes(item.duration)}</span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold ${subjectStatusStyles[status]}`}>
                            {subjectStatusLabels[status]}
                          </span>
                          <span className="text-xs text-muted">Prazo: Hoje</span>
                        </div>

                        <div className="mt-3">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleLaunchTodayMeta(item)}
                            disabled={launchingTodayMetaId === item.id || status === "completed"}
                            className={`h-9 w-full rounded-lg px-3 text-ui font-semibold ${
                              status === "completed"
                                ? "border border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] !text-[color:var(--color-success-text)] hover:bg-[color:var(--color-success-bg)] disabled:!opacity-100"
                                : "bg-[color:var(--color-success-border)] text-white hover:bg-[color:var(--color-success-border)]/90"
                            }`}
                          >
                            <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                            {launchingTodayMetaId === item.id ? "Lançando..." : status === "completed" ? "Concluído" : "Concluir meta"}
                          </Button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-sm text-muted">
                Sem tarefas para hoje.
              </div>
            )}
          </div>
        </div>
      </section>
      <TrialAdsSlot page="home" mode="engagement" className="mt-2" />
      </div>
    </main>
  )
}
