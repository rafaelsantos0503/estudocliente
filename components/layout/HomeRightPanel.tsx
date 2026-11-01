"use client"

import { useEffect, useMemo, useRef, useState, type UIEvent } from "react"
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  NotebookText,
  Target,
  Settings,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { apiFetch } from "@/lib/http"
import { toast } from "sonner"

type StoredUser = {
  nomeCompleto?: string
  email?: string
  criadoEm?: string
  createdAt?: string
  created_at?: string
}

type CalendarCell = {
  key: string
  date: Date
  dayNumber: number
  inMonth: boolean
  isToday: boolean
}

type ScheduleItem = {
  id: string
  dateLabel: string
  dateTone: "blue" | "pink" | "yellow"
  title: string
  category: string
  time: string
  durationMinutes: number
  type: string
  subject?: string | null
  label: string
  startTime: string
  endTime: string
  dateKey: string
  targetQuestions?: number | null
  planId?: string | null
  completionKey?: string | null
}

type ActivityItem = {
  id: string
  iconTone: "blue" | "pink" | "yellow" | "indigo"
  title: string
  subtitle?: string
  subtitleIcon?: ActivitySubtitleIcon
  time: string
  startedAt: string
  icon: "question" | "cronograma" | "study"
}

type ActivitySubtitleIcon = "prova" | "simulado" | "agenda" | "home" | "manual" | "context"

type HomeDashboardRefreshRecord = {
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
  activity?: {
    source?: "SESSION" | "HOME" | "AGENDA" | "MANUAL" | string
    source_label?: string
    what?: string
    where?: string
    when?: string
    session_id?: string | null
    completion_reason?: string | null
  } | null
}

type CronogramaRecordsResponse = {
  data?: HomeDashboardRefreshRecord[]
  days?: string[]
}

type CronogramaPlan = {
  id: string
  cycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  cycle_days: number[]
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
  contest_id?: string | null
  target_questions?: number | null
}

type CronogramaResponse = {
  plan: CronogramaPlan | null
  items: CronogramaItem[]
}

type CronogramaPlanListEntry = {
  id: string
  contest_id?: string | null
  career_id?: string | null
  color?: string | null
  is_active?: boolean
}

type CronogramaPlansResponse = {
  plans: CronogramaPlanListEntry[]
}


const USER_KEY = "qs_user_profile_v1"
const HOME_DASHBOARD_REFRESH_EVENT = "qs-home-dashboard-refresh"
const HOME_ACTIVE_CONTEST_EVENT = "qs-home-active-contest-change"
const HOME_ACTIVE_CONTEST_STORAGE_KEY = "qs-home-active-contest-id"
const HOME_AGENDA_DATA_EVENT = "qs-home-agenda-data"
const HOME_CALENDAR_STUDY_CACHE_KEY = "qs-home-calendar-study-days-v1"
const HOME_CALENDAR_STUDY_CACHE_TTL_MS = 15 * 60 * 1000
const DAYS_LABEL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"] as const
const SCHEDULE_PAGE_SIZE = 5
const SCHEDULE_SCROLL_THRESHOLD = 72
const RECENT_ACTIVITY_LIMIT = 5
const AUTO_SESSION_RECORD_NOTE_PREFIX = "AUTO_SESSION:"

type CalendarStudyCachePayload = Record<string, { days: string[]; updatedAt: string }>

const parseStoredUser = (): StoredUser | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as StoredUser
  } catch {
    return null
  }
}

const startOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth(), 1)

const addMonths = (base: Date, amount: number) => new Date(base.getFullYear(), base.getMonth() + amount, 1)

const addDays = (base: Date, amount: number) => {
  const next = new Date(base)
  next.setDate(next.getDate() + amount)
  return next
}

const startOfDay = (base: Date) => {
  const next = new Date(base)
  next.setHours(0, 0, 0, 0)
  return next
}


const planColorValues = [
  "#4F6BFF",
  "#5B5CFF",
  "#7A4DFF",
  "#1E2A4F",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#0EA5E9",
] as const

const pad2 = (value: number) => String(value).padStart(2, "0")

const formatDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const formatMonthKey = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`

const buildCalendarMonthCacheKey = (date: Date, planId: string | null) =>
  `${formatMonthKey(date)}::${planId ?? "default"}`

const buildRecordsEndpoint = (params: Record<string, string>) => {
  const search = new URLSearchParams(params)
  return `/cronograma/records?${search.toString()}`
}

const parseTimeToMinutes = (value?: string) => {
  if (!value) return 0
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

const normalizeScheduleText = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()

const getRecordDateKey = (value?: string | null) => {
  if (!value) return null
  const parsed = new Date(value)
  if (!Number.isFinite(parsed.getTime())) return null
  return formatDateInput(startOfDay(parsed))
}

const getAccountCreatedAt = (profile: StoredUser | null) => {
  const candidates = [profile?.criadoEm, profile?.createdAt, profile?.created_at]
  for (const candidate of candidates) {
    if (!candidate) continue
    const parsed = new Date(candidate)
    if (Number.isFinite(parsed.getTime())) {
      return startOfDay(parsed)
    }
  }
  return null
}

const readCalendarStudyCache = () => {
  if (typeof window === "undefined") return {}
  const raw = window.sessionStorage.getItem(HOME_CALENDAR_STUDY_CACHE_KEY)
  if (!raw) return {}

  try {
    const parsed = JSON.parse(raw) as CalendarStudyCachePayload
    const now = Date.now()
    const normalized: Record<string, string[]> = {}

    Object.entries(parsed).forEach(([key, entry]) => {
      const updatedAt = Date.parse(entry?.updatedAt ?? "")
      if (!Number.isFinite(updatedAt)) return
      if (now - updatedAt > HOME_CALENDAR_STUDY_CACHE_TTL_MS) return
      if (!Array.isArray(entry?.days)) return
      const uniqueDays = Array.from(new Set(entry.days.filter((day) => typeof day === "string")))
      normalized[key] = uniqueDays
    })

    return normalized
  } catch {
    return {}
  }
}

const writeCalendarStudyCache = (cache: Record<string, string[]>) => {
  if (typeof window === "undefined") return

  const nowIso = new Date().toISOString()
  const payload: CalendarStudyCachePayload = {}

  Object.entries(cache).forEach(([key, days]) => {
    payload[key] = {
      days: Array.from(new Set(days)),
      updatedAt: nowIso,
    }
  })

  window.sessionStorage.setItem(HOME_CALENDAR_STUDY_CACHE_KEY, JSON.stringify(payload))
}

const isScheduleItemCompleted = (item: ScheduleItem, records: HomeDashboardRefreshRecord[]) => {
  const itemType = normalizeRecordType(item.type, true)
  const itemSubject = normalizeScheduleText(item.subject || item.title || item.label)
  const matchedRecords = records.filter((record) => {
    if (getRecordDateKey(record.started_at) !== item.dateKey) return false
    const recordType = normalizeRecordType(record.type, true)
    if (recordType !== itemType) return false

    const recordSubject = normalizeScheduleText(record.subject || record.title)
    if (itemSubject && recordSubject && itemSubject !== recordSubject) return false
    return true
  })

  if (!matchedRecords.length) return false

  const isQuestionDrivenItem = itemType === "questoes" || Number(item.targetQuestions ?? 0) > 0
  if (isQuestionDrivenItem) {
    const plannedTarget = Number(item.targetQuestions ?? 0)
    const targetQuestions = Number.isFinite(plannedTarget) && plannedTarget > 0 ? Math.floor(plannedTarget) : 1
    const completedQuestions = matchedRecords.reduce((total, record) => {
      const value = Number(record.questions_count ?? 0)
      if (!Number.isFinite(value) || value <= 0) return total
      return total + Math.floor(value)
    }, 0)
    return completedQuestions >= targetQuestions
  }

  const plannedMinutes = Math.max(0, parseTimeToMinutes(item.endTime) - parseTimeToMinutes(item.startTime))
  if (plannedMinutes <= 0) return matchedRecords.length > 0

  const completedMinutes = matchedRecords.reduce((total, record) => {
    const value = Number(record.duration_minutes ?? 0)
    if (!Number.isFinite(value) || value <= 0) return total
    return total + Math.floor(value)
  }, 0)

  return completedMinutes >= plannedMinutes
}


const normalizeColor = (value?: string | null) => (value ?? "").trim().toLowerCase()

const getNextPlanColor = (usedColors: string[]) => {
  const used = new Set(usedColors.map(normalizeColor).filter(Boolean))
  const available = planColorValues.find((color) => !used.has(normalizeColor(color)))
  return available ?? planColorValues[0]
}

const planMatchesContext = (
  entry: Pick<CronogramaPlanListEntry, "contest_id" | "career_id">,
  contestId: string | null,
  careerId: string | null,
) => {
  if (contestId && (entry.contest_id ?? null) !== contestId) return false
  if (careerId && (entry.career_id ?? null) !== careerId) return false
  return true
}

const resolvePreferredPlanId = (
  plans: CronogramaPlanListEntry[],
  contestId: string | null,
  careerId: string | null,
  defaultPlan?: Pick<CronogramaPlan, "id" | "contest_id"> | null,
) => {
  if (defaultPlan?.id && (!contestId || (defaultPlan.contest_id ?? null) === contestId)) {
    return defaultPlan.id
  }

  const activeContextPlan = plans.find(
    (entry) => Boolean(entry.id) && Boolean(entry.is_active) && planMatchesContext(entry, contestId, careerId),
  )
  if (activeContextPlan?.id) return activeContextPlan.id

  const matchedPlan = matchPlanByContext(plans, contestId, careerId, {
    strictContest: Boolean(contestId),
  })
  if (matchedPlan?.id) return matchedPlan.id

  const activePlan = plans.find((entry) => Boolean(entry.id) && Boolean(entry.is_active))
  if (activePlan?.id) return activePlan.id

  return plans.find((entry) => Boolean(entry.id))?.id ?? defaultPlan?.id ?? null
}

const matchPlanByContext = (
  plans: CronogramaPlanListEntry[],
  contestId: string | null,
  careerId: string | null,
  options?: { strictContest?: boolean },
) => {
  if (!plans.length) return null
  if (contestId && careerId) {
    const strongMatch = plans.find((entry) => entry.contest_id === contestId && entry.career_id === careerId)
    if (strongMatch) return strongMatch
  }
  if (contestId) {
    const byContest = plans.find((entry) => entry.contest_id === contestId)
    if (byContest) return byContest
    if (options?.strictContest) return null
  }
  if (careerId) {
    const byCareer = plans.find((entry) => entry.career_id === careerId)
    if (byCareer) return byCareer
  }
  return plans.length === 1 ? plans[0] : null
}

const formatQuestionTarget = (value?: number | null) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return "Meta de questões"
  const rounded = Math.max(1, Math.floor(parsed))
  return `${rounded} ${rounded === 1 ? "questão" : "questões"}`
}

const buildMonthGrid = (anchor: Date) => {
  const firstDay = startOfMonth(anchor)
  const firstWeekday = firstDay.getDay()
  const month = firstDay.getMonth()
  const year = firstDay.getFullYear()
  const monthLength = new Date(year, month + 1, 0).getDate()
  const prevMonthLength = new Date(year, month, 0).getDate()
  const today = new Date()

  const cells: CalendarCell[] = []

  for (let index = firstWeekday - 1; index >= 0; index -= 1) {
    const dayNumber = prevMonthLength - index
    const date = new Date(year, month - 1, dayNumber)
    cells.push({
      key: `${date.toISOString()}-prev`,
      date,
      dayNumber,
      inMonth: false,
      isToday: false,
    })
  }

  for (let dayNumber = 1; dayNumber <= monthLength; dayNumber += 1) {
    const date = new Date(year, month, dayNumber)
    const isToday =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    cells.push({
      key: `${date.toISOString()}-current`,
      date,
      dayNumber,
      inMonth: true,
      isToday,
    })
  }

  while (cells.length < 42) {
    const dayNumber = cells.length - (firstWeekday + monthLength) + 1
    const date = new Date(year, month + 1, dayNumber)
    cells.push({
      key: `${date.toISOString()}-next`,
      date,
      dayNumber,
      inMonth: false,
      isToday: false,
    })
  }

  return cells
}

const toneClassMap = {
  blue:
    "border border-[color:var(--color-info-border)] bg-[color:var(--color-info-bg)] text-[color:var(--color-info-text)]",
  pink:
    "border border-[color:var(--color-accent-border)] bg-[color:var(--color-accent-bg)] text-[color:var(--color-accent-text)]",
  yellow:
    "border border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] text-[color:var(--color-warning-text)]",
} as const

const scheduleTypeLabelMap: Record<string, string> = {
  teoria: "Teoria",
  questoes: "Resolução de questões",
  revisao: "Revisão",
  simulado: "Simulado",
  resumo: "Resumo",
  estudo: "Meta de estudo",
  horarios: "Tempo de estudo",
  provas: "Meta de provas",
}

const normalizeRecordType = (value?: string | null, allowLivre = false) => {
  const normalized = (value ?? "").trim().toLowerCase()
  if (normalized === "questoes") return "questoes"
  if (normalized === "simulado" || normalized === "provas") return "simulado"
  if (normalized === "revisao" || normalized === "revisoes") return "revisao"
  if (normalized === "resumo") return "resumo"
  if (normalized === "teoria" || normalized === "estudo" || normalized === "horarios") return "teoria"
  if (normalized === "livre") return allowLivre ? "livre" : "teoria"
  return "teoria"
}

const formatActivityTime = (value?: string | null) => {
  if (!value) return "--:--"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "--:--"
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date)
}

const normalizeActivityText = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()

const isAutomaticSessionTitle = (value?: string | null) => {
  const normalized = normalizeActivityText(value)
  if (!normalized) return false
  return (
    normalized.includes("sessao de questoes concluida automaticamente") ||
    normalized.includes("simulado concluido automaticamente")
  )
}

const getActivitySubject = (record: HomeDashboardRefreshRecord) => {
  const normalizedSubject = record.subject?.trim()
  if (normalizedSubject && !isAutomaticSessionTitle(normalizedSubject)) return normalizedSubject
  const normalizedTitle = record.title?.trim()
  if (!normalizedTitle) return null

  // Avoid exposing internal auto-session technical titles in the activity feed.
  if (isAutomaticSessionTitle(normalizedTitle)) return null

  return normalizedTitle
}

const buildActivityText = (record: HomeDashboardRefreshRecord): Pick<ActivityItem, "title" | "subtitle"> => {
  const activityWhat = record.activity?.what?.trim()
  const activityWhere = record.activity?.where?.trim()
  if (activityWhat && activityWhere) {
    return { title: activityWhat, subtitle: activityWhere }
  }
  if (activityWhat) return { title: activityWhat }

  if (
    (record.notes ?? "").startsWith(AUTO_SESSION_RECORD_NOTE_PREFIX) ||
    isAutomaticSessionTitle(record.title) ||
    isAutomaticSessionTitle(record.subject)
  ) {
    return { title: "Meta concluida" }
  }

  const normalizedType = normalizeRecordType(record.type, true)
  const subject = getActivitySubject(record)
  if (normalizedType === "questoes") {
    return subject ? { title: "Resolveu questões", subtitle: subject } : { title: "Resolveu questões" }
  }
  if (normalizedType === "simulado") {
    return subject ? { title: "Concluiu simulado", subtitle: subject } : { title: "Concluiu simulado" }
  }
  if (normalizedType === "revisao") {
    return subject ? { title: "Registrou revisao", subtitle: subject } : { title: "Registrou revisao" }
  }
  if (normalizedType === "livre") {
    return subject ? { title: "Registrou cronograma", subtitle: subject } : { title: "Registrou cronograma" }
  }
  return subject ? { title: "Registrou estudo", subtitle: subject } : { title: "Registrou estudo" }
}

const getActivityTone = (record: HomeDashboardRefreshRecord): ActivityItem["iconTone"] => {
  const normalizedType = normalizeRecordType(record.type, true)
  if (normalizedType === "questoes") return "blue"
  if (normalizedType === "revisao") return "pink"
  if (normalizedType === "simulado") return "indigo"
  return "yellow"
}

const getActivityIcon = (record: HomeDashboardRefreshRecord): ActivityItem["icon"] => {
  const normalizedType = normalizeRecordType(record.type, true)
  if (normalizedType === "questoes") return "question"
  if (normalizedType === "livre") return "cronograma"
  return "study"
}

const getActivitySubtitleIcon = (
  record: HomeDashboardRefreshRecord,
  subtitle?: string,
): ActivitySubtitleIcon | undefined => {
  if (!subtitle) return undefined

  const normalizedSourceLabel = normalizeActivityText(record.activity?.source_label)
  if (normalizedSourceLabel.includes("simulado")) return "simulado"
  if (
    normalizedSourceLabel.includes("prova") ||
    normalizedSourceLabel.includes("sessao de questoes")
  ) {
    return "prova"
  }
  if (normalizedSourceLabel.includes("agenda")) return "agenda"
  if (normalizedSourceLabel.includes("home")) return "home"
  if (normalizedSourceLabel.includes("manual")) return "manual"

  const normalizedType = normalizeRecordType(record.type, true)
  if (normalizedType === "simulado") return "simulado"
  if (normalizedType === "questoes") return "prova"
  return "context"
}

const mapRecordToActivity = (record: HomeDashboardRefreshRecord): ActivityItem => {
  const activityWhen = record.activity?.when ?? record.ended_at ?? record.started_at
  const activityText = buildActivityText(record)
  return {
    id: record.id,
    iconTone: getActivityTone(record),
    icon: getActivityIcon(record),
    title: activityText.title,
    subtitle: activityText.subtitle,
    subtitleIcon: getActivitySubtitleIcon(record, activityText.subtitle),
    time: formatActivityTime(activityWhen),
    startedAt: activityWhen,
  }
}

const mapRecordsToActivities = (records: HomeDashboardRefreshRecord[]) =>
  records
    .slice()
    .sort((left, right) => {
      const leftWhen = left.activity?.when ?? left.ended_at ?? left.started_at
      const rightWhen = right.activity?.when ?? right.ended_at ?? right.started_at
      const leftDate = new Date(leftWhen).getTime()
      const rightDate = new Date(rightWhen).getTime()
      const safeLeft = Number.isFinite(leftDate) ? leftDate : 0
      const safeRight = Number.isFinite(rightDate) ? rightDate : 0
      return safeRight - safeLeft
    })
    .map(mapRecordToActivity)

const sortActivitiesByMostRecent = (activities: ActivityItem[]) =>
  activities.slice().sort((left, right) => {
    const leftDate = new Date(left.startedAt).getTime()
    const rightDate = new Date(right.startedAt).getTime()
    const safeLeft = Number.isFinite(leftDate) ? leftDate : 0
    const safeRight = Number.isFinite(rightDate) ? rightDate : 0
    return safeRight - safeLeft
  })

const selectRecentActivities = (recordActivities: ActivityItem[]) =>
  sortActivitiesByMostRecent(recordActivities).slice(0, RECENT_ACTIVITY_LIMIT)

const activityToneClassMap = {
  blue: "bg-[color:var(--brand-blue)]",
  pink: "bg-[color:var(--brand-purple-vibrant)]",
  yellow: "bg-[color:var(--color-warning-border)]",
  indigo: "bg-[color:var(--brand-blue-dark)]",
} as const

const renderActivityIcon = (icon: ActivityItem["icon"]) => {
  if (icon === "question") return <CheckCircle2 className="h-4 w-4 text-white" />
  if (icon === "cronograma") return <CalendarClock className="h-4 w-4 text-white" />
  return <NotebookText className="h-4 w-4 text-white" />
}

const renderActivitySubtitleIcon = (icon?: ActivitySubtitleIcon) => {
  if (!icon) return null
  if (icon === "prova") return <Target className="h-3 w-3 shrink-0 text-muted" />
  if (icon === "simulado") return <NotebookText className="h-3 w-3 shrink-0 text-muted" />
  if (icon === "agenda") return <CalendarClock className="h-3 w-3 shrink-0 text-muted" />
  if (icon === "home") return <CalendarClock className="h-3 w-3 shrink-0 text-muted" />
  return <NotebookText className="h-3 w-3 shrink-0 text-muted" />
}

export function HomeRightPanel() {
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()))
  const [profile] = useState<StoredUser | null>(() => parseStoredUser())
  const [isTabletPanelOpen, setIsTabletPanelOpen] = useState(false)
  const [homeActiveContestId, setHomeActiveContestId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    const storedHomeContestId = window.localStorage.getItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)
    const normalized = (storedHomeContestId ?? "").trim()
    return normalized || null
  })
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([])
  const [scheduleLoading, setScheduleLoading] = useState(true)
  const [scheduleVisibleCount, setScheduleVisibleCount] = useState(SCHEDULE_PAGE_SIZE)
  const [schedulePlanId, setSchedulePlanId] = useState<string | null>(null)
  const [completingScheduleId, setCompletingScheduleId] = useState<string | null>(null)
  const [completedScheduleIds, setCompletedScheduleIds] = useState<string[]>([])
  const [recentActivities, setRecentActivities] = useState<ActivityItem[]>([])
  const [recentActivitiesLoading, setRecentActivitiesLoading] = useState(true)
  const [calendarStudyDaysByMonth, setCalendarStudyDaysByMonth] = useState<Record<string, string[]>>(() =>
    readCalendarStudyCache(),
  )
  const [calendarLoadingMonthKey, setCalendarLoadingMonthKey] = useState<string | null>(null)
  const calendarRequestsInFlightRef = useRef<Set<string>>(new Set())
  const scheduleItemsRef = useRef<ScheduleItem[]>(scheduleItems)

  useEffect(() => {
    if (!isTabletPanelOpen || typeof window === "undefined") return

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsTabletPanelOpen(false)
      }
    }

    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [isTabletPanelOpen])

  useEffect(() => {
    if (typeof window === "undefined") return

    const closeOutsideTabletRange = () => {
      const isTabletRange = window.innerWidth >= 768 && window.innerWidth < 1280
      if (!isTabletRange) {
        setIsTabletPanelOpen(false)
      }
    }

    closeOutsideTabletRange()
    window.addEventListener("resize", closeOutsideTabletRange)
    return () => {
      window.removeEventListener("resize", closeOutsideTabletRange)
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return

    const handleContestChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ contestId?: string | null }>
      const nextContestId = customEvent.detail?.contestId ?? null
      setHomeActiveContestId(nextContestId)
    }

    const syncFromStorage = () => {
      const storedHomeContestId = window.localStorage.getItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)
      const normalized = (storedHomeContestId ?? "").trim()
      setHomeActiveContestId(normalized || null)
    }

    window.addEventListener(HOME_ACTIVE_CONTEST_EVENT, handleContestChange as EventListener)
    window.addEventListener("storage", syncFromStorage)
    return () => {
      window.removeEventListener(HOME_ACTIVE_CONTEST_EVENT, handleContestChange as EventListener)
      window.removeEventListener("storage", syncFromStorage)
    }
  }, [])

  // Listener do evento despachado por page.tsx com a lista de agenda já computada
  useEffect(() => {
    if (typeof window === "undefined") return

    const resolveTone = (type: string): ScheduleItem["dateTone"] => {
      if (type === "revisao" || type === "provas") return "pink"
      if (type === "questoes" || type === "simulado") return "yellow"
      return "blue"
    }

    type AgendaEventItem = {
      id: string
      title: string
      subject: string
      type: string
      startTime: string
      endTime: string
      duration: number
      time: string
      targetQuestions: number | null
      contestId: string | null
      planId?: string | null
      completionKey?: string | null
      dateKey: string
      dateLabel: string
      status: "completed" | "in-progress" | "pending"
    }

    type AgendaDetail = {
      loading: boolean
      planId: string | null
      items: AgendaEventItem[]
    }

    const applyDetail = (detail: AgendaDetail) => {
      setScheduleLoading(detail.loading)
      setSchedulePlanId(detail.planId ?? null)

      const nextItems: ScheduleItem[] = detail.items.map((item) => ({
        id: item.id,
        dateLabel: item.dateLabel,
        dateTone: resolveTone(item.type),
        title: item.title,
        category: scheduleTypeLabelMap[normalizeRecordType(item.type)] ?? "Planejamento",
        time:
          normalizeRecordType(item.type) === "questoes"
            ? formatQuestionTarget(item.targetQuestions)
            : item.startTime && item.endTime
              ? `${item.startTime} - ${item.endTime}`
              : "Horário flexível",
        durationMinutes: item.duration,
        type: item.type,
        subject: item.subject ?? null,
        label: item.title,
        startTime: item.startTime || "",
        endTime: item.endTime || "",
        dateKey: item.dateKey,
        targetQuestions: item.targetQuestions ?? null,
        planId: item.planId ?? null,
        completionKey: item.completionKey ?? null,
      }))

      setScheduleItems(nextItems)
      setCompletedScheduleIds(
        detail.items.filter((i) => i.status === "completed").map((i) => i.id),
      )
    }

    // Lê dado já armazenado para o caso de page.tsx ter despachado antes do listener estar pronto
    const preloaded = (window as Window & { __homeAgendaData?: AgendaDetail }).__homeAgendaData
    if (preloaded) applyDetail(preloaded)

    const handle = (event: Event) => {
      const detail = (event as CustomEvent<AgendaDetail>).detail
      if (detail) applyDetail(detail)
    }

    window.addEventListener(HOME_AGENDA_DATA_EVENT, handle as EventListener)
    return () => window.removeEventListener(HOME_AGENDA_DATA_EVENT, handle as EventListener)
  }, [])

  // Fetch de atividades recentes (seção "Metas concluídas") — independente da agenda
  useEffect(() => {
    let cancelled = false

    const loadRecentActivities = async () => {
      if (!schedulePlanId) {
        setRecentActivities([])
        setRecentActivitiesLoading(false)
        return
      }

      setRecentActivitiesLoading(true)
      try {
        const today = startOfDay(new Date())
        const from = formatDateInput(today)
        const to = formatDateInput(addDays(today, 1))
        const recordsResponse = await apiFetch<CronogramaRecordsResponse>(
          buildRecordsEndpoint({ from, to, view: "home", plan_id: schedulePlanId }),
          { method: "GET", cache: "no-store" },
        )
        if (!cancelled) {
          const records = Array.isArray(recordsResponse.data) ? recordsResponse.data : []
          setRecentActivities(selectRecentActivities(mapRecordsToActivities(records)))
        }
      } catch {
        if (!cancelled) {
          setRecentActivities(selectRecentActivities([]))
        }
      } finally {
        if (!cancelled) {
          setRecentActivitiesLoading(false)
        }
      }
    }

    void loadRecentActivities()
    return () => {
      cancelled = true
    }
  }, [schedulePlanId])

  useEffect(() => { scheduleItemsRef.current = scheduleItems }, [scheduleItems])

  // Re-fetch records when an external refresh event fires (e.g. session sync complete)
  useEffect(() => {
    if (typeof window === "undefined") return

    const handleDashboardRefresh = async (event: Event) => {
      const detail = (
        event as CustomEvent<{
          phase?: string
          shouldRefresh?: boolean
          source?: "goal-completion" | "session-sync"
          record?: HomeDashboardRefreshRecord
        }>
      ).detail
      if (detail?.phase !== "done" || !detail.shouldRefresh) return

      const currentItems = scheduleItemsRef.current
      if (!currentItems.length) return

      if (detail.source === "goal-completion" && detail.record) {
        const completedIds = currentItems
          .filter((item) => isScheduleItemCompleted(item, [detail.record as HomeDashboardRefreshRecord]))
          .map((item) => item.id)
        if (completedIds.length) {
          setCompletedScheduleIds((current) => Array.from(new Set([...current, ...completedIds])))
        }
        return
      }

      try {
        if (!schedulePlanId) return
        const today = startOfDay(new Date())
        const from = formatDateInput(today)
        const to = formatDateInput(addDays(today, 1))
        const recordsResponse = await apiFetch<CronogramaRecordsResponse>(
          buildRecordsEndpoint({ from, to, view: "home", plan_id: schedulePlanId }),
          { method: "GET", cache: "no-store" },
        )
        const records = Array.isArray(recordsResponse.data) ? recordsResponse.data : []
        const completedIds = scheduleItemsRef.current
          .filter((item) => isScheduleItemCompleted(item, records))
          .map((item) => item.id)
        setCompletedScheduleIds(completedIds)
      } catch {
        // silently fail
      }
    }

    window.addEventListener(HOME_DASHBOARD_REFRESH_EVENT, handleDashboardRefresh as EventListener)
    return () => {
      window.removeEventListener(HOME_DASHBOARD_REFRESH_EVENT, handleDashboardRefresh as EventListener)
    }
  }, [schedulePlanId])

  useEffect(() => {
    setScheduleVisibleCount(SCHEDULE_PAGE_SIZE)
  }, [scheduleItems.length])

  useEffect(() => {
    writeCalendarStudyCache(calendarStudyDaysByMonth)
  }, [calendarStudyDaysByMonth])

  const accountCreatedAt = useMemo(() => getAccountCreatedAt(profile), [profile])
  const calendarMonthCacheKey = useMemo(
    () => buildCalendarMonthCacheKey(currentMonth, schedulePlanId),
    [currentMonth, schedulePlanId],
  )
  const hasCalendarMonthCache = Object.prototype.hasOwnProperty.call(calendarStudyDaysByMonth, calendarMonthCacheKey)
  const calendarMonthStudyDays = calendarStudyDaysByMonth[calendarMonthCacheKey] ?? []
  const calendarMonthStudyDaySet = useMemo(() => new Set(calendarMonthStudyDays), [calendarMonthStudyDays])

  useEffect(() => {
    let cancelled = false

    const loadCalendarMonthRecords = async () => {
      if (!accountCreatedAt) return
      if (!schedulePlanId) {
        setCalendarStudyDaysByMonth((prev) =>
          prev[calendarMonthCacheKey]?.length ? { ...prev, [calendarMonthCacheKey]: [] } : prev,
        )
        setCalendarLoadingMonthKey((current) => (current === calendarMonthCacheKey ? null : current))
        return
      }
      if (hasCalendarMonthCache) return
      if (calendarRequestsInFlightRef.current.has(calendarMonthCacheKey)) return

      const monthStart = startOfMonth(currentMonth)
      const monthEnd = addMonths(monthStart, 1)
      const today = startOfDay(new Date())
      const todayExclusive = addDays(today, 1)
      const rangeStart = monthStart.getTime() > accountCreatedAt.getTime() ? monthStart : accountCreatedAt
      const rangeEnd = monthEnd.getTime() < todayExclusive.getTime() ? monthEnd : todayExclusive

      if (rangeStart.getTime() >= rangeEnd.getTime()) {
        setCalendarStudyDaysByMonth((prev) => ({ ...prev, [calendarMonthCacheKey]: [] }))
        return
      }

      calendarRequestsInFlightRef.current.add(calendarMonthCacheKey)
      setCalendarLoadingMonthKey(calendarMonthCacheKey)
      try {
        const from = formatDateInput(rangeStart)
        const to = formatDateInput(rangeEnd)
        const response = await apiFetch<CronogramaRecordsResponse>(
          buildRecordsEndpoint({
            from,
            to,
            view: "days",
            types: "questoes,teoria",
            plan_id: schedulePlanId,
          }),
          {
            method: "GET",
            cache: "no-store",
          },
        )

        if (cancelled) return

        const dayKeys = new Set<string>()
        if (Array.isArray(response.days)) {
          response.days.forEach((day) => {
            if (typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
              dayKeys.add(day)
            }
          })
        } else {
          // Backward compatibility with old API payload.
          const records = Array.isArray(response.data) ? response.data : []
          records.forEach((record) => {
            const normalizedType = normalizeRecordType(record.type, true)
            if (normalizedType !== "questoes" && normalizedType !== "teoria") return
            const dateKey = getRecordDateKey(record.started_at)
            if (dateKey) dayKeys.add(dateKey)
          })
        }

        setCalendarStudyDaysByMonth((prev) => ({
          ...prev,
          [calendarMonthCacheKey]: Array.from(dayKeys),
        }))
      } catch {
        if (cancelled) return
        setCalendarStudyDaysByMonth((prev) => ({ ...prev, [calendarMonthCacheKey]: [] }))
      } finally {
        calendarRequestsInFlightRef.current.delete(calendarMonthCacheKey)
        if (!cancelled) {
          setCalendarLoadingMonthKey((current) => (current === calendarMonthCacheKey ? null : current))
        }
      }
    }

    void loadCalendarMonthRecords()
    return () => {
      cancelled = true
    }
  }, [
    accountCreatedAt,
    calendarMonthCacheKey,
    currentMonth,
    hasCalendarMonthCache,
    schedulePlanId,
  ])

  const visibleScheduleItems = useMemo(
    () => scheduleItems.slice(0, scheduleVisibleCount),
    [scheduleItems, scheduleVisibleCount],
  )
  const hasMoreScheduleItems = scheduleVisibleCount < scheduleItems.length
  const handleScheduleScroll = (event: UIEvent<HTMLDivElement>) => {
    if (!hasMoreScheduleItems) return
    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining > SCHEDULE_SCROLL_THRESHOLD) return
    setScheduleVisibleCount((current) => Math.min(scheduleItems.length, current + SCHEDULE_PAGE_SIZE))
  }

  const ensureSchedulePlanId = async () => {
    const normalizeId = (value?: string | null) => {
      const normalized = (value ?? "").trim()
      return normalized || null
    }

    const contestId = normalizeId(homeActiveContestId)
    const careerId = null

    const plansResponse = await apiFetch<CronogramaPlansResponse>("/cronograma/plans", {
      method: "GET",
      cache: "no-store",
    })
    const plans = Array.isArray(plansResponse.plans) ? plansResponse.plans : []

    const cachedPlan = schedulePlanId ? plans.find((entry) => entry.id === schedulePlanId) : null
    const cachedMatchesContest = !contestId || (cachedPlan?.contest_id ?? null) === contestId
    const cachedMatchesCareer = !careerId || (cachedPlan?.career_id ?? null) === careerId

    if (cachedPlan?.id && cachedMatchesContest && cachedMatchesCareer) {
      return cachedPlan.id
    }

      const matchedPlanId = resolvePreferredPlanId(plans, contestId, careerId)
      if (matchedPlanId) {
        setSchedulePlanId(matchedPlanId)
        return matchedPlanId
      }

    const response = await apiFetch<CronogramaResponse>("/cronograma", {
      method: "POST",
      body: JSON.stringify({
        name: "Meu cronograma",
        timezone: "America/Sao_Paulo",
        weekly_goal_minutes: 1200,
        cycle: "daily",
        cycle_days: [1, 2, 3, 4, 5],
        color: getNextPlanColor(plans.map((entry) => entry.color ?? "")),
        career_id: careerId ?? undefined,
        contest_id: contestId ?? undefined,
      }),
    })
    const createdPlanId = response.plan?.id ?? null
    if (createdPlanId) {
      setSchedulePlanId(createdPlanId)
    }
    return createdPlanId
  }

  const handleQuickCompleteSchedule = async (item: ScheduleItem) => {
    if (completingScheduleId === item.id) return
    if (completedScheduleIds.includes(item.id)) return

    const normalizedType = normalizeRecordType(item.type, true)
    const isQuestionRecord = normalizedType === "questoes"
    const fallbackStart = "07:30"
    const fallbackEnd = "09:00"
    const preferredStart = item.startTime || fallbackStart
    const preferredEnd = item.endTime || fallbackEnd
    let startedAt = new Date(`${item.dateKey}T${preferredStart}:00`)
    let endedAt = new Date(`${item.dateKey}T${preferredEnd}:00`)

    if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime()) || endedAt <= startedAt) {
      startedAt = new Date(`${item.dateKey}T${fallbackStart}:00`)
      endedAt = new Date(`${item.dateKey}T${fallbackEnd}:00`)
    }

    if (isQuestionRecord) {
      if (!Number.isFinite(startedAt.getTime())) {
        startedAt = new Date()
      }
      endedAt = new Date(startedAt.getTime())
    }

    const shouldTrackQuestions = item.type === "questoes" || item.targetQuestions != null
    const questionsCount = shouldTrackQuestions
      ? Math.max(1, Number.isFinite(Number(item.targetQuestions)) ? Number(item.targetQuestions) : 1)
      : undefined

    setCompletingScheduleId(item.id)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
          detail: { phase: "start" as const, source: "goal-completion" as const },
        }),
      )
    }
    try {
      const planId = item.planId?.trim() || await ensureSchedulePlanId()
      if (!planId) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
              detail: { phase: "done" as const, shouldRefresh: false, source: "goal-completion" as const },
            }),
          )
        }
        toast.error("Cronograma não encontrado para registrar a conclusão.")
        return
      }
      const createdRecord = await apiFetch<HomeDashboardRefreshRecord>("/cronograma/records", {
        method: "POST",
        body: JSON.stringify({
          plan_id: planId,
          title: item.label.trim() || item.title,
          type: normalizedType,
          subject: item.subject?.trim() || item.title,
          questions_count: questionsCount,
          started_at: startedAt.toISOString(),
          ended_at: endedAt.toISOString(),
          completion_key: item.completionKey ?? undefined,
          notes: "Meta concluída via Minha agenda.",
        }),
      })
      setCompletedScheduleIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]))
      const createdActivity = mapRecordToActivity(createdRecord)
      setRecentActivities((prev) => {
        const previousRecordActivities = prev.filter((activity) => activity.id !== createdActivity.id)
        return selectRecentActivities([createdActivity, ...previousRecordActivities])
      })
      const createdRecordType = normalizeRecordType(createdRecord.type, true)
      if (createdRecordType === "questoes" || createdRecordType === "teoria") {
        const createdRecordDate = new Date(createdRecord.started_at)
        const createdRecordDateKey = getRecordDateKey(createdRecord.started_at)
        if (createdRecordDateKey && Number.isFinite(createdRecordDate.getTime())) {
          const monthCacheKey = buildCalendarMonthCacheKey(createdRecordDate, schedulePlanId)
          setCalendarStudyDaysByMonth((prev) => {
            const currentMonthDays = prev[monthCacheKey]
            if (!currentMonthDays || currentMonthDays.includes(createdRecordDateKey)) return prev
            return {
              ...prev,
              [monthCacheKey]: [...currentMonthDays, createdRecordDateKey],
            }
          })
        }
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
            detail: {
              phase: "done" as const,
              shouldRefresh: true,
              source: "goal-completion" as const,
              planId,
              contestId: homeActiveContestId ?? null,
              record: createdRecord,
            },
          }),
        )
      }
      toast.success("Meta concluída.")
    } catch {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
            detail: { phase: "done" as const, shouldRefresh: false, source: "goal-completion" as const },
          }),
        )
      }
      toast.error("Não foi possível concluir esta meta.")
    } finally {
      setCompletingScheduleId(null)
    }
  }

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("pt-BR", {
        month: "long",
        year: "numeric",
      }).format(currentMonth),
    [currentMonth],
  )

  const monthCells = useMemo(() => buildMonthGrid(currentMonth), [currentMonth])
  const today = startOfDay(new Date())
  const canPaintCalendarStatus =
    accountCreatedAt !== null &&
    hasCalendarMonthCache &&
    calendarLoadingMonthKey !== calendarMonthCacheKey
  const tabletPanelStateClass = isTabletPanelOpen
    ? "md:pointer-events-auto md:translate-x-0"
    : "md:pointer-events-none md:translate-x-full"
  const tabletToggleLabel = isTabletPanelOpen ? "Ocultar" : "Painel"
  const tabletToggleAriaLabel = isTabletPanelOpen
    ? "Ocultar painel de perfil e agenda"
    : "Mostrar painel de perfil e agenda"

  return (
    <>
      <button
        type="button"
        aria-label={tabletToggleAriaLabel}
        aria-expanded={isTabletPanelOpen}
        aria-controls="home-right-panel"
        title={tabletToggleAriaLabel}
        onClick={() => setIsTabletPanelOpen((prev) => !prev)}
        className={[
          "fixed top-[calc(var(--app-header-height)+12px)] z-[1200] hidden items-center gap-2 rounded-l-2xl border border-r-0 border-border bg-surface/95 pl-3 pr-2 py-2 text-ui font-semibold text-text shadow-lg backdrop-blur-sm transition-[right,background-color,box-shadow] duration-200 hover:bg-[color:var(--ds-surface-2)] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue md:inline-flex xl:hidden",
          isTabletPanelOpen ? "right-[360px]" : "right-0",
        ].join(" ")}
      >
        {isTabletPanelOpen ? <ChevronRight className="h-4 w-4" /> : <Settings className="h-4 w-4" />}
        <span>{tabletToggleLabel}</span>
      </button>

      {isTabletPanelOpen ? (
        <button
          type="button"
          aria-label="Fechar painel lateral"
          onClick={() => setIsTabletPanelOpen(false)}
          className="fixed inset-0 z-[1185] hidden bg-black/35 md:block xl:hidden"
        />
      ) : null}

      <aside
        id="home-right-panel"
        className={[
          "scrollbar-hidden fixed bottom-0 right-0 top-[var(--app-header-height)] z-[1190] hidden w-[360px] flex-col gap-6 overflow-x-hidden overflow-y-scroll border-l border-border bg-surface p-6 transition-transform duration-300 md:flex",
          tabletPanelStateClass,
          "xl:pointer-events-auto xl:translate-x-0",
        ].join(" ")}
      >
      <section className="rounded-xl bg-[color:var(--ds-surface-2)] p-4">
        <div className="flex items-center justify-between rounded-md bg-surface p-2">
          <button
            type="button"
            className="flex h-[30px] w-[30px] items-center justify-center rounded bg-[color:var(--ds-surface-2)] text-text"
            onClick={() => setCurrentMonth((prev) => addMonths(prev, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-base font-medium text-text">{monthLabel}</div>
          <button
            type="button"
            className="flex h-[30px] w-[30px] items-center justify-center rounded bg-[color:var(--ds-surface-2)] text-text"
            onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-y-3 text-center text-xs text-muted">
          {DAYS_LABEL.map((day) => (
            <span key={`day-${day}`}>{day}</span>
          ))}
          {monthCells.map((cell) => {
            const cellDate = startOfDay(cell.date)
            const cellDateKey = formatDateInput(cellDate)
            const isInTrackedRange =
              cell.inMonth &&
              accountCreatedAt !== null &&
              cellDate.getTime() >= accountCreatedAt.getTime() &&
              cellDate.getTime() <= today.getTime()
            const hasStudyRecord = isInTrackedRange && calendarMonthStudyDaySet.has(cellDateKey)
            const showStudyStatus = canPaintCalendarStatus && isInTrackedRange

            return (
              <span
                key={cell.key}
                className={[
                  "mx-auto flex h-7 w-7 items-center justify-center rounded text-sm",
                  cell.inMonth ? "text-text" : "text-muted",
                  showStudyStatus
                    ? hasStudyRecord
                      ? "border border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)]"
                      : "border border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]"
                    : "",
                  cell.isToday
                    ? showStudyStatus
                      ? "font-semibold ring-2 ring-brand-blue/60 ring-offset-1 ring-offset-[color:var(--ds-surface-2)]"
                      : "bg-brand-blue font-semibold text-white"
                    : "",
                ].join(" ")}
              >
                {cell.dayNumber}
              </span>
            )
          })}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center">
          <h3 className="text-[18px] font-semibold leading-[1.2] text-text">Minha agenda</h3>
        </div>

        {scheduleLoading ? (
          <div className="flex flex-col gap-4">
            <div className="h-24 animate-pulse rounded-xl bg-[color:var(--ds-surface-2)]" aria-hidden="true" />
            <div className="h-24 animate-pulse rounded-xl bg-[color:var(--ds-surface-2)]" aria-hidden="true" />
            <div className="h-24 animate-pulse rounded-xl bg-[color:var(--ds-surface-2)]" aria-hidden="true" />
          </div>
        ) : scheduleItems.length ? (
          <>
            <div className="max-h-[340px] overflow-y-auto pr-1" onScroll={handleScheduleScroll}>
              <div className="flex flex-col gap-4">
                {visibleScheduleItems.map((item) => (
                  <article key={item.id} className="rounded-xl bg-[color:var(--ds-surface-2)] p-4">
                    <div className="inline-flex rounded px-2 py-0.5 text-xs font-medium text-text">
                      <span className={`rounded px-2 py-0.5 ${toneClassMap[item.dateTone]}`}>{item.dateLabel}</span>
                    </div>
                    <h4 className="mt-2 break-words text-sm font-medium leading-[1.4] text-text [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [overflow-wrap:anywhere] overflow-hidden">
                      {item.title}
                    </h4>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="max-w-full font-semibold text-muted">{item.category}</span>
                      <span className="h-1 w-1 rounded-full bg-border" />
                      {normalizeRecordType(item.type, true) === "questoes" ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-muted">
                          <Target className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{item.time}</span>
                        </span>
                      ) : (
                        <>
                          <span>{item.time}</span>
                          {item.durationMinutes > 0 ? (
                            <>
                              <span className="h-1 w-1 rounded-full bg-border" />
                              <span>{formatMinutes(item.durationMinutes)}</span>
                            </>
                          ) : null}
                        </>
                      )}
                    </div>
                    <div className="mt-3">
                      <Button
                        size="sm"
                        onClick={() => void handleQuickCompleteSchedule(item)}
                        disabled={completingScheduleId === item.id || completedScheduleIds.includes(item.id)}
                        className={`h-9 w-full rounded-lg px-3 text-xs font-semibold ${
                          completedScheduleIds.includes(item.id)
                            ? "border border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] !text-[color:var(--color-success-text)] hover:bg-[color:var(--color-success-bg)] disabled:!opacity-100"
                            : "bg-[color:var(--color-success-border)] text-white hover:bg-[color:var(--color-success-border)]/90"
                        }`}
                      >
                        <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                        {completingScheduleId === item.id
                          ? "Lançando..."
                          : completedScheduleIds.includes(item.id)
                            ? "Concluído"
                            : "Concluir meta"}
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </div>

          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-sm text-muted">
            Sem tarefas para hoje.
          </div>
        )}
      </section>

      <section className="flex flex-1 flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[18px] font-semibold leading-[1.2] text-text">Metas concluídas</h3>
        </div>

        <div className="rounded-xl bg-[color:var(--ds-surface-2)] px-4 py-[18px]">
          <div className="text-base font-medium text-text">Hoje</div>
          <div className="mt-4 flex flex-col">
            {recentActivitiesLoading ? (
              <>
                <div className="flex gap-3 pb-4">
                  <div className="flex w-10 flex-col items-center">
                    <span className="h-10 w-10 animate-pulse rounded-full bg-border" />
                    <span className="mt-1 h-7 w-px bg-border" />
                  </div>
                  <div className="flex-1 pt-1">
                    <div className="h-4 w-full max-w-[210px] animate-pulse rounded bg-border" />
                    <div className="mt-2 h-3 w-16 animate-pulse rounded bg-border" />
                  </div>
                </div>
                <div className="flex gap-3 pb-4">
                  <div className="flex w-10 flex-col items-center">
                    <span className="h-10 w-10 animate-pulse rounded-full bg-border" />
                    <span className="mt-1 h-7 w-px bg-border" />
                  </div>
                  <div className="flex-1 pt-1">
                    <div className="h-4 w-full max-w-[210px] animate-pulse rounded bg-border" />
                    <div className="mt-2 h-3 w-16 animate-pulse rounded bg-border" />
                  </div>
                </div>
              </>
            ) : recentActivities.length ? (
              recentActivities.map((activity, index) => (
                <div key={activity.id} className="flex gap-3 pb-4">
                  <div className="flex w-10 flex-col items-center">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-full ${activityToneClassMap[activity.iconTone]}`}
                    >
                      {renderActivityIcon(activity.icon)}
                    </span>
                    {index < recentActivities.length - 1 ? (
                      <span className="mt-1 h-7 w-px bg-border" />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-1 items-start justify-between gap-3 pt-1">
                    <div className="min-w-0 flex-1">
                      <p className="min-w-0 text-sm font-semibold leading-[1.35] text-text [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                        {activity.title}
                      </p>
                      {activity.subtitle ? (
                        <p className="mt-1 min-w-0 text-xs leading-[1.35] text-muted [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                          <span className="inline-flex items-center gap-1.5">
                            {renderActivitySubtitleIcon(activity.subtitleIcon)}
                            <span>{activity.subtitle}</span>
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-xs font-medium text-muted">{activity.time}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted">Sem metas concluídas hoje.</p>
            )}
          </div>
        </div>
      </section>

      <div className="flex items-center gap-6 text-xs text-muted">
        <span>Política de privacidade</span>
        <span>Termos</span>
        <span>Contato</span>
      </div>
      </aside>
    </>
  )
}
