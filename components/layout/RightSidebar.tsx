"use client"

import Link from "next/link"
import type { ComponentType } from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ComingSoon } from "@/components/ui/coming-soon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Briefcase,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Hourglass,
  Info,
  Medal,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCcw,
  RotateCcw,
  Sparkles,
  Settings,
  Maximize2,
  Timer,
  Trophy,
  X,
  ToolCase,
} from "lucide-react"
import { cn } from "@/lib/cn"
import { getAchievementIconGlyph } from "@/lib/achievement-icons"
import { ApiError, apiFetch } from "@/lib/http"
import { fetchHomeStudyPlans } from "@/lib/study-plans"

type PanelId =
  | "subjects"
  | "tips"
  | "achievements"
  | "review"
  | "cronograma"
  | "ranking"
  | "pomodoro"

type SidebarItem = {
  id: PanelId
  icon: ComponentType<{ className?: string }>
  label: string
  comingSoon?: boolean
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
  is_optional?: boolean
  duration_minutes?: number
}

type CronogramaPlan = {
  id: string
  name: string
  timezone: string
  weekly_goal_minutes: number
  cycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  cycle_days: number[]
  is_active: boolean
  updated_at: string
  color?: string | null
  career_id?: string | null
  contest_id?: string | null
}



type StudyPlanGoal = {
  id: string
  type: string
  cycle: string
  target?: string | null
  start_time: string
  end_time: string
  cycle_days?: number[] | null
}

type StudyPlanSession = {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  minutes: number
  order: number
  subject_id: string
  subject_name: string
  questions_target: number
}

type StudyPlanSubject = {
  id: string
  name: string
  color?: string | null
  goals: StudyPlanGoal[]
}

type StudyPlanEntry = {
  id: string
  name: string
  updated_at: string
  subjects: StudyPlanSubject[]
  sessions?: StudyPlanSession[]
  career_id?: string | null
  contest_id?: string | null
}

type StudyPlansResponse = {
  data: StudyPlanEntry[]
}

type CronogramaPlansResponse = {
  plans: Array<{
    id: string
    contest_id?: string | null
    career_id?: string | null
  }>
}

type CronogramaContestOption = {
  id: string
  label: string
}

type CronogramaSummary = {
  weekly_goal_minutes: number
  planned_week_minutes: number
  planned_today_minutes: number
  planned_today_items: number
  days: Array<{ day_of_week: number; total_minutes: number; total_items: number }>
}

type CronogramaRecord = {
  id: string
  title: string
  type: string
  subject?: string | null
  started_at: string
  ended_at: string
  duration_minutes?: number | null
  questions_count?: number | null
  notes?: string | null
}

type CronogramaRecordsResponse = {
  data: CronogramaRecord[]
}

type TodayMetaStatus = "completed" | "in-progress" | "pending"

type TodayCronogramaItemProgress = {
  status: TodayMetaStatus
  doneValue: number
  plannedValue: number
  remainingValue: number
  unitLabel: string
}

type RankingContest = {
  id: string
  title: string
}

type RankingRow = {
  user_id: string
  name: string
  total_minutes: number
  total_questions: number
  position: number
}

type RankingResponse = {
  contest: RankingContest | null
  leaderboard: RankingRow[]
  me: RankingRow | null
  around: RankingRow[]
  total_users: number
  global: {
    me: RankingRow | null
    around: RankingRow[]
    total_users: number
  }
}

type ReviewQueueItem = {
  question_id: string
  type: string
  text: string
  difficulty: string
  queued_at: string
}

type ReviewQueueResponse = {
  data: ReviewQueueItem[]
  pagination: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
}

type SubjectStatsRow = {
  subject_id: string
  name: string
  total_questions: number
  total_correct: number
  accuracy_percent: number
}

type FocusSubjectStatsRow = {
  subject_id: string
  name: string
  focus_questions: number
  pending_review_questions: number
  recent_wrong_questions: number
  total_questions: number
  total_correct: number
  accuracy_percent: number
}

type SubjectAttentionRow = SubjectStatsRow & {
  focus_questions?: number
  pending_review_questions?: number
  recent_wrong_questions?: number
}

type SubjectAttentionStatsResponse = {
  datasets?: {
    by_subject?: SubjectStatsRow[]
    focus_by_subject?: FocusSubjectStatsRow[]
  }
}

type AchievementItem = {
  id: string
  code: string
  name: string
  tier: string
  icon_key?: string | null
  rule_type: string
  rule_value: number
  unlocked: boolean
  unlocked_at: string | null
}

type AchievementsResponse = {
  data: AchievementItem[]
}

type CronogramaResponse = {
  plan: CronogramaPlan | null
  items: CronogramaItem[]
  summary: CronogramaSummary
}

const items: SidebarItem[] = [
  { id: "subjects", icon: BookOpen, label: "Matérias" },
  { id: "achievements", icon: Trophy, label: "Conquistas" },
  { id: "review", icon: RefreshCcw, label: "Revisão de erros" },
  { id: "cronograma", icon: CalendarDays, label: "Cronograma" },
  { id: "ranking", icon: Medal, label: "Ranking" },
  { id: "pomodoro", icon: Timer, label: "Pomodoro" },
]

const headerItems = items

const comingSoonPanels = new Set<PanelId>([
  "tips",
])

const formatMinutes = (minutes: number) => {
  const clamped = Math.max(0, Math.floor(minutes))
  const hours = Math.floor(clamped / 60)
  const rest = clamped % 60
  if (hours <= 0) return `${rest}m`
  if (rest === 0) return `${hours}h`
  return `${hours}h${rest}m`
}

const pad2 = (value: number) => String(value).padStart(2, "0")
const formatDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const startOfDay = (date: Date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

const addDays = (date: Date, amount: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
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

const cycleMonthsMap = {
  monthly: 1,
  quarterly: 3,
  "four-monthly": 4,
  semiannual: 6,
  annual: 12,
} as const

const getTodayDow = (timezone?: string) => {
  if (!timezone) return new Date().getDay()
  try {
    const label = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(
      new Date(),
    )
    const map: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    }
    return map[label] ?? new Date().getDay()
  } catch {
    return new Date().getDay()
  }
}

const typeLabelMap: Record<string, string> = {
  teoria: "Teoria",
  questoes: "Questoes",
  revisao: "Revisao",
  simulado: "Simulado",
  resumo: "Resumo",
}

const typeAccentMap: Record<string, string> = {
  teoria: "bg-[color:var(--brand-blue)]",
  questoes: "bg-[color:var(--brand-blue-violet)]",
  revisao: "bg-[color:var(--brand-purple)]",
  simulado: "bg-[color:var(--brand-blue-dark)]",
  resumo: "bg-emerald-500",
}

const QUICK_RECORD_SEED_KEY = "cronogramaQuickRecordSeed"
const HOME_ACTIVE_CONTEST_EVENT = "qs-home-active-contest-change"
const HOME_ACTIVE_CONTEST_STORAGE_KEY = "qs-home-active-contest-id"
const CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT = "qs-cronograma-active-study-plan-change"
const CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY = "qs-cronograma-active-study-plan-id"
const CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY = "qs-cronograma-active-contest-id"
const OPEN_POMODORO_EVENT = "qs-open-pomodoro"
const LEFT_SIDEBAR_COLLAPSED_KEY = "qs-left-sidebar-collapsed"
const LEFT_SIDEBAR_COLLAPSE_EVENT = "qs-left-sidebar-collapse-change"
const CRONOGRAMA_SHORTCUT_PAGE_SIZE = 5
const CRONOGRAMA_SHORTCUT_SCROLL_THRESHOLD = 36
const POMODORO_MINIMIZED_MARGIN = 16
const POMODORO_MINIMIZED_DEFAULT_WIDTH = 248
const POMODORO_MINIMIZED_DEFAULT_HEIGHT = 84

const normalizeText = (value?: string | null) => (value ?? "").trim().toLowerCase()

const getContestOptionLabel = (contestId: string, fallbackName?: string | null) => {
  const trimmedName = (fallbackName ?? "").trim()
  if (trimmedName) return trimmedName
  const trimmedId = contestId.trim()
  if (!trimmedId) return "Sem concurso"
  const shortId = trimmedId.length > 10 ? `${trimmedId.slice(0, 8)}...` : trimmedId
  return `Concurso ${shortId}`
}

const parseTimeToMinutes = (value?: string | null) => {
  if (!value) return 0
  const [rawHours, rawMinutes] = value.split(":")
  const hours = Number(rawHours)
  const minutes = Number(rawMinutes)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return hours * 60 + minutes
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

const getQuestionsCount = (value: unknown) => {
  const parsed = Number(value ?? 0)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.floor(parsed)
}

const getTodayCronogramaItemProgress = (
  item: CronogramaItem,
  records: CronogramaRecord[],
  day: Date,
): TodayCronogramaItemProgress => {
  const itemDateKey = formatDateInput(startOfDay(day))
  const itemType = normalizeRecordType(item.type)
  const itemSubject = normalizeText((item.subject ?? item.label ?? "").trim())

  const matchedRecords = records.filter((record) => {
    const recordDateKey = formatDateInput(startOfDay(new Date(record.started_at)))
    if (recordDateKey !== itemDateKey) return false

    const recordType = normalizeRecordType(record.type)
    if (recordType !== itemType) return false

    const recordSubject = normalizeText((record.subject ?? record.title ?? "").trim())
    if (itemSubject && recordSubject && itemSubject !== recordSubject) return false

    return true
  })

  const isQuestionDrivenItem = itemType === "questoes" || getQuestionsCount(item.target_questions) > 0

  if (isQuestionDrivenItem) {
    const plannedValue = Math.max(1, getQuestionsCount(item.target_questions))
    const doneValue = matchedRecords.reduce(
      (acc, record) => acc + getQuestionsCount(record.questions_count),
      0,
    )
    return {
      status: doneValue >= plannedValue ? "completed" : doneValue > 0 ? "in-progress" : "pending",
      doneValue,
      plannedValue,
      remainingValue: Math.max(0, plannedValue - doneValue),
      unitLabel: "questoes",
    }
  }

  const explicitDuration = Number(item.duration_minutes ?? 0)
  const plannedMinutesRaw =
    Number.isFinite(explicitDuration) && explicitDuration > 0
      ? Math.floor(explicitDuration)
      : parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time)
  const plannedValue =
    plannedMinutesRaw > 0 ? plannedMinutesRaw : plannedMinutesRaw < 0 ? plannedMinutesRaw + 24 * 60 : 0

  if (plannedValue <= 0) {
    return {
      status: "completed",
      doneValue: 0,
      plannedValue: 0,
      remainingValue: 0,
      unitLabel: "min",
    }
  }

  const doneValue = matchedRecords.reduce((acc, record) => {
    const value = Number(record.duration_minutes ?? 0)
    if (!Number.isFinite(value) || value <= 0) return acc
    return acc + Math.floor(value)
  }, 0)

  return {
    status: doneValue >= plannedValue ? "completed" : doneValue > 0 ? "in-progress" : "pending",
    doneValue,
    plannedValue,
    remainingValue: Math.max(0, plannedValue - doneValue),
    unitLabel: "min",
  }
}

const buildCronogramaItemsFromSessions = (studyPlan: StudyPlanEntry): CronogramaItem[] => {
  const sessions = Array.isArray(studyPlan.sessions) ? studyPlan.sessions : []
  if (!sessions.length) return []

  const mapped: CronogramaItem[] = []
  sessions
    .slice()
    .sort((left, right) => {
      if (left.day_of_week !== right.day_of_week) return left.day_of_week - right.day_of_week
      const leftOrder = Number.isFinite(left.order) ? left.order : Number.MAX_SAFE_INTEGER
      const rightOrder = Number.isFinite(right.order) ? right.order : Number.MAX_SAFE_INTEGER
      if (leftOrder !== rightOrder) return leftOrder - rightOrder
      return left.start_time.localeCompare(right.start_time)
    })
    .forEach((session, index) => {
      const subject = session.subject_name?.trim() || "Sessão de estudo"
      const key = `${session.id}-${index}`
      mapped.push({
        id: `session-study-${key}`,
        day_of_week: session.day_of_week,
        start_time: session.start_time,
        end_time: session.end_time,
        label: subject,
        type: "teoria",
        subject,
        target_questions: null,
        is_optional: false,
        duration_minutes: Math.max(0, parseTimeToMinutes(session.end_time) - parseTimeToMinutes(session.start_time)),
      })
      if (Number(session.questions_target) > 0) {
        mapped.push({
          id: `session-questions-${key}`,
          day_of_week: session.day_of_week,
          start_time: session.start_time,
          end_time: session.end_time,
          label: `${subject} - Questões`,
          type: "questoes",
          subject,
          target_questions: Number(session.questions_target),
          is_optional: false,
          duration_minutes: Math.max(0, parseTimeToMinutes(session.end_time) - parseTimeToMinutes(session.start_time)),
        })
      }
    })

  return mapped
}

type RightSidebarProps = {
  isHome?: boolean
  variant?: "floating" | "header"
}

export function RightSidebar({ isHome = false, variant = "floating" }: RightSidebarProps) {
  const isHeaderVariant = variant === "header"
  const visibleItems = isHeaderVariant ? headerItems : items
  const [activePanel, setActivePanel] = useState<PanelId | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isLeftSidebarCollapsed, setIsLeftSidebarCollapsed] = useState(false)
  const [isPomodoroMode, setIsPomodoroMode] = useState(false)
  const [pomodoroPhase, setPomodoroPhase] = useState<"focus" | "break" | "long_break">("focus")
  const [pomodoroCycle, setPomodoroCycle] = useState(1)
  const [pomodoroRunning, setPomodoroRunning] = useState(false)
  const [isPomodoroMinimized, setIsPomodoroMinimized] = useState(false)
  const [pomodoroFloatingPosition, setPomodoroFloatingPosition] = useState({
    x: POMODORO_MINIMIZED_MARGIN,
    y: POMODORO_MINIMIZED_MARGIN,
  })
  const [isPomodoroDragging, setIsPomodoroDragging] = useState(false)
  const [pomodoroConfig, setPomodoroConfig] = useState({
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    cycles: 4,
  })
  const [pomodoroSeconds, setPomodoroSeconds] = useState(pomodoroConfig.focus * 60)
  const [isPomodoroSettingsOpen, setIsPomodoroSettingsOpen] = useState(false)
  const [cronogramaState, setCronogramaState] = useState<{
    plan: CronogramaPlan | null
    items: CronogramaItem[]
    summary: CronogramaSummary | null
    loading: boolean
    error: string | null
  }>({
    plan: null,
    items: [],
    summary: null,
    loading: false,
    error: null,
  })
  const [cronogramaRecords, setCronogramaRecords] = useState<CronogramaRecord[]>([])
  const [cronogramaRecordsLoading, setCronogramaRecordsLoading] = useState(false)
  const [homeActiveContestId, setHomeActiveContestId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    return window.localStorage.getItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)
  })
  const [cronogramaActiveStudyPlanId, setCronogramaActiveStudyPlanId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    return window.localStorage.getItem(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY)
  })
  const [cronogramaActiveContestId, setCronogramaActiveContestId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    return window.localStorage.getItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY)
  })
  const [cronogramaContestOptions, setCronogramaContestOptions] = useState<CronogramaContestOption[]>([])
  const [cronogramaVisibleCount, setCronogramaVisibleCount] = useState(CRONOGRAMA_SHORTCUT_PAGE_SIZE)
  const [rankingState, setRankingState] = useState<{
    data: RankingResponse | null
    loading: boolean
    error: string | null
  }>({
    data: null,
    loading: false,
    error: null,
  })
  const [reviewState, setReviewState] = useState<{
    items: ReviewQueueItem[]
    total: number
    loading: boolean
    error: string | null
  }>({
    items: [],
    total: 0,
    loading: false,
    error: null,
  })
  const [subjectsState, setSubjectsState] = useState<{
    items: SubjectAttentionRow[]
    loading: boolean
    error: string | null
  }>({
    items: [],
    loading: false,
    error: null,
  })
  const [achievementsState, setAchievementsState] = useState<{
    items: AchievementItem[]
    loading: boolean
    error: string | null
  }>({
    items: [],
    loading: false,
    error: null,
  })
  const [achievementsPage, setAchievementsPage] = useState(1)
  const isToolbarVisible = isHeaderVariant || isSidebarOpen
  const pomodoroMinimizedRef = useRef<HTMLDivElement | null>(null)
  const pomodoroDragStateRef = useRef<{
    pointerId: number | null
    offsetX: number
    offsetY: number
  }>({
    pointerId: null,
    offsetX: 0,
    offsetY: 0,
  })
  const pomodoroStateRef = useRef({
    phase: pomodoroPhase,
    cycle: pomodoroCycle,
    config: pomodoroConfig,
  })
  const audioRef = useRef<AudioContext | null>(null)

  function togglePanel(panelId: PanelId) {
    setActivePanel((current) => {
      const next = current === panelId ? null : panelId
      if (next === "cronograma") {
        setCronogramaState((prev) => ({
          ...prev,
          loading: true,
          error: null,
        }))
      }
      if (next === "ranking") {
        setRankingState((prev) => ({
          ...prev,
          loading: true,
          error: null,
        }))
      }
      if (next === "review") {
        setReviewState((prev) => ({
          ...prev,
          loading: true,
          error: null,
        }))
      }
      if (next === "subjects") {
        setSubjectsState((prev) => ({
          ...prev,
          loading: true,
          error: null,
        }))
      }
      if (next === "achievements") {
        setAchievementsState((prev) => ({
          ...prev,
          loading: true,
          error: null,
        }))
      }
      return next
    })
  }

  const handleQuickRecord = (item: CronogramaItem) => {
    if (typeof window === "undefined") return
    const seed = {
      date: formatDateInput(new Date()),
      item: {
        ...item,
        subject: item.subject ?? item.label,
      },
    }
    window.localStorage.setItem(QUICK_RECORD_SEED_KEY, JSON.stringify(seed))
    window.location.assign("/cronograma")
  }

  const getErrorMessage = (error: unknown, fallback: string) => {
    if (error instanceof ApiError) return error.message || fallback
    if (error instanceof Error) return error.message || fallback
    return fallback
  }

  const formatSeconds = (totalSec: number) => {
    const clamped = Math.max(0, Math.floor(totalSec))
    const minutes = Math.floor(clamped / 60)
    const seconds = clamped % 60
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
  }

  const formatFullTime = (totalSec: number) => {
    const clamped = Math.max(0, Math.floor(totalSec))
    const hours = Math.floor(clamped / 3600)
    const minutes = Math.floor((clamped % 3600) / 60)
    const seconds = clamped % 60
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
  }

  const getPhaseLabel = (phase: "focus" | "break" | "long_break") => {
    if (phase === "focus") return "Foco"
    if (phase === "break") return "Pausa"
    return "Pausa longa"
  }

  const getPhaseDuration = (phase: "focus" | "break" | "long_break", config = pomodoroConfig) => {
    if (phase === "focus") return config.focus * 60
    if (phase === "break") return config.shortBreak * 60
    return config.longBreak * 60
  }

  const phaseDuration = getPhaseDuration(pomodoroPhase)
  const progressRatio = phaseDuration > 0 ? Math.min(1, Math.max(0, pomodoroSeconds / phaseDuration)) : 0
  const ringRadius = 215
  const ringSize = 490
  const ringCenter = ringSize / 2
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - progressRatio)
  const isPomodoroRingComplete = progressRatio >= 0.9995

  const clampPomodoroFloatingPosition = useCallback((x: number, y: number) => {
    if (typeof window === "undefined") return { x, y }
    const widget = pomodoroMinimizedRef.current
    const width = widget?.offsetWidth ?? POMODORO_MINIMIZED_DEFAULT_WIDTH
    const height = widget?.offsetHeight ?? POMODORO_MINIMIZED_DEFAULT_HEIGHT
    const maxX = Math.max(POMODORO_MINIMIZED_MARGIN, window.innerWidth - width - POMODORO_MINIMIZED_MARGIN)
    const maxY = Math.max(POMODORO_MINIMIZED_MARGIN, window.innerHeight - height - POMODORO_MINIMIZED_MARGIN)
    return {
      x: Math.min(Math.max(POMODORO_MINIMIZED_MARGIN, x), maxX),
      y: Math.min(Math.max(POMODORO_MINIMIZED_MARGIN, y), maxY),
    }
  }, [])

  const handlePomodoroMinimizedPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return
    const widget = pomodoroMinimizedRef.current
    if (!widget) return
    const rect = widget.getBoundingClientRect()
    pomodoroDragStateRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
    }
    setIsPomodoroDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePomodoroMinimizedPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const dragState = pomodoroDragStateRef.current
    if (!isPomodoroDragging || dragState.pointerId !== event.pointerId) return
    const nextX = event.clientX - dragState.offsetX
    const nextY = event.clientY - dragState.offsetY
    setPomodoroFloatingPosition(clampPomodoroFloatingPosition(nextX, nextY))
  }

  const handlePomodoroMinimizedPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const dragState = pomodoroDragStateRef.current
    if (dragState.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    pomodoroDragStateRef.current.pointerId = null
    setIsPomodoroDragging(false)
  }

  const resetPomodoro = (keepMode = true) => {
    setPomodoroRunning(false)
    setPomodoroPhase("focus")
    setPomodoroCycle(1)
    setPomodoroSeconds(getPhaseDuration("focus"))
    setIsPomodoroMode(keepMode)
  }

  const handleEnterPomodoro = () => {
    setActivePanel(null)
    setIsPomodoroSettingsOpen(false)
    setIsPomodoroMinimized(false)
    setIsPomodoroMode(true)
    resetPomodoro(true)
  }

  const handleExitPomodoro = () => {
    setPomodoroRunning(false)
    setIsPomodoroMode(false)
    setIsPomodoroMinimized(false)
    setPomodoroPhase("focus")
    setPomodoroCycle(1)
    setPomodoroSeconds(getPhaseDuration("focus"))
  }

  useEffect(() => {
    pomodoroStateRef.current = {
      phase: pomodoroPhase,
      cycle: pomodoroCycle,
      config: pomodoroConfig,
    }
  }, [pomodoroPhase, pomodoroCycle, pomodoroConfig])

  useEffect(() => {
    if (isHeaderVariant) return
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("rightSidebarOpen")
    if (stored === null) return
    setIsSidebarOpen(stored === "true")
  }, [isHeaderVariant])

  useEffect(() => {
    if (isHeaderVariant) return
    if (typeof window === "undefined") return
    window.localStorage.setItem("rightSidebarOpen", String(isSidebarOpen))
  }, [isHeaderVariant, isSidebarOpen])

  useEffect(() => {
    if (!isHeaderVariant && !isSidebarOpen) {
      setActivePanel(null)
    }
  }, [isHeaderVariant, isSidebarOpen])

  useEffect(() => {
    if (typeof window === "undefined") return

    const syncSidebarState = () => {
      const collapsed = window.localStorage.getItem(LEFT_SIDEBAR_COLLAPSED_KEY) === "1"
      setIsLeftSidebarCollapsed(collapsed)
    }

    syncSidebarState()
    window.addEventListener(LEFT_SIDEBAR_COLLAPSE_EVENT, syncSidebarState as EventListener)
    window.addEventListener("storage", syncSidebarState)
    return () => {
      window.removeEventListener(LEFT_SIDEBAR_COLLAPSE_EVENT, syncSidebarState as EventListener)
      window.removeEventListener("storage", syncSidebarState)
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return

    const normalizeStoredId = (value: string | null) => {
      const normalized = (value ?? "").trim()
      return normalized || null
    }

    const handleHomeContestChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ contestId?: string | null }>
      setHomeActiveContestId(customEvent.detail?.contestId ?? null)
    }

    const handleCronogramaPlanChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ studyPlanId?: string | null; contestId?: string | null }>
      setCronogramaActiveStudyPlanId(customEvent.detail?.studyPlanId ?? null)
      setCronogramaActiveContestId(customEvent.detail?.contestId ?? null)
    }

    const handleOpenPomodoro = () => {
      const focusSeconds = Math.max(1, pomodoroStateRef.current.config.focus) * 60
      setActivePanel(null)
      setIsPomodoroSettingsOpen(false)
      setIsPomodoroMinimized(false)
      setPomodoroRunning(false)
      setPomodoroPhase("focus")
      setPomodoroCycle(1)
      setPomodoroSeconds(focusSeconds)
      setIsPomodoroMode(true)
    }

    const syncFromStorage = () => {
      setHomeActiveContestId(normalizeStoredId(window.localStorage.getItem(HOME_ACTIVE_CONTEST_STORAGE_KEY)))
      setCronogramaActiveStudyPlanId(
        normalizeStoredId(window.localStorage.getItem(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY)),
      )
      setCronogramaActiveContestId(normalizeStoredId(window.localStorage.getItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY)))
    }

    window.addEventListener(HOME_ACTIVE_CONTEST_EVENT, handleHomeContestChange as EventListener)
    window.addEventListener(CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT, handleCronogramaPlanChange as EventListener)
    window.addEventListener(OPEN_POMODORO_EVENT, handleOpenPomodoro as EventListener)
    window.addEventListener("storage", syncFromStorage)

    return () => {
      window.removeEventListener(HOME_ACTIVE_CONTEST_EVENT, handleHomeContestChange as EventListener)
      window.removeEventListener(CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT, handleCronogramaPlanChange as EventListener)
      window.removeEventListener(OPEN_POMODORO_EVENT, handleOpenPomodoro as EventListener)
      window.removeEventListener("storage", syncFromStorage)
    }
  }, [])

  useEffect(() => {
    if (activePanel !== "cronograma") return
    let cancelled = false

    const loadCronograma = async () => {
      setCronogramaState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }))

      const [cronogramaResult, studyPlansResult, plansListResult] = await Promise.allSettled([
        apiFetch<CronogramaResponse>("/cronograma", {
          method: "GET",
          cache: "no-store",
        }),
        fetchHomeStudyPlans<StudyPlansResponse>({
          init: {
            method: "GET",
            cache: "no-store",
          },
        }),
        apiFetch<CronogramaPlansResponse>("/cronograma/plans", {
          method: "GET",
          cache: "no-store",
        }),
      ])

      if (cancelled) return

      const defaultCronograma = cronogramaResult.status === "fulfilled" ? cronogramaResult.value : null
      const studyPlans = studyPlansResult.status === "fulfilled" ? (studyPlansResult.value.data ?? []) : []
      const plansList = plansListResult.status === "fulfilled" ? (plansListResult.value.plans ?? []) : []
      const optionsByContest = new Map<string, string>()

      studyPlans.forEach((entry) => {
        const contestId = (entry.contest_id ?? "").trim()
        if (!contestId) return
        const currentLabel = optionsByContest.get(contestId)
        const nextLabel = getContestOptionLabel(contestId, entry.name)
        if (!currentLabel) {
          optionsByContest.set(contestId, nextLabel)
        }
      })

      const defaultContestId = (defaultCronograma?.plan?.contest_id ?? "").trim()
      if (defaultContestId && !optionsByContest.has(defaultContestId)) {
        optionsByContest.set(defaultContestId, getContestOptionLabel(defaultContestId))
      }

      const homeContestId = (homeActiveContestId ?? "").trim()
      if (homeContestId && !optionsByContest.has(homeContestId)) {
        optionsByContest.set(homeContestId, getContestOptionLabel(homeContestId))
      }

      const storedContestId = (cronogramaActiveContestId ?? "").trim()
      if (storedContestId && !optionsByContest.has(storedContestId)) {
        optionsByContest.set(storedContestId, getContestOptionLabel(storedContestId))
      }

      setCronogramaContestOptions(
        Array.from(optionsByContest.entries()).map(([id, label]) => ({
          id,
          label,
        })),
      )

      const preferredContestId = cronogramaActiveContestId ?? homeActiveContestId ?? null
      const preferredStudyPlanId = cronogramaActiveStudyPlanId ?? null

      const selectedStudyPlan = (() => {
        if (!studyPlans.length) return null
        if (preferredStudyPlanId) {
          const byId = studyPlans.find((entry) => entry.id === preferredStudyPlanId)
          if (byId) return byId
        }
        if (preferredContestId) {
          const byContest = studyPlans.find((entry) => entry.contest_id === preferredContestId)
          if (byContest) return byContest
        }
        if (defaultCronograma?.plan?.contest_id) {
          const byContest = studyPlans.find((entry) => entry.contest_id === defaultCronograma.plan?.contest_id)
          if (byContest) return byContest
        }
        return studyPlans[0]
      })()

      const resolvedContestId =
        selectedStudyPlan?.contest_id ??
        preferredContestId ??
        defaultCronograma?.plan?.contest_id ??
        null

      const matchedPlanFromList = (() => {
        if (!resolvedContestId) return null
        if (selectedStudyPlan?.career_id) {
          const strongMatch = plansList.find(
            (planEntry) =>
              planEntry.contest_id === resolvedContestId && planEntry.career_id === selectedStudyPlan.career_id,
          )
          if (strongMatch) return strongMatch
        }
        return plansList.find((planEntry) => planEntry.contest_id === resolvedContestId) ?? null
      })()

      let resolvedPlanId = matchedPlanFromList?.id ?? null
      if (!resolvedPlanId && defaultCronograma?.plan?.id) {
        const shouldUseDefaultPlan =
          !resolvedContestId || defaultCronograma.plan?.contest_id === resolvedContestId
        if (shouldUseDefaultPlan) {
          resolvedPlanId = defaultCronograma.plan.id
        }
      }
      if (!resolvedPlanId && plansList.length === 1) {
        resolvedPlanId = plansList[0]?.id ?? null
      }

      let activeCronograma = defaultCronograma
      if (resolvedPlanId && defaultCronograma?.plan?.id !== resolvedPlanId) {
        try {
          activeCronograma = await apiFetch<CronogramaResponse>(
            `/cronograma?plan_id=${encodeURIComponent(resolvedPlanId)}`,
            {
              method: "GET",
              cache: "no-store",
            },
          )
        } catch {
          // Keep fallback from selected study plan if fetching this plan fails.
        }
      }

      if (cancelled) return

      const responsePlan = activeCronograma?.plan ?? null
      const responseSummary = activeCronograma?.summary ?? null
      let responseItems = Array.isArray(activeCronograma?.items) ? activeCronograma.items : []

      const responseContestId = responsePlan?.contest_id ?? null
      if (resolvedContestId && responseContestId && responseContestId !== resolvedContestId) {
        responseItems = []
      }

      if (responseItems.length === 0 && selectedStudyPlan) {
        const today = startOfDay(new Date())
        const todayDow = normalizeDow(getTodayDow(responsePlan?.timezone))
        const fromPlans: CronogramaItem[] = []

        if (Array.isArray(selectedStudyPlan.sessions) && selectedStudyPlan.sessions.length) {
          fromPlans.push(...buildCronogramaItemsFromSessions(selectedStudyPlan))
        } else {
          selectedStudyPlan.subjects?.forEach((subject) => {
            subject.goals?.forEach((goal) => {
              const goalCycle = goal.cycle ?? "daily"
              const goalDays = goal.cycle_days ?? []
              if (goalDays.length && !goalDays.includes(todayDow)) return

              if (goalCycle !== "daily" && goalCycle in cycleMonthsMap) {
                const months = cycleMonthsMap[goalCycle as keyof typeof cycleMonthsMap]
                const rangeStart = startOfMonth(today)
                const rangeEnd = addMonths(rangeStart, months)
                if (today < rangeStart || today >= rangeEnd) return
              }

              fromPlans.push({
                id: goal.id,
                day_of_week: todayDow,
                start_time: goal.start_time,
                end_time: goal.end_time,
                label: subject.name,
                type: normalizeRecordType(goal.type),
                subject: subject.name,
                target_questions: goal.target ? Number(goal.target) : null,
                is_optional: false,
              })
            })
          })
        }

        responseItems = fromPlans
      }

      const allSourcesFailed =
        cronogramaResult.status === "rejected" &&
        studyPlansResult.status === "rejected" &&
        plansListResult.status === "rejected"

      setCronogramaState({
        plan: responsePlan,
        items: responseItems,
        summary: responseSummary,
        loading: false,
        error:
          allSourcesFailed && cronogramaResult.status === "rejected"
            ? getErrorMessage(cronogramaResult.reason, "Nao foi possivel carregar o cronograma.")
            : null,
      })

      setCronogramaRecordsLoading(true)
      try {
        const recordPlanId = responsePlan?.id ?? resolvedPlanId ?? null
        if (!recordPlanId) {
          setCronogramaRecords([])
        } else {
          const today = startOfDay(new Date())
          const from = formatDateInput(today)
          const to = formatDateInput(addDays(today, 1))
          const planParam = `&plan_id=${encodeURIComponent(recordPlanId)}`
          const recordsResponse = await apiFetch<CronogramaRecordsResponse>(
            `/cronograma/records?from=${from}&to=${to}${planParam}`,
            {
              method: "GET",
              cache: "no-store",
            },
          )
          if (!cancelled) {
            setCronogramaRecords(Array.isArray(recordsResponse.data) ? recordsResponse.data : [])
          }
        }
      } catch {
        if (!cancelled) {
          setCronogramaRecords([])
        }
      } finally {
        if (!cancelled) {
          setCronogramaRecordsLoading(false)
        }
      }
    }

    void loadCronograma()
    return () => {
      cancelled = true
    }
  }, [activePanel, homeActiveContestId, cronogramaActiveStudyPlanId, cronogramaActiveContestId])

  useEffect(() => {
    if (activePanel !== "ranking") return
    let cancelled = false

    const loadRanking = async () => {
      setRankingState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }))
      try {
        const response = await apiFetch<RankingResponse>("/ranking", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        setRankingState({
          data: response,
          loading: false,
          error: null,
        })
      } catch (error) {
        if (cancelled) return
        setRankingState({
          data: null,
          loading: false,
          error: getErrorMessage(error, "Não foi possível carregar o ranking."),
        })
      }
    }

    void loadRanking()
    return () => {
      cancelled = true
    }
  }, [activePanel])

  useEffect(() => {
    if (activePanel !== "review") return
    let cancelled = false

    const loadReview = async () => {
      setReviewState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }))
      try {
        const response = await apiFetch<ReviewQueueResponse>("/review?page=1&page_size=3", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        setReviewState({
          items: Array.isArray(response.data) ? response.data : [],
          total: response.pagination?.total ?? 0,
          loading: false,
          error: null,
        })
      } catch (error) {
        if (cancelled) return
        setReviewState({
          items: [],
          total: 0,
          loading: false,
          error: getErrorMessage(error, "Não foi possível carregar a revisão."),
        })
      }
    }

    void loadReview()
    return () => {
      cancelled = true
    }
  }, [activePanel])

  useEffect(() => {
    if (activePanel !== "subjects") return
    let cancelled = false

    const loadSubjects = async () => {
      setSubjectsState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }))
      try {
        const response = await apiFetch<SubjectAttentionStatsResponse>("/stats?period=30", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        const unifiedRows = Array.isArray(response.datasets?.focus_by_subject)
          ? response.datasets.focus_by_subject
          : []
        const rows = unifiedRows.length
          ? unifiedRows.map((row) => ({
              subject_id: row.subject_id,
              name: row.name,
              total_questions: row.total_questions,
              total_correct: row.total_correct,
              accuracy_percent: row.accuracy_percent,
              focus_questions: row.focus_questions,
              pending_review_questions: row.pending_review_questions,
              recent_wrong_questions: row.recent_wrong_questions,
            }))
          : Array.isArray(response.datasets?.by_subject)
            ? response.datasets.by_subject
            : []
        setSubjectsState({
          items: rows,
          loading: false,
          error: null,
        })
      } catch (error) {
        if (cancelled) return
        setSubjectsState({
          items: [],
          loading: false,
          error: getErrorMessage(error, "Nao foi possivel carregar as materias."),
        })
      }
    }

    void loadSubjects()
    return () => {
      cancelled = true
    }
  }, [activePanel])

  useEffect(() => {
    if (activePanel !== "achievements") return
    let cancelled = false

    const loadAchievements = async () => {
      setAchievementsState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }))
      try {
        const response = await apiFetch<AchievementsResponse>("/achievements", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        setAchievementsState({
          items: Array.isArray(response.data) ? response.data : [],
          loading: false,
          error: null,
        })
      } catch (error) {
        if (cancelled) return
        setAchievementsState({
          items: [],
          loading: false,
          error: getErrorMessage(error, "Nao foi possivel carregar as conquistas."),
        })
      }
    }

    void loadAchievements()
    return () => {
      cancelled = true
    }
  }, [activePanel])

  useEffect(() => {
    if (typeof document === "undefined") return
    const shouldLock = isPomodoroMode && !isPomodoroMinimized
    const shouldApplyPomodoroBodyClass = shouldLock && !isHeaderVariant
    document.body.classList.toggle("pomodoro-mode", shouldApplyPomodoroBodyClass)
    if (shouldLock) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => {
      document.body.classList.remove("pomodoro-mode")
      document.body.style.overflow = ""
    }
  }, [isPomodoroMode, isPomodoroMinimized, isHeaderVariant])

  useEffect(() => {
    if (!isPomodoroMode || !isPomodoroMinimized || typeof window === "undefined") return
    const widget = pomodoroMinimizedRef.current
    const width = widget?.offsetWidth ?? POMODORO_MINIMIZED_DEFAULT_WIDTH
    const next = clampPomodoroFloatingPosition(window.innerWidth - width - POMODORO_MINIMIZED_MARGIN, POMODORO_MINIMIZED_MARGIN)
    setPomodoroFloatingPosition(next)
    setIsPomodoroDragging(false)
    pomodoroDragStateRef.current.pointerId = null
  }, [isPomodoroMode, isPomodoroMinimized, clampPomodoroFloatingPosition])

  useEffect(() => {
    if (!isPomodoroMode || !isPomodoroMinimized || typeof window === "undefined") return
    const handleResize = () => {
      setPomodoroFloatingPosition((current) => clampPomodoroFloatingPosition(current.x, current.y))
    }
    window.addEventListener("resize", handleResize)
    return () => {
      window.removeEventListener("resize", handleResize)
    }
  }, [isPomodoroMode, isPomodoroMinimized, clampPomodoroFloatingPosition])

  useEffect(() => {
    if (!isPomodoroMode) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleExitPomodoroMode()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [isPomodoroMode])

  const ensureAudioContext = () => {
    if (typeof window === "undefined") return null
    if (!audioRef.current) {
      const Context = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Context) return null
      audioRef.current = new Context()
    }
    if (audioRef.current.state === "suspended") {
      void audioRef.current.resume()
    }
    return audioRef.current
  }

  const playTone = (frequency: number, duration = 0.16, gainValue = 0.14) => {
    const context = ensureAudioContext()
    if (!context) return
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = "sine"
    oscillator.frequency.setValueAtTime(frequency, context.currentTime)
    gain.gain.setValueAtTime(0.001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(gainValue, context.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + duration + 0.02)
  }

  const playStartSound = () => {
    playTone(520, 0.18, 0.16)
    window.setTimeout(() => playTone(660, 0.14, 0.12), 90)
  }

  const playPauseSound = () => {
    playTone(360, 0.18, 0.12)
  }

  const playResetSound = () => {
    playTone(420, 0.14, 0.12)
    window.setTimeout(() => playTone(320, 0.16, 0.1), 110)
  }

  const playExitSound = () => {
    playTone(300, 0.16, 0.12)
    window.setTimeout(() => playTone(260, 0.16, 0.1), 140)
  }

  const playEndSound = () => {
    playTone(440, 0.18, 0.14)
    window.setTimeout(() => playTone(520, 0.18, 0.12), 120)
    window.setTimeout(() => playTone(660, 0.2, 0.12), 240)
  }

  const handleTogglePomodoro = () => {
    if (!isPomodoroMode) return
    setPomodoroRunning((current) => {
      const next = !current
      if (next) {
        playStartSound()
      } else {
        playPauseSound()
      }
      return next
    })
  }

  const handleResetPomodoro = (keepMode: boolean) => {
    playResetSound()
    resetPomodoro(keepMode)
  }

  const handleExitPomodoroMode = () => {
    playExitSound()
    handleExitPomodoro()
  }

  useEffect(() => {
    if (!pomodoroRunning) return
    const timer = window.setInterval(() => {
      setPomodoroSeconds((current) => {
        if (current > 1) return current - 1
        playEndSound()
        const { phase, cycle, config } = pomodoroStateRef.current
        let nextPhase: "focus" | "break" | "long_break" = "focus"
        let nextCycle = cycle
        if (phase === "focus") {
          nextPhase = cycle >= config.cycles ? "long_break" : "break"
          nextCycle = cycle
        } else if (phase === "break") {
          nextPhase = "focus"
          nextCycle = Math.min(cycle + 1, config.cycles)
        } else {
          nextPhase = "focus"
          nextCycle = 1
        }
        setPomodoroPhase(nextPhase)
        setPomodoroCycle(nextCycle)
        return getPhaseDuration(nextPhase, config)
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [pomodoroRunning])

  useEffect(() => {
    setPomodoroSeconds(getPhaseDuration(pomodoroPhase))
  }, [pomodoroConfig])

  const {
    plan: cronogramaPlan,
    items: cronogramaItems,
    loading: cronogramaLoading,
    error: cronogramaError,
  } = cronogramaState

  const normalizeDow = (value: number) => (value === 7 ? 0 : value)

  const todayItems = (() => {
    const today = new Date()
    const todayDow = normalizeDow(getTodayDow(cronogramaPlan?.timezone))
    const cycle = cronogramaPlan?.cycle ?? "daily"
    const cycleDays = cronogramaPlan?.cycle_days?.length ? cronogramaPlan.cycle_days : [1, 2, 3, 4, 5]
    if (cycle !== "daily") {
      const months = cycleMonthsMap[cycle]
      const start = startOfMonth(today)
      const end = addMonths(start, months)
      if (today < start || today >= end) return []
      if (cycleDays.length && !cycleDays.includes(todayDow)) return []
    }
    return cronogramaItems
      .filter((item) => normalizeDow(Number(item.day_of_week)) === todayDow)
      .slice()
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
  })()

  const todayItemProgressById = useMemo(() => {
    const progressMap = new Map<string, TodayCronogramaItemProgress>()
    const today = startOfDay(new Date())
    todayItems.forEach((item) => {
      progressMap.set(item.id, getTodayCronogramaItemProgress(item, cronogramaRecords, today))
    })
    return progressMap
  }, [cronogramaRecords, todayItems])

  useEffect(() => {
    setCronogramaVisibleCount(CRONOGRAMA_SHORTCUT_PAGE_SIZE)
  }, [activePanel, cronogramaActiveContestId, todayItems.length])

  const visibleTodayItems = useMemo(
    () => todayItems.slice(0, cronogramaVisibleCount),
    [todayItems, cronogramaVisibleCount],
  )

  const hasMoreTodayItems = cronogramaVisibleCount < todayItems.length

  const handleCronogramaItemsScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (!hasMoreTodayItems) return
    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining > CRONOGRAMA_SHORTCUT_SCROLL_THRESHOLD) return
    setCronogramaVisibleCount((current) => Math.min(todayItems.length, current + CRONOGRAMA_SHORTCUT_PAGE_SIZE))
  }

  const handleCronogramaContestChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextContestId = event.target.value.trim() || null
    setCronogramaActiveContestId(nextContestId)
    setCronogramaActiveStudyPlanId(null)

    if (typeof window === "undefined") return
    if (nextContestId) {
      window.localStorage.setItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY, nextContestId)
    } else {
      window.localStorage.removeItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY)
    }
    window.localStorage.removeItem(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY)
    window.dispatchEvent(
      new CustomEvent(CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT, {
        detail: {
          studyPlanId: null,
          contestId: nextContestId,
        },
      }),
    )
  }

  const subjectsNeedingAttention = useMemo(() => {
    return subjectsState.items
      .map((row) => {
        const totalQuestions = Number.isFinite(row.total_questions) ? Math.max(0, row.total_questions) : 0
        const totalCorrect = Number.isFinite(row.total_correct) ? Math.max(0, row.total_correct) : 0
        const focusQuestions = Number.isFinite(row.focus_questions) ? Math.max(0, Number(row.focus_questions)) : null
        const pendingReviewQuestions = Number.isFinite(row.pending_review_questions)
          ? Math.max(0, Number(row.pending_review_questions))
          : null
        const recentWrongQuestions = Number.isFinite(row.recent_wrong_questions)
          ? Math.max(0, Number(row.recent_wrong_questions))
          : null
        const wrongQuestions = focusQuestions ?? Math.max(0, totalQuestions - totalCorrect)
        const accuracy = Number.isFinite(row.accuracy_percent)
          ? Math.max(0, Math.min(100, row.accuracy_percent))
          : totalQuestions > 0
            ? (totalCorrect / totalQuestions) * 100
            : 0
        const baselineQuestions = Math.max(totalQuestions, wrongQuestions)
        const errorPercent = baselineQuestions > 0 ? (wrongQuestions / baselineQuestions) * 100 : 0
        return {
          ...row,
          totalQuestions,
          wrongQuestions,
          pendingReviewQuestions,
          recentWrongQuestions,
          accuracy,
          errorPercent,
        }
      })
      .filter((row) => row.wrongQuestions > 0)
      .sort((a, b) => {
        if (b.wrongQuestions !== a.wrongQuestions) return b.wrongQuestions - a.wrongQuestions
        if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy
        if (b.totalQuestions !== a.totalQuestions) return b.totalQuestions - a.totalQuestions
        return a.name.localeCompare(b.name)
      })
  }, [subjectsState.items])

  const achievementsPageSize = 5
  const achievementsTotalPages = useMemo(() => {
    if (!achievementsState.items.length) return 1
    return Math.max(1, Math.ceil(achievementsState.items.length / achievementsPageSize))
  }, [achievementsState.items.length])
  const visibleAchievements = useMemo(() => {
    const limit = achievementsPage * achievementsPageSize
    return achievementsState.items.slice(0, limit)
  }, [achievementsPage, achievementsState.items])

  useEffect(() => {
    setAchievementsPage(1)
  }, [achievementsState.items.length])

  const handleAchievementsScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (achievementsState.loading || achievementsState.error) return
    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining > 24) return
    setAchievementsPage((page) => {
      if (page >= achievementsTotalPages) return page
      return page + 1
    })
  }

  return (
    <>
      {typeof document !== "undefined" && isPomodoroMode && !isPomodoroMinimized
        ? createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 px-4 sm:px-6">
          <div className="absolute left-4 right-4 top-4 z-20 flex flex-col gap-2 text-white/80 sm:left-6 sm:right-6 sm:top-5">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/60 sm:tracking-[0.4em]">
                Modo Pomodoro
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-white/30 px-3 text-white whitespace-nowrap hover:border-white/60 hover:text-white sm:hidden"
                onClick={handleExitPomodoroMode}
              >
                <X className="h-4 w-4" />
                Sair
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-white/30 text-white whitespace-nowrap hover:border-white/60 hover:text-white"
                onClick={() => {
                  setIsPomodoroSettingsOpen(false)
                  setIsPomodoroMinimized(true)
                }}
              >
                <Minimize2 className="h-4 w-4" />
                Minimizar
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-white/30 text-white whitespace-nowrap hover:border-white/60 hover:text-white"
                onClick={() => setIsPomodoroSettingsOpen((current) => !current)}
              >
                <Settings className="h-4 w-4" />
                Configurar
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="hidden rounded-full border-white/30 px-3 text-white whitespace-nowrap hover:border-white/60 hover:text-white sm:inline-flex"
                onClick={handleExitPomodoroMode}
              >
                <X className="h-4 w-4" />
                Sair do modo
              </Button>
            </div>
          </div>

          {isPomodoroSettingsOpen ? (
            <div className="absolute left-1/2 top-28 z-30 w-[min(320px,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-white/10 bg-black/80 p-4 text-white shadow-xl sm:left-auto sm:right-6 sm:top-16 sm:w-[min(320px,90vw)] sm:translate-x-0">
              <div className="text-xs font-semibold uppercase tracking-[0.3em] text-white/60">Configurar</div>
              <div className="mt-3 grid gap-3 text-xs font-semibold text-white/70">
                <label className="flex items-center justify-between gap-3">
                  Foco (min)
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={pomodoroConfig.focus}
                    onChange={(event) =>
                      setPomodoroConfig((current) => ({
                        ...current,
                        focus: Math.max(10, Number(event.target.value || 10)),
                      }))
                    }
                    className="h-9 w-16 rounded-lg border border-white/20 bg-black/60 px-2 text-sm font-semibold text-white"
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  Pausa (min)
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={pomodoroConfig.shortBreak}
                    onChange={(event) =>
                      setPomodoroConfig((current) => ({
                        ...current,
                        shortBreak: Math.max(3, Number(event.target.value || 3)),
                      }))
                    }
                    className="h-9 w-16 rounded-lg border border-white/20 bg-black/60 px-2 text-sm font-semibold text-white"
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  Pausa longa (min)
                  <input
                    type="number"
                    min={5}
                    max={45}
                    value={pomodoroConfig.longBreak}
                    onChange={(event) =>
                      setPomodoroConfig((current) => ({
                        ...current,
                        longBreak: Math.max(5, Number(event.target.value || 5)),
                      }))
                    }
                    className="h-9 w-16 rounded-lg border border-white/20 bg-black/60 px-2 text-sm font-semibold text-white"
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  Ciclos
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={pomodoroConfig.cycles}
                    onChange={(event) =>
                      setPomodoroConfig((current) => ({
                        ...current,
                        cycles: Math.max(1, Number(event.target.value || 1)),
                      }))
                    }
                    className="h-9 w-16 rounded-lg border border-white/20 bg-black/60 px-2 text-sm font-semibold text-white"
                  />
                </label>
              </div>
            </div>
          ) : null}

          <div className="relative flex w-full max-w-4xl flex-col items-center pt-28 text-center text-white sm:pt-20">
            <div className="text-sm font-semibold text-white/80">{getPhaseLabel(pomodoroPhase)}</div>
            <div className="mt-10 flex flex-col items-center gap-6">
              <div className="relative w-full max-w-[min(490px,calc(100vw-2rem))] aspect-square sm:max-w-[490px]">
                <svg
                  viewBox={`0 0 ${ringSize} ${ringSize}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="block h-full w-full"
                >
                  <defs>
                    <linearGradient id="pomodoroGradient" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="var(--brand-blue)" />
                      <stop offset="55%" stopColor="var(--brand-blue-violet)" />
                      <stop offset="100%" stopColor="var(--brand-purple)" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx={ringCenter}
                    cy={ringCenter}
                    r={ringRadius}
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="18"
                    fill="none"
                  />
                  <circle
                    cx={ringCenter}
                    cy={ringCenter}
                    r={ringRadius}
                    stroke="url(#pomodoroGradient)"
                    strokeWidth="18"
                    fill="none"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap={isPomodoroRingComplete ? "butt" : "round"}
                    transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="w-[86%] max-w-full text-center text-[clamp(22px,6.6vw,44px)] font-bold leading-none tracking-normal whitespace-nowrap tabular-nums">
                    {formatFullTime(pomodoroSeconds)}
                  </div>
                  <div className="mt-3 w-[74%] max-w-full text-center text-[clamp(10px,2vw,12px)] font-semibold text-white/60">
                    {`${pomodoroConfig.focus}/${pomodoroConfig.shortBreak} - Ciclo ${pomodoroCycle} de ${pomodoroConfig.cycles}`}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button
                  className="rounded-full px-6"
                  onClick={handleTogglePomodoro}
                >
                  {pomodoroRunning ? (
                    <>
                      <Pause className="h-4 w-4" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Iniciar
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full border-white/30 text-white hover:border-white/60 hover:text-white"
                  onClick={() => handleResetPomodoro(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Resetar
                </Button>
              </div>
              <div className="text-xs text-white/50">
                Sons suaves indicam inicio, pausa e final de cada ciclo.
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )
        : null}

      {typeof document !== "undefined" && isPomodoroMode && isPomodoroMinimized
        ? createPortal(
        <div
          className="fixed z-[9999]"
          style={{
            left: `${pomodoroFloatingPosition.x}px`,
            top: `${pomodoroFloatingPosition.y}px`,
          }}
        >
          <div
            ref={pomodoroMinimizedRef}
            className={cn(
              "group relative flex w-[248px] items-center rounded-2xl border border-white/15 bg-black/80 px-4 py-4 text-white shadow-xl backdrop-blur-md touch-none select-none",
              isPomodoroDragging ? "cursor-grabbing" : "cursor-grab",
            )}
            onPointerDown={handlePomodoroMinimizedPointerDown}
            onPointerMove={handlePomodoroMinimizedPointerMove}
            onPointerUp={handlePomodoroMinimizedPointerUp}
            onPointerCancel={handlePomodoroMinimizedPointerUp}
          >
            <Button
              type="button"
              size="icon"
              className="absolute left-4 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full bg-white/10 text-white/90 hover:bg-white/20"
              aria-label="Maximizar pomodoro"
              onClick={() => setIsPomodoroMinimized(false)}
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-semibold text-white/60">{getPhaseLabel(pomodoroPhase)}</span>
              <span className="text-xl font-bold leading-none">{formatSeconds(pomodoroSeconds)}</span>
            </div>
            <Button
              type="button"
              size="icon"
              className="ml-auto h-9 w-9 rounded-full bg-white/10 text-white hover:bg-white/20"
              aria-label={pomodoroRunning ? "Pausar" : "Iniciar"}
              onClick={handleTogglePomodoro}
            >
              {pomodoroRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
          </div>
        </div>,
        document.body,
      )
        : null}

      {!isHeaderVariant && isSidebarOpen && !(isPomodoroMode && !isPomodoroMinimized) ? (
        <button
          type="button"
          aria-label="Fechar atalhos"
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-30 hidden cursor-default bg-transparent md:block"
        />
      ) : null}

      <div
        className={cn(
          isHeaderVariant
            ? "hidden min-w-0 flex-1 items-center justify-center lg:flex"
            : "pointer-events-none fixed bottom-6 z-40 hidden transition-opacity duration-200 md:block",
          !isHeaderVariant &&
            (isLeftSidebarCollapsed
              ? "left-[calc(var(--app-sidebar-width-collapsed)+8px)]"
              : "left-[calc(var(--app-sidebar-width-expanded)+8px)]"),
          !isHeaderVariant && isPomodoroMode && !isPomodoroMinimized && "hidden",
          !isHeaderVariant && isHome && !isSidebarOpen && "opacity-60 hover:opacity-100",
        )}
      >
        <aside
          aria-label="Atalhos"
          className={cn(
            isHeaderVariant
              ? "scrollbar-hidden w-full overflow-x-auto"
              : "scrollbar-hidden mb-3 overflow-x-auto transition-all duration-300",
            isToolbarVisible
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none translate-y-4 opacity-0",
          )}
        >
          {isHeaderVariant ? null : (
            <div className="absolute -top-7 left-4">
              <ComingSoon tooltipSide="top" />
            </div>
          )}
          <div
            className={cn(
              "flex items-center gap-2",
              isHeaderVariant
                ? "mx-auto w-max min-w-0 rounded-2xl"
                : "w-max min-w-full rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-2 shadow-lg",
            )}
          >
          {visibleItems.map((item) => {
            const Icon = item.icon
            const isActive = item.id === "pomodoro" ? isPomodoroMode : activePanel === item.id
            const isComingSoon = comingSoonPanels.has(item.id)

            if (isComingSoon) {
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled
                  aria-label={`${item.label} (Em breve)`}
                  title={`${item.label} (Em breve)`}
                  className={cn(
                    isHeaderVariant
                      ? "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-[color:var(--ds-surface-2)] text-muted opacity-70"
                      : "h-12 w-12 rounded-xl opacity-70 cursor-not-allowed",
                  )}
                  data-tour-id={`toolbox-${item.id}`}
                >
                  <Icon className={cn(isHeaderVariant ? "h-[18px] w-[18px]" : "h-6 w-6")} />
                </Button>
              )
            }

            if (isHeaderVariant && item.id === "pomodoro") {
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={item.label}
                  aria-pressed={isPomodoroMode}
                  title={item.label}
                  className={cn(
                    "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-[color:var(--ds-surface-2)] text-muted transition-colors duration-150 ease-out hover:border-brand-purple/35 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
                    isPomodoroMode ? "border-brand-purple/35 text-text" : null,
                  )}
                  onClick={() => {
                    setActivePanel(null)
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent(OPEN_POMODORO_EVENT))
                    }
                  }}
                  data-tour-id={`toolbox-${item.id}`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </Button>
              )
            }

            return (
              <DropdownMenu
                key={item.id}
                open={activePanel === item.id}
                onOpenChange={(open) => {
                  if (open && item.id === "cronograma") {
                    setCronogramaState((prev) => ({
                      ...prev,
                      loading: true,
                      error: null,
                    }))
                  }
                  if (open && item.id === "review") {
                    setReviewState((prev) => ({
                      ...prev,
                      loading: true,
                      error: null,
                    }))
                  }
                  if (open && item.id === "subjects") {
                    setSubjectsState((prev) => ({
                      ...prev,
                      loading: true,
                      error: null,
                    }))
                  }
                  if (open && item.id === "achievements") {
                    setAchievementsState((prev) => ({
                      ...prev,
                      loading: true,
                      error: null,
                    }))
                  }
                  setActivePanel(open ? item.id : null)
                }}
              >
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={item.label}
                    aria-pressed={isActive}
                    title={item.label}
                    className={cn(
                      isHeaderVariant
                        ? "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-[color:var(--ds-surface-2)] text-muted transition-colors duration-150 ease-out hover:border-brand-purple/35 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35"
                        : "h-12 w-12 rounded-xl",
                      isActive
                        ? isHeaderVariant
                          ? "border-brand-purple/35 text-text"
                          : "bg-[color:var(--ds-surface-2)] shadow-sm"
                        : null,
                    )}
                    onClick={() => togglePanel(item.id)}
                    data-tour-id={`toolbox-${item.id}`}
                  >
                    <Icon className={cn(isHeaderVariant ? "h-[18px] w-[18px]" : "h-6 w-6")} />
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  side={isHeaderVariant ? "bottom" : "top"}
                  align={isHeaderVariant ? "center" : "end"}
                  sideOffset={12}
                  className="w-[min(420px,92vw)] border-0 bg-transparent p-0 shadow-none"
                >
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border border-border bg-surface shadow-sm"
                    />
                    <Card className="shadow-md">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-ui font-semibold text-text">{item.label}</div>
                            <div className="mt-0.5 text-xs font-semibold text-muted">
                              Atalho rápido
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="rounded-xl"
                            aria-label="Fechar"
                            onClick={() => setActivePanel(null)}
                          >
                            <span className="text-xl leading-none">×</span>
                          </Button>
                        </div>

                        <Separator className="my-3" />

                        <div className="max-h-[70vh] overflow-y-auto overflow-x-hidden pr-1">
                          {item.id === "subjects" ? (
                            <div className="flex min-w-0 flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <BookOpen className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Materias para focar
                              </div>
                              <div className="w-full max-w-full break-words text-[11px] leading-relaxed text-muted">
                                Fila de revisao + desempenho recente, sem duplicar questoes na mesma materia.
                              </div>

                              <div className="h-[300px] overflow-y-auto overflow-x-hidden pr-1">
                                <div className="grid min-w-0 gap-2">
                                  {subjectsState.loading ? (
                                    <>
                                      {[0, 1, 2, 3].map((idx) => (
                                        <div
                                          key={idx}
                                          className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3"
                                        >
                                          <div className="h-3 w-36 rounded-full bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                          <div className="mt-2 h-3 w-24 rounded-full bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                          <div className="mt-2 h-1.5 w-full rounded-full bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                        </div>
                                      ))}
                                    </>
                                  ) : subjectsState.error ? (
                                    <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                      {subjectsState.error}
                                    </div>
                                  ) : subjectsNeedingAttention.length ? (
                                    subjectsNeedingAttention.map((subject) => (
                                      <div
                                        key={subject.subject_id || subject.name}
                                        className="w-full max-w-full rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3"
                                      >
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <div className="break-words text-xs font-semibold text-text">
                                              {subject.name}
                                            </div>
                                            <div className="mt-1 break-words text-[11px] text-muted">
                                              {subject.totalQuestions > 0
                                                ? `${subject.totalQuestions} questoes - ${Math.round(subject.accuracy)}% de acerto`
                                                : "Sem base recente concluida"}
                                              {subject.pendingReviewQuestions !== null || subject.recentWrongQuestions !== null
                                                ? ` - Revisao: ${subject.pendingReviewQuestions ?? 0} - Recente: ${subject.recentWrongQuestions ?? 0}`
                                                : ""}
                                            </div>
                                          </div>
                                          <div className="shrink-0 text-[11px] font-semibold text-rose-600">
                                            {subject.wrongQuestions} {subject.wrongQuestions === 1 ? "erro" : "erros"}
                                          </div>
                                        </div>
                                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-border">
                                          <div
                                            className="h-full bg-rose-500"
                                            style={{ width: `${Math.max(8, Math.min(100, Math.round(subject.errorPercent)))}%` }}
                                          />
                                        </div>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                      Nenhuma materia com erro para revisar no momento.
                                    </div>
                                  )}
                                </div>
                              </div>

                            </div>
                          ) : null}

                          {item.id === "tips" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <Info className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Dicas para resolução
                              </div>
                              <ul className="list-disc space-y-2 pl-5 text-small font-semibold text-muted">
                                <li>Leia a questão com atenção antes de responder</li>
                                <li>Elimine as alternativas claramente incorretas</li>
                                <li>Fique atento a palavras como “sempre”, “nunca”, “exceto”</li>
                                <li>Gerencie seu tempo para não se apressar nas últimas questões</li>
                              </ul>
                            </div>
                          ) : null}

                          {item.id === "achievements" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <Trophy className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Suas conquistas
                              </div>

                              <div
                                className="h-[300px] overflow-y-auto pr-1"
                                onScroll={handleAchievementsScroll}
                              >
                                <div className="grid gap-2">
                                  {achievementsState.loading ? (
                                    <>
                                      {[0, 1, 2, 3, 4].map((idx) => (
                                        <div
                                          key={idx}
                                          className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3"
                                        >
                                          <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                              <div className="h-8 w-8 rounded-lg bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                              <div className="h-3 w-32 rounded-full bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                            </div>
                                            <div className="h-3 w-16 rounded-full bg-[rgba(30,42,79,0.10)] animate-pulse" />
                                          </div>
                                        </div>
                                      ))}
                                    </>
                                  ) : achievementsState.error ? (
                                    <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                      {achievementsState.error}
                                    </div>
                                  ) : visibleAchievements.length ? (
                                    visibleAchievements.map((achievement) => {
                                      const iconGlyph = getAchievementIconGlyph(achievement.icon_key, achievement.code)
                                      return (
                                        <div
                                          key={achievement.id}
                                          className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3"
                                        >
                                          <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                              <div
                                                className={cn(
                                                  "h-8 w-8 shrink-0 rounded-lg flex items-center justify-center",
                                                  achievement.unlocked
                                                    ? "bg-emerald-50 text-emerald-700"
                                                    : "bg-[rgba(30,42,79,0.10)] text-muted",
                                                )}
                                              >
                                                {iconGlyph ? (
                                                  <span className={cn("text-base leading-none", !achievement.unlocked && "opacity-70")}>
                                                    {iconGlyph}
                                                  </span>
                                                ) : (
                                                  <i
                                                    className={`fas ${
                                                      achievement.unlocked ? "fa-trophy" : "fa-lock"
                                                    }`}
                                                    aria-hidden="true"
                                                  />
                                                )}
                                              </div>
                                              <div className="truncate text-xs font-semibold text-text">
                                                {achievement.name}
                                              </div>
                                            </div>
                                            <div className="shrink-0 text-[11px] text-muted">
                                              {achievement.unlocked
                                                ? achievement.unlocked_at
                                                  ? new Date(achievement.unlocked_at).toLocaleDateString("pt-BR")
                                                  : "Desbloqueado"
                                                : "Bloqueado"}
                                            </div>
                                          </div>
                                        </div>
                                      )
                                    })
                                  ) : (
                                    <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                      Nenhuma conquista encontrada.
                                    </div>
                                  )}
                                </div>

                                {!achievementsState.loading &&
                                !achievementsState.error &&
                                visibleAchievements.length < achievementsState.items.length ? (
                                  <div className="py-2 text-center text-[11px] text-muted">Role para ver mais</div>
                                ) : null}
                              </div>

                              <Button asChild variant="outline" className="w-full rounded-full">
                                <Link href="/progresso" prefetch={false} onClick={() => setActivePanel(null)}>
                                  <ExternalLink className="h-4 w-4" />
                                  Abrir progresso completo
                                </Link>
                              </Button>
                            </div>
                          ) : null}

                          {item.id === "review" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <RefreshCcw className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Revisão de erros
                              </div>

                              {reviewState.loading ? (
                                <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
                                  <div className="h-3 w-28 rounded-full bg-slate-200/80 animate-pulse" />
                                  <div className="mt-2 h-4 w-44 rounded-full bg-slate-200/80 animate-pulse" />
                                  <div className="mt-4 space-y-2">
                                    <div className="h-10 rounded-lg bg-slate-200/70 animate-pulse" />
                                    <div className="h-10 rounded-lg bg-slate-200/70 animate-pulse" />
                                    <div className="h-10 rounded-lg bg-slate-200/70 animate-pulse" />
                                  </div>
                                </div>
                              ) : reviewState.error ? (
                                <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                                  {reviewState.error}
                                </div>
                              ) : reviewState.total <= 0 ? (
                                <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4">
                                  <div className="text-ui font-semibold text-text">Sem questões para revisar.</div>
                                  <div className="mt-1 text-xs text-muted">
                                    Quando você errar uma questão, ela aparece aqui para revisar depois.
                                  </div>
                                  <Button asChild variant="outline" className="mt-3 w-full rounded-full">
                                    <Link href="/questoes" prefetch={false} onClick={() => setActivePanel(null)}>
                                      Ir para questões
                                    </Link>
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <div className="rounded-lg border border-border bg-[color:var(--ds-surface)] p-3">
                                    <div className="flex items-center justify-between">
                                      <div className="text-xs font-semibold text-muted">Pendentes</div>
                                      <div className="text-[11px] font-semibold text-muted">
                                        {reviewState.total} {reviewState.total === 1 ? "questão" : "questões"}
                                      </div>
                                    </div>
                                    <div className="mt-2 grid gap-2">
                                      {reviewState.items.map((review) => (
                                        <div
                                          key={review.question_id}
                                          className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3"
                                        >
                                          <div className="line-clamp-2 text-xs font-semibold text-text">
                                            {review.text}
                                          </div>
                                          <div className="mt-1 text-[10px] text-muted">
                                            Adicionada em{" "}
                                            {review.queued_at
                                              ? new Date(review.queued_at).toLocaleDateString("pt-BR")
                                              : "—"}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                  <Button asChild className="w-full rounded-full bg-brand-gradient">
                                    <Link href="/revisao" prefetch={false} onClick={() => setActivePanel(null)}>
                                      <ExternalLink className="h-4 w-4" />
                                      Começar revisão
                                    </Link>
                                  </Button>
                                </>
                              )}
                            </div>
                          ) : null}

                          {item.id === "cronograma" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                  <CalendarDays className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                  Cronograma de estudos
                                </div>
                                <label htmlFor="right-sidebar-cronograma-contest-select" className="sr-only">
                                  Selecionar concurso
                                </label>
                                <select
                                  id="right-sidebar-cronograma-contest-select"
                                  value={cronogramaActiveContestId ?? homeActiveContestId ?? cronogramaContestOptions[0]?.id ?? ""}
                                  onChange={handleCronogramaContestChange}
                                  disabled={cronogramaContestOptions.length <= 1}
                                  className="h-8 min-w-[150px] max-w-[210px] rounded-md border border-[color:var(--ds-border)] bg-[color:var(--ds-surface)] px-2 text-[11px] font-semibold text-[color:var(--ds-text)] outline-none transition focus:border-[color:var(--ds-primary)] disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                  {cronogramaContestOptions.length ? (
                                    cronogramaContestOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.label}
                                      </option>
                                    ))
                                  ) : (
                                    <option value="">Sem concursos</option>
                                  )}
                                </select>
                              </div>
                              {cronogramaLoading ? (
                                <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
                                  <div className="h-3 w-28 rounded-full bg-slate-200/80 animate-pulse" />
                                  <div className="mt-2 h-4 w-40 rounded-full bg-slate-200/80 animate-pulse" />
                                  <div className="mt-4 space-y-3">
                                    <div className="h-2 rounded-full bg-slate-200/70 animate-pulse" />
                                    <div className="h-2 rounded-full bg-slate-200/70 animate-pulse" />
                                  </div>
                                </div>
                              ) : cronogramaError ? (
                                <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                                  {cronogramaError}
                                </div>
                              ) : !cronogramaPlan && cronogramaItems.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                                  Nenhum cronograma cadastrado ainda.
                                </div>
                              ) : (
                                <>
                                  <div className="rounded-lg border border-border bg-[color:var(--ds-surface)] p-3">
                                    <div className="flex items-center justify-between">
                                      <div className="text-xs font-semibold text-muted">Hoje</div>
                                      <div className="text-[11px] font-semibold text-muted">
                                        {todayItems.length} {todayItems.length === 1 ? "bloco" : "blocos"}
                                      </div>
                                    </div>
                                    <div
                                      className="mt-2 grid max-h-[320px] gap-2 overflow-y-auto pr-1"
                                      onScroll={handleCronogramaItemsScroll}
                                    >
                                      {visibleTodayItems.length ? (
                                        visibleTodayItems.map((item) => {
                                          const accent = typeAccentMap[item.type] ?? "bg-brand-gradient"
                                          const detail = item.target_questions
                                            ? `${item.target_questions} questoes`
                                            : typeLabelMap[item.type] ?? item.type
                                          const progress =
                                            todayItemProgressById.get(item.id) ?? {
                                              status: "pending" as TodayMetaStatus,
                                              doneValue: 0,
                                              plannedValue: 0,
                                              remainingValue: 0,
                                              unitLabel: "min",
                                            }
                                          const progressPercent = progress.plannedValue
                                            ? Math.min(
                                                100,
                                                Math.round((progress.doneValue / progress.plannedValue) * 100),
                                              )
                                            : 0
                                          return (
                                            <div
                                              key={item.id}
                                              className="rounded-md border border-border bg-[color:var(--ds-surface-2)] p-2"
                                            >
                                              <div className="flex items-start justify-between gap-3">
                                                <div className="flex min-w-0 items-start gap-2">
                                                  <div className={cn("mt-1 h-8 w-1 rounded-full", accent)} />
                                                  <div className="min-w-0">
                                                    <div className="text-xs font-semibold text-text">{item.label}</div>
                                                    <div className="text-[11px] text-muted">
                                                      {item.start_time} - {item.end_time} - {detail}
                                                    </div>
                                                    <div className="mt-2 text-[11px] text-muted">
                                                      {progress.plannedValue ? (
                                                        <>
                                                          Concluido {progress.doneValue} de {progress.plannedValue}{" "}
                                                          {progress.unitLabel}. Faltam {progress.remainingValue}{" "}
                                                          {progress.unitLabel}.
                                                        </>
                                                      ) : (
                                                        "Sem meta definida."
                                                      )}
                                                    </div>
                                                    <div className="mt-1 h-1.5 w-full rounded-full bg-[color:var(--ds-surface)]">
                                                      <div
                                                        className="h-full rounded-full bg-brand-gradient"
                                                        style={{ width: `${progressPercent}%` }}
                                                      />
                                                    </div>
                                                  </div>
                                                </div>
                                                <Button
                                                  type="button"
                                                  size="icon"
                                                  variant={progress.status === "completed" ? "default" : "outline"}
                                                  className={cn(
                                                    "h-8 w-8 rounded-full",
                                                    progress.status === "completed"
                                                      ? "bg-[color:var(--color-success-border)] text-white hover:bg-[color:var(--color-success-border)]"
                                                      : undefined,
                                                  )}
                                                  onClick={() => handleQuickRecord(item)}
                                                  disabled={progress.status === "completed"}
                                                  title={
                                                    progress.status === "completed"
                                                      ? "Meta concluída"
                                                      : "Registrar estudo"
                                                  }
                                                  aria-label={
                                                    progress.status === "completed"
                                                      ? "Meta concluída"
                                                      : "Registrar estudo"
                                                  }
                                                >
                                                  {progress.status === "completed" ? (
                                                    <CheckCircle2 className="h-4 w-4" />
                                                  ) : (
                                                    <Plus className="h-4 w-4" />
                                                  )}
                                                </Button>
                                              </div>
                                            </div>
                                          )
                                        })
                                      ) : (
                                        <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                          Nenhuma rotina planejada para hoje.
                                        </div>
                                      )}
                                    </div>
                                    {todayItems.length ? (
                                      <div className="mt-2 text-[10px] text-muted">
                                        Exibindo {visibleTodayItems.length} de {todayItems.length} blocos.
                                      </div>
                                    ) : null}
                                  </div>
                                </>
                              )}

                              <Button asChild className="w-full rounded-full">
                                <Link href="/cronograma" prefetch={false} onClick={() => setActivePanel(null)}>
                                  <ExternalLink className="h-4 w-4" />
                                  Abrir cronograma completo
                                </Link>
                              </Button>
                            </div>
                          ) : null}

                          {item.id === "ranking" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <Medal className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Ranking do concurso
                              </div>

                              {rankingState.loading ? (
                                <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3">
                                  <div className="animate-pulse space-y-2">
                                    <div className="h-3 w-24 rounded bg-[rgba(30,42,79,0.10)]" />
                                    <div className="h-4 w-48 rounded bg-[rgba(30,42,79,0.10)]" />
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                      <div className="h-16 rounded bg-[rgba(30,42,79,0.10)]" />
                                      <div className="h-16 rounded bg-[rgba(30,42,79,0.10)]" />
                                    </div>
                                  </div>
                                </div>
                              ) : rankingState.error ? (
                                <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                  {rankingState.error}
                                </div>
                              ) : rankingState.data?.contest ? (
                                <>
                                  <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3">
                                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                                      Concurso
                                    </div>
                                    <div className="mt-1 text-sm font-semibold text-text">
                                      {rankingState.data.contest.title}
                                    </div>

                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                      <div className="rounded-md border border-border bg-surface p-2">
                                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                                          Sua posição
                                        </div>
                                        <div className="mt-1 text-sm font-bold text-text">
                                          {rankingState.data.me?.position
                                            ? `#${rankingState.data.me.position}`
                                            : "—"}
                                        </div>
                                        <div className="mt-1 text-[11px] text-muted">
                                          {rankingState.data.total_users
                                            ? `${rankingState.data.total_users} pessoas`
                                            : "Sem dados"}
                                        </div>
                                      </div>

                                      <div className="rounded-md border border-border bg-surface p-2">
                                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                                          Global
                                        </div>
                                        <div className="mt-1 text-sm font-bold text-text">
                                          {rankingState.data.global?.me?.position
                                            ? `#${rankingState.data.global.me.position}`
                                            : "—"}
                                        </div>
                                        <div className="mt-1 text-[11px] text-muted">
                                          {rankingState.data.global?.total_users
                                            ? `${rankingState.data.global.total_users} pessoas`
                                            : "Sem dados"}
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  {rankingState.data.around?.length ? (
                                    <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3">
                                      <div className="text-xs font-semibold text-muted">Perto de você</div>
                                      <div className="mt-2 space-y-2">
                                        {rankingState.data.around.map((row) => {
                                          const mePos = rankingState.data?.me?.position ?? null
                                          const isMe = Boolean(
                                            rankingState.data?.me?.user_id &&
                                              row.user_id === rankingState.data.me.user_id,
                                          )
                                          const relativeLabel =
                                            mePos && row.position === mePos - 1
                                              ? "À frente"
                                              : mePos && row.position === mePos + 1
                                                ? "Atrás"
                                                : isMe
                                                  ? "Você"
                                                  : null
                                          return (
                                            <div
                                              key={row.user_id}
                                              className={cn(
                                                "flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2",
                                                isMe ? "bg-[rgba(79,107,255,0.10)]" : "bg-surface",
                                              )}
                                            >
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                  <div className="text-xs font-semibold text-text">
                                                    #{row.position}
                                                  </div>
                                                  {relativeLabel ? (
                                                    <div className="rounded-full bg-[rgba(30,42,79,0.08)] px-2 py-0.5 text-[10px] font-semibold text-muted">
                                                      {relativeLabel}
                                                    </div>
                                                  ) : null}
                                                </div>
                                                <div className="mt-1 truncate text-[11px] text-muted">
                                                  {isMe ? "Você" : row.name}
                                                </div>
                                              </div>
                                              <div className="shrink-0 text-xs font-semibold text-text">
                                                {formatMinutes(row.total_minutes)}
                                              </div>
                                            </div>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  ) : null}

                                  {rankingState.data.leaderboard?.length ? (
                                    <div className="overflow-hidden rounded-lg border border-border">
                                      <table className="w-full text-left text-xs">
                                        <thead className="bg-[color:var(--ds-surface-2)] text-muted">
                                          <tr>
                                            <th className="px-3 py-2 font-semibold">#</th>
                                            <th className="px-3 py-2 font-semibold">Aluno</th>
                                            <th className="px-3 py-2 font-semibold">Tempo</th>
                                          </tr>
                                        </thead>
                                        <tbody className="text-text">
                                          {rankingState.data.leaderboard.map((row) => {
                                            const isMe = Boolean(
                                              rankingState.data?.me?.user_id &&
                                                row.user_id === rankingState.data.me.user_id,
                                            )
                                            return (
                                              <tr
                                                key={row.user_id}
                                                className={cn(
                                                  "border-t border-border",
                                                  isMe ? "bg-[rgba(79,107,255,0.10)]" : null,
                                                )}
                                              >
                                                <td className="px-3 py-2 font-semibold">{row.position}</td>
                                                <td className="px-3 py-2">
                                                  <div className="truncate font-semibold">{row.name}</div>
                                                  {isMe ? (
                                                    <div className="mt-0.5 text-[10px] font-semibold text-[color:var(--ds-primary)]">
                                                      Você
                                                    </div>
                                                  ) : null}
                                                </td>
                                                <td className="px-3 py-2 font-semibold">
                                                  {formatMinutes(row.total_minutes)}
                                                </td>
                                              </tr>
                                            )
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                      Sem dados de ranking para este concurso ainda.
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-3 text-[11px] text-muted">
                                  Sem concurso vinculado ao seu cronograma. Abra o cronograma e associe um concurso ao
                                  planejamento.
                                </div>
                              )}
                            </div>
                          ) : null}

                          {item.id === "pomodoro" ? (
                            <div className="flex flex-col gap-3">
                              <div className="flex items-center gap-2 text-ui font-semibold text-text">
                                <Timer className="h-4 w-4 text-[color:var(--ds-primary)]" />
                                Pomodoro
                              </div>

                              <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <div className="text-xs font-semibold text-muted">
                                      {isPomodoroMode ? getPhaseLabel(pomodoroPhase) : "Pomodoro pronto"}
                                    </div>
                                    <div className="mt-1 text-3xl font-bold text-text">
                                      {formatSeconds(pomodoroSeconds)}
                                    </div>
                                    <div className="mt-2 text-xs font-semibold text-muted">
                                      {`${pomodoroConfig.focus}/${pomodoroConfig.shortBreak} — Ciclo ${pomodoroCycle} de ${pomodoroConfig.cycles}`}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    {isPomodoroMode ? (
                                      <Button
                                        className="rounded-xl"
                                        size="icon"
                                        aria-label={pomodoroRunning ? "Pausar" : "Iniciar"}
                                        onClick={handleTogglePomodoro}
                                      >
                                        {pomodoroRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                      </Button>
                                    ) : null}
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      className="rounded-xl"
                                      aria-label="Resetar"
                                      title="Resetar"
                                      onClick={() => handleResetPomodoro(isPomodoroMode)}
                                      disabled={!isPomodoroMode}
                                    >
                                      <RotateCcw className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </div>

                                <Separator className="my-3" />

                                {isPomodoroMode ? (
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                                      <Hourglass className="h-4 w-4" />
                                      {pomodoroRunning ? "Em andamento" : "Pausado"}
                                    </div>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="rounded-full"
                                      onClick={handleExitPomodoroMode}
                                    >
                                      Sair do pomodoro
                                    </Button>
                                  </div>
                                ) : (
                                  <Button className="w-full rounded-full" onClick={handleEnterPomodoro}>
                                    <Play className="h-4 w-4" />
                                    Entrar no modo pomodoro
                                  </Button>
                                )}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          })}

        </div>
        </aside>

        {isHeaderVariant ? null : (
          <Button
            type="button"
            size="icon"
            className={cn(
              "pointer-events-auto h-12 w-12 !rounded-full border-0 p-0 bg-brand-gradient text-white shadow-[0_12px_24px_rgba(92,71,255,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95",
              isSidebarOpen ? "ring-2 ring-brand-purple/20" : "",
            )}
            aria-label={isSidebarOpen ? "Fechar atalhos" : "Abrir atalhos"}
            onClick={() => setIsSidebarOpen((prev) => !prev)}
            data-tour-id="toolbox-toggle"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full">
              {isSidebarOpen ? <X className="h-4 w-4" /> : <ToolCase className="h-6 w-6" />}
            </span>
          </Button>
        )}
      </div>
    </>
  )
}
