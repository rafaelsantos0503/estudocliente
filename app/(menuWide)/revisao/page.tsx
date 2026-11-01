"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type UIEvent } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  ListChecks,
  ListFilter,
  Loader2,
  Minus,
  Play,
  Plus,
  RefreshCcw,
  Scissors,
  Search,
  StopCircle,
  Trophy,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/cn"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtSubject } from "@/lib/jwt"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import { dispatchReviewQueueUpdatedEvent } from "@/lib/review-events"
import { getStoredSession } from "@/lib/session"
import {
  getAnswerFeedbackSoundEnabled,
  playAnswerFeedbackSound,
  setAnswerFeedbackSoundEnabled,
} from "@/lib/answer-feedback-sound"

type DifficultyFilter = "easy" | "medium" | "hard"
type ReviewSortFilter = "all" | "urgent" | "recent" | "oldest"
type FilterSectionKey = "exam_board" | "subject" | "difficulty"

type ReviewQuestionOption = {
  id: string
  label: string
  text?: string | null
  image_url?: string | null
}

type ReviewQueueItem = {
  question_id: string
  text: string
  image_url?: string | null
  difficulty?: string | null
  explanation?: string | null
  explanation_image_url?: string | null
  options?: ReviewQuestionOption[]
  correct_option_id?: string | null
  queued_at: string
  wrong_count?: number | null
  contest?: { id: string; title?: string | null; image_url?: string | null } | null
  exam_board?: { id: string; name: string } | null
  subject?: { id: string; name: string } | null
  reference_year?: number | null
}

type ReviewSummary = {
  pending_count: number
  global_pending_count: number
  high_priority_count: number
  reviewed_today_count: number
  accuracy_rate_percent: number
  average_time_sec: number
  total_wrong_questions_count: number
  recent_wrong_attempts_count: number
  recurring_error_count: number
  proof_accuracy_rate_percent: number
  proof_average_time_sec: number
}

type ReviewQueueResponse = {
  data?: ReviewQueueItem[]
  summary?: Partial<ReviewSummary>
  pagination?: {
    page?: number
    total?: number
    total_pages?: number
  }
}

type ReviewContestsResponse = {
  data?: Array<{
    id: string
    title?: string | null
    image_url?: string | null
    is_ai_generated?: boolean | null
    pending_count?: number | null
  }>
}

type ExamBoardsResponse = {
  exam_boards?: Array<{ id: string; name: string; pending_count?: number | null }>
  has_more?: boolean
}

type SubjectsResponse = {
  subjects?: Array<{ id: string; name: string; pending_count?: number | null }>
  has_more?: boolean
}

type SessionMode = "BANK" | "SIMULATION" | "REVIEW"
type SessionStatus = "active" | "stopped" | "completed" | "abandoned"

type ReviewSessionQuestionPayload = {
  id: string
  type?: string | null
  text: string
  image_url?: string | null
  difficulty?: string | null
  answer_format?: string | null
  sequence_length?: number | null
  explanation?: string | null
  explanation_image_url?: string | null
  options: ReviewQuestionOption[]
  exam_board?: { id: string; name: string } | null
  contest?: { id: string; title: string } | null
  subject?: { id: string; name: string } | null
  correct_option_id?: string | null
}

type SessionBufferedItem = {
  position: number
  question: ReviewSessionQuestionPayload
}

type SessionQuestionBuffer = {
  items: SessionBufferedItem[]
  exhausted: boolean
  after_position: number | null
}

type SessionInfo = {
  id: string
  mode?: SessionMode
  status: SessionStatus
  started_at: string
  ends_at: string
  duration_sec: number
  question_count: number
}

type SessionStartResponse = {
  session: SessionInfo
  delivery_mode?: "PRELOADED" | "BUFFERED"
  questions?: SessionBufferedItem[]
  next: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
}

type SessionAnswerResponse = {
  attempt: {
    attempt_id: string
    is_correct: boolean
    correct_option_id?: string | null
    explanation?: string | null
    explanation_image_url?: string | null
  }
  session: {
    id: string
    status: "active" | "completed"
    answered_count: number
    remaining_count: number
  }
  next?: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
}

type SessionNextResponse = {
  next: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
}

type PendingAnswerSyncItem = {
  local_id: string
  session_id: string
  question_id: string
  chosen_option_id: string
  time_spent_sec: number
  retries: number
}

type SessionStopResponse = {
  ok: boolean
  session: {
    id: string
    status: SessionStatus
    total: number
    answered: number
    remaining: number
  }
}

type SessionFinishResponse = {
  ok: boolean
  session: {
    id: string
    status: SessionStatus
    total: number
    answered: number
    remaining: number
  }
  summary?: {
    total_questions: number
    total_correct: number
    total_wrong: number
  }
}

const REVIEW_PAGE_SIZE = 8
const CONTESTS_PAGE_SIZE = 24
const FILTER_OPTIONS_PAGE_SIZE = 10
const FILTERS_SCROLL_THRESHOLD_PX = 24
const REVIEW_SESSION_DURATION_SEC = 4 * 60 * 60
const REVIEW_SESSION_COUNT_OPTIONS = [10, 20, 30] as const
const SESSION_BUFFER_TARGET_SIZE = 5
const SESSION_BUFFER_REFILL_THRESHOLD = 2
const ANSWER_SYNC_RETRY_BASE_MS = 800
const ANSWER_SYNC_RETRY_MAX_MS = 30_000
const PENDING_ANSWER_OUTBOX_STORAGE_KEY = "presenq_review_answer_outbox_v1"
const PENDING_ANSWER_OUTBOX_VERSION = 1
const PENDING_ANSWER_OUTBOX_MAX_AGE_MS = 24 * 60 * 60 * 1000
const SESSION_SYNC_PENDING_STORAGE_KEY = "presenq_session_sync_pending"
const SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY = "presenq_session_finalization_nav_toast_pending"
const SESSION_FINALIZATION_PENDING_ID_KEY = "presenq_session_finalization_pending_id"
const SESSION_FINALIZATION_PENDING_USER_ID_KEY = "presenq_session_finalization_pending_user_id"
const SESSION_FINALIZATION_START_EVENT = "session:finalization:start"
const LEFT_SIDEBAR_VISIBILITY_EVENT = "qs-left-sidebar-visibility-change"

const getCurrentSessionUserId = () => {
  const session = getStoredSession()
  const token = typeof session?.accessToken === "string" ? session.accessToken : ""
  return token ? getJwtSubject(token) : null
}

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyFilter; label: string }> = [
  { value: "easy", label: "Fácil" },
  { value: "medium", label: "Médio" },
  { value: "hard", label: "Difícil" },
]

const REVIEW_SORT_OPTIONS: Array<{ value: ReviewSortFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "urgent", label: "Urgentes" },
  { value: "recent", label: "Mais recentes" },
  { value: "oldest", label: "Mais antigas" },
]

type QuestionsLimitType = "QUESTIONS_MONTHLY" | "QUESTIONS_TRIAL_TOTAL"

const QUESTION_PLAN_LIMIT_TYPES = new Set<QuestionsLimitType>([
  "QUESTIONS_MONTHLY",
  "QUESTIONS_TRIAL_TOTAL",
])

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const resolveQuestionsLimitType = (value: unknown): QuestionsLimitType | null => {
  if (value === "QUESTIONS_MONTHLY" || value === "QUESTIONS_TRIAL_TOTAL") return value
  return null
}

const resolveLimitType = (details: unknown): QuestionsLimitType | null => {
  if (!isRecord(details)) return null
  return resolveQuestionsLimitType(details.limit_type ?? details.limitType)
}

const isQuestionPlanLimitReached = (error: unknown): error is ApiError => {
  if (!(error instanceof ApiError)) return false
  const normalizedCode = String(error.code ?? "").trim().toUpperCase()
  if (normalizedCode === "PLAN_LIMIT_REACHED") {
    const limitType = resolveLimitType(error.details)
    return limitType ? QUESTION_PLAN_LIMIT_TYPES.has(limitType) : true
  }
  const normalizedMessage = String(error.message ?? "").trim().toLowerCase()
  return normalizedMessage === "plan limit reached"
}

const DEFAULT_FILTER_OPEN_STATE: Record<FilterSectionKey, boolean> = {
  exam_board: true,
  subject: true,
  difficulty: true,
}

const useDebouncedValue = (value: string, delayMs = 350) => {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timeout)
  }, [value, delayMs])
  return debounced
}

type PendingAnswerOutboxPayload = {
  version: number
  updated_at: number
  items: PendingAnswerSyncItem[]
}

const normalizePendingAnswerSyncItem = (
  value: unknown,
  index: number,
): PendingAnswerSyncItem | null => {
  if (!value || typeof value !== "object") return null
  const row = value as Partial<PendingAnswerSyncItem>
  if (
    typeof row.session_id !== "string" ||
    row.session_id.trim().length === 0 ||
    typeof row.question_id !== "string" ||
    row.question_id.trim().length === 0 ||
    typeof row.chosen_option_id !== "string" ||
    row.chosen_option_id.trim().length === 0
  ) {
    return null
  }

  const timeSpentRaw = Number(row.time_spent_sec ?? 0)
  const retriesRaw = Number(row.retries ?? 0)
  const normalizedTimeSpent = Number.isFinite(timeSpentRaw) ? Math.max(0, Math.trunc(timeSpentRaw)) : 0
  const normalizedRetries = Number.isFinite(retriesRaw) ? Math.max(0, Math.trunc(retriesRaw)) : 0

  return {
    local_id:
      typeof row.local_id === "string" && row.local_id.trim().length > 0
        ? row.local_id
        : `${row.session_id}:${row.question_id}:restored:${index}`,
    session_id: row.session_id,
    question_id: row.question_id,
    chosen_option_id: row.chosen_option_id,
    time_spent_sec: normalizedTimeSpent,
    retries: normalizedRetries,
  }
}

const readPendingAnswerOutbox = (): PendingAnswerSyncItem[] => {
  if (typeof window === "undefined") return []
  const raw = window.localStorage.getItem(PENDING_ANSWER_OUTBOX_STORAGE_KEY)
  if (!raw) return []

  try {
    const parsed = JSON.parse(raw) as PendingAnswerOutboxPayload | PendingAnswerSyncItem[]
    const payload = Array.isArray(parsed)
      ? ({ version: 0, updated_at: Date.now(), items: parsed } as PendingAnswerOutboxPayload)
      : parsed

    if (!Array.isArray(payload.items)) return []
    if (
      typeof payload.updated_at === "number" &&
      Number.isFinite(payload.updated_at) &&
      Date.now() - payload.updated_at > PENDING_ANSWER_OUTBOX_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(PENDING_ANSWER_OUTBOX_STORAGE_KEY)
      return []
    }

    return payload.items
      .map((item, index) => normalizePendingAnswerSyncItem(item, index))
      .filter((item): item is PendingAnswerSyncItem => item !== null)
  } catch {
    return []
  }
}

const writePendingAnswerOutbox = (items: PendingAnswerSyncItem[]) => {
  if (typeof window === "undefined") return
  if (!items.length) {
    window.localStorage.removeItem(PENDING_ANSWER_OUTBOX_STORAGE_KEY)
    return
  }

  const payload: PendingAnswerOutboxPayload = {
    version: PENDING_ANSWER_OUTBOX_VERSION,
    updated_at: Date.now(),
    items,
  }
  window.localStorage.setItem(PENDING_ANSWER_OUTBOX_STORAGE_KEY, JSON.stringify(payload))
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error) return error.message || fallback
  return fallback
}

const toInt = (value: unknown) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.floor(parsed))
}

const resolvePendingCount = (value: { pendingCount?: number | null; pending_count?: number | null }) => {
  const rawValue = value.pendingCount ?? value.pending_count
  return typeof rawValue === "number" && Number.isFinite(rawValue) ? Math.max(0, Math.trunc(rawValue)) : null
}

const toggleFromList = <T extends string>(list: T[], value: T) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value]

const reconcileSelectedIds = (current: string[], allowedIds: Set<string>) => {
  const next = current.filter((id) => allowedIds.has(id))
  if (next.length === current.length && next.every((id, index) => id === current[index])) {
    return current
  }
  return next
}

const contestInitial = (name: string) => {
  const normalized = name.trim()
  if (!normalized) return "C"
  return normalized[0]?.toUpperCase() ?? "C"
}

const normalizeContestName = (value?: string | null) => {
  const normalized = value?.trim()
  if (!normalized) return null
  return normalized.toLocaleUpperCase("pt-BR")
}

const difficultyMeta = (value?: string | null) => {
  const normalized = (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_")
  if (normalized === "easy" || normalized === "facil")
    return { label: "Fácil", className: "border-emerald-300 bg-emerald-50 text-emerald-700" }
  if (normalized === "medium" || normalized === "medio")
    return { label: "Médio", className: "border-amber-300 bg-amber-50 text-amber-700" }
  if (normalized === "hard" || normalized === "dificil" || normalized === "very_hard" || normalized === "muito_dificil")
    return { label: "Difícil", className: "border-rose-300 bg-rose-50 text-rose-700" }
  return { label: "Nível não informado", className: "border-border bg-[color:var(--ds-surface-2)] text-muted" }
}

const getBufferedItemsFromResponse = (response: {
  next?: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
}): SessionBufferedItem[] => {
  if (response.buffer?.items?.length) {
    return response.buffer.items
  }
  return response.next ? [response.next] : []
}

const mergeBufferedItems = (base: SessionBufferedItem[], incoming: SessionBufferedItem[]): SessionBufferedItem[] => {
  if (incoming.length === 0) return base
  const byPosition = new Map<number, SessionBufferedItem>()
  for (const item of base) {
    byPosition.set(item.position, item)
  }
  for (const item of incoming) {
    if (!byPosition.has(item.position)) {
      byPosition.set(item.position, item)
    }
  }
  return Array.from(byPosition.values()).sort((a, b) => a.position - b.position)
}

const buildSessionNextPath = (sessionId: string, options?: { limit?: number; afterPosition?: number | null }): string => {
  const params = new URLSearchParams()
  if (options?.limit && options.limit > 0) {
    params.set("limit", String(options.limit))
  }
  if (typeof options?.afterPosition === "number" && options.afterPosition > 0) {
    params.set("after_position", String(options.afterPosition))
  }
  const query = params.toString()
  return query ? `/sessions/${sessionId}/next?${query}` : `/sessions/${sessionId}/next`
}

const formatQueuedDate = (value: string) => {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
}

const formatAverageTimeLabel = (value: number) => {
  const seconds = Math.max(0, Math.round(value))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  return `${minutes}m ${remaining}s`
}

/** Mínimo de erros para uma questão ser considerada urgente (deve ser igual ao servidor). */
const URGENT_WRONG_COUNT_THRESHOLD = 4

const isHighPriorityReviewItem = (wrongCount: number | null | undefined) => {
  return (wrongCount ?? 0) >= URGENT_WRONG_COUNT_THRESHOLD
}

const formatPercentLabel = (value: number) => {
  const normalized = Number.isFinite(value) ? Math.max(0, value) : 0
  const hasDecimal = Math.abs(normalized % 1) > 0
  return `${normalized.toLocaleString("pt-BR", {
    minimumFractionDigits: hasDecimal ? 1 : 0,
    maximumFractionDigits: 1,
  })}%`
}

export default function RevisaoPage() {
  const searchParams = useSearchParams()
  const cameFromProgresso = searchParams.get("origin") === "progresso"

  const [questionSearch, setQuestionSearch] = useState("")
  const debouncedQuestionSearch = useDebouncedValue(questionSearch, 320)
  const [sortFilter, setSortFilter] = useState<ReviewSortFilter>("all")

  const [selectedContestId, setSelectedContestId] = useState<string | null>(null)
  const [selectedExamBoardIds, setSelectedExamBoardIds] = useState<string[]>([])
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  const [selectedDifficulties, setSelectedDifficulties] = useState<DifficultyFilter[]>([])
  const [isFilterOpen, setIsFilterOpen] = useState<Record<FilterSectionKey, boolean>>(DEFAULT_FILTER_OPEN_STATE)
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false)

  const [contests, setContests] = useState<
    Array<{ id: string; name: string; imageUrl: string | null; pendingCount: number; isAiGenerated: boolean }>
  >([])
  const [contestsLoading, setContestsLoading] = useState(true)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [brokenTopContestImages, setBrokenTopContestImages] = useState<Record<string, boolean>>({})
  const [brokenContestImages, setBrokenContestImages] = useState<Record<string, boolean>>({})

  const [examBoards, setExamBoards] = useState<Array<{ id: string; name: string; pendingCount?: number | null }>>([])
  const [examBoardSearch, setExamBoardSearch] = useState("")
  const debouncedExamBoardSearch = useDebouncedValue(examBoardSearch, 350)
  const [examBoardsLoading, setExamBoardsLoading] = useState(true)
  const [examBoardsLoadingMore, setExamBoardsLoadingMore] = useState(false)
  const [examBoardsError, setExamBoardsError] = useState<string | null>(null)
  const [examBoardsPage, setExamBoardsPage] = useState(1)
  const [examBoardsHasMore, setExamBoardsHasMore] = useState(true)

  const [subjects, setSubjects] = useState<Array<{ id: string; name: string; pendingCount?: number | null }>>([])
  const [subjectSearch, setSubjectSearch] = useState("")
  const debouncedSubjectSearch = useDebouncedValue(subjectSearch, 350)
  const [subjectsLoading, setSubjectsLoading] = useState(true)
  const [subjectsLoadingMore, setSubjectsLoadingMore] = useState(false)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [subjectsPage, setSubjectsPage] = useState(1)
  const [subjectsHasMore, setSubjectsHasMore] = useState(true)

  const [page, setPage] = useState(1)
  const [questions, setQuestions] = useState<ReviewQueueItem[]>([])
  const [summary, setSummary] = useState<ReviewSummary>({
    pending_count: 0,
    global_pending_count: 0,
    high_priority_count: 0,
    reviewed_today_count: 0,
    accuracy_rate_percent: 0,
    average_time_sec: 0,
    total_wrong_questions_count: 0,
    recent_wrong_attempts_count: 0,
    recurring_error_count: 0,
    proof_accuracy_rate_percent: 0,
    proof_average_time_sec: 0,
  })
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null)
  const [selectedOptionByQuestionId, setSelectedOptionByQuestionId] = useState<Record<string, string | null>>({})
  const [revealAnswerByQuestionId, setRevealAnswerByQuestionId] = useState<Record<string, boolean>>({})

  const [isSetupSheetOpen, setIsSetupSheetOpen] = useState(false)
  const [setupStep, setSetupStep] = useState<1 | 2 | 3>(1)
  const [setupContestIds, setSetupContestIds] = useState<string[]>([])
  const [setupExamBoardIds, setSetupExamBoardIds] = useState<string[]>([])
  const [setupSubjectIds, setSetupSubjectIds] = useState<string[]>([])
  const [setupUseAllExamBoards, setSetupUseAllExamBoards] = useState(false)
  const [setupUseAllSubjects, setSetupUseAllSubjects] = useState(false)
  const [setupDifficulties, setSetupDifficulties] = useState<DifficultyFilter[]>([])
  const [setupAvailableCount, setSetupAvailableCount] = useState(0)
  const [setupAvailableLoading, setSetupAvailableLoading] = useState(false)
  const [setupAvailableError, setSetupAvailableError] = useState<string | null>(null)
  const [setupQuestionCount, setSetupQuestionCount] = useState(0)
  const [setupStartError, setSetupStartError] = useState<string | null>(null)
  const [isQuotaLimitModalOpen, setIsQuotaLimitModalOpen] = useState(false)
  const [startingSession, setStartingSession] = useState(false)

  const [setupModalExamBoards, setSetupModalExamBoards] = useState<
    Array<{ id: string; name: string; pendingCount?: number | null }>
  >([])
  const [setupModalExamBoardsLoading, setSetupModalExamBoardsLoading] = useState(false)
  const [setupModalExamBoardsRefreshing, setSetupModalExamBoardsRefreshing] = useState(false)
  const [setupModalSubjects, setSetupModalSubjects] = useState<
    Array<{ id: string; name: string; pendingCount?: number | null }>
  >([])
  const [setupModalSubjectsLoading, setSetupModalSubjectsLoading] = useState(false)
  const [setupModalSubjectsRefreshing, setSetupModalSubjectsRefreshing] = useState(false)
  const [setupContestSearch, setSetupContestSearch] = useState("")
  const [setupExamBoardSearch, setSetupExamBoardSearch] = useState("")
  const [setupSubjectSearch, setSetupSubjectSearch] = useState("")
  const debouncedSetupExamBoardSearch = useDebouncedValue(setupExamBoardSearch, 300)
  const debouncedSetupSubjectSearch = useDebouncedValue(setupSubjectSearch, 300)
  const [setupDifficultyCounts, setSetupDifficultyCounts] = useState<Record<DifficultyFilter, number>>({
    easy: 0,
    medium: 0,
    hard: 0,
  })
  const [setupDifficultyCountsLoading, setSetupDifficultyCountsLoading] = useState(false)

  const [sessionView, setSessionView] = useState<"list" | "active" | "summary">("list")
  const [activeSession, setActiveSession] = useState<SessionInfo | null>(null)
  const [activeItem, setActiveItem] = useState<SessionBufferedItem | null>(null)
  const [questionQueue, setQuestionQueue] = useState<SessionBufferedItem[]>([])
  const [isPreloadedSession, setIsPreloadedSession] = useState(false)
  const [activeSelectedOptionId, setActiveSelectedOptionId] = useState<string | null>(null)
  const [activeAttempt, setActiveAttempt] = useState<SessionAnswerResponse["attempt"] | null>(null)
  const [questionStartedAtMs, setQuestionStartedAtMs] = useState<number>(0)
  const [sessionAnsweredCount, setSessionAnsweredCount] = useState(0)
  const [sessionCorrectCount, setSessionCorrectCount] = useState(0)
  const [sessionWrongCount, setSessionWrongCount] = useState(0)
  const [sessionRuntimeError, setSessionRuntimeError] = useState<string | null>(null)
  const [pendingAnswerSyncError, setPendingAnswerSyncError] = useState<string | null>(null)
  const [submittingAnswer, setSubmittingAnswer] = useState(false)
  const [advancingQuestion, setAdvancingQuestion] = useState(false)
  const [stoppingSession, setStoppingSession] = useState(false)
  const [finishingSession, setFinishingSession] = useState(false)
  const [isFinalizingView, setIsFinalizingView] = useState(false)
  const [finalizeStatus, setFinalizeStatus] = useState<"idle" | "loading" | "success" | "error">("idle")
  const [finalizeSummary, setFinalizeSummary] = useState<SessionFinishResponse["summary"] | null>(null)
  const [finalizeError, setFinalizeError] = useState<string | null>(null)
  const [isAnswerSoundEnabled, setIsAnswerSoundEnabled] = useState(getAnswerFeedbackSoundEnabled)
  const [eliminatedOptionIds, setEliminatedOptionIds] = useState<Set<string>>(new Set())
  const [summaryStats, setSummaryStats] = useState<{
    answered: number
    correct: number
    wrong: number
    total: number
  } | null>(null)

  const contestCarouselRef = useRef<HTMLDivElement | null>(null)
  const allContestsButtonRef = useRef<HTMLButtonElement | null>(null)
  const contestButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const examBoardsLoadMoreLockRef = useRef(false)
  const subjectsLoadMoreLockRef = useRef(false)
  const setupExamBoardsRequestIdRef = useRef(0)
  const setupSubjectsRequestIdRef = useRef(0)
  const setupExamBoardsHydratedRef = useRef(false)
  const setupSubjectsHydratedRef = useRef(false)
  const activeSessionIdRef = useRef<string | null>(null)
  const questionQueueRef = useRef<SessionBufferedItem[]>([])
  const queueRefillInFlightRef = useRef(false)
  const queueRefillExhaustedRef = useRef(false)
  const pendingAnswerQueueRef = useRef<PendingAnswerSyncItem[]>([])
  const pendingAnswerSyncInFlightRef = useRef(false)
  const pendingAnswerRetryTimerRef = useRef<number | null>(null)
  const confirmedQuestionIdRef = useRef<string | null>(null)
  const stopInFlightRef = useRef(false)
  const finishInFlightRef = useRef(false)
  const isFinalizationLoadingRef = useRef(false)
  const explanationRef = useRef<HTMLDivElement | null>(null)
  const [contestCanScrollLeft, setContestCanScrollLeft] = useState(false)
  const [contestCanScrollRight, setContestCanScrollRight] = useState(false)

  const examBoardFilterKey = useMemo(() => [...selectedExamBoardIds].sort().join(","), [selectedExamBoardIds])
  const subjectFilterKey = useMemo(() => [...selectedSubjectIds].sort().join(","), [selectedSubjectIds])
  const difficultyFilterKey = useMemo(() => [...selectedDifficulties].sort().join(","), [selectedDifficulties])

  const orderedContests = useMemo(() => contests, [contests])

  useEffect(() => {
    if (activeAttempt?.explanation && explanationRef.current) {
      setTimeout(() => {
        explanationRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      }, 100)
    }
  }, [activeAttempt])

  useEffect(() => {
    if (activeItem) {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }, [activeItem?.position])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(LEFT_SIDEBAR_VISIBILITY_EVENT, { detail: { hidden: false } }))
    return () => {
      window.dispatchEvent(new CustomEvent(LEFT_SIDEBAR_VISIBILITY_EVENT, { detail: { hidden: false } }))
    }
  }, [])

  const updateContestCarouselState = useCallback(() => {
    const element = contestCarouselRef.current
    if (!element) {
      setContestCanScrollLeft(false)
      setContestCanScrollRight(false)
      return
    }
    const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth)
    setContestCanScrollLeft(element.scrollLeft > 8)
    setContestCanScrollRight(element.scrollLeft < maxScrollLeft - 8)
  }, [])

  const scrollContestsBy = (direction: "left" | "right") => {
    const element = contestCarouselRef.current
    if (!element) return
    const amount = Math.max(240, Math.floor(element.clientWidth * 0.72))
    element.scrollBy({ left: direction === "right" ? amount : -amount, behavior: "smooth" })
  }

  const handleExamBoardsScroll = (event: UIEvent<HTMLDivElement>) => {
    if (examBoardsLoading || examBoardsLoadingMore || !examBoardsHasMore || examBoardsLoadMoreLockRef.current) return
    const target = event.currentTarget
    const distanceToBottom = target.scrollHeight - target.scrollTop - target.clientHeight
    if (distanceToBottom <= FILTERS_SCROLL_THRESHOLD_PX) {
      examBoardsLoadMoreLockRef.current = true
      setExamBoardsPage((current) => current + 1)
    }
  }

  const handleSubjectsScroll = (event: UIEvent<HTMLDivElement>) => {
    if (subjectsLoading || subjectsLoadingMore || !subjectsHasMore || subjectsLoadMoreLockRef.current) return
    const target = event.currentTarget
    const distanceToBottom = target.scrollHeight - target.scrollTop - target.clientHeight
    if (distanceToBottom <= FILTERS_SCROLL_THRESHOLD_PX) {
      subjectsLoadMoreLockRef.current = true
      setSubjectsPage((current) => current + 1)
    }
  }

  const loadReviewPage = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(REVIEW_PAGE_SIZE),
      })
      if (debouncedQuestionSearch.trim().length > 0) params.set("q", debouncedQuestionSearch.trim())
      if (selectedContestId) params.set("contest_id", selectedContestId)
      if (selectedExamBoardIds.length > 0) params.set("exam_board_ids", selectedExamBoardIds.join(","))
      if (selectedSubjectIds.length > 0) params.set("subject_ids", selectedSubjectIds.join(","))
      if (selectedDifficulties.length > 0) params.set("difficulties", selectedDifficulties.join(","))
      params.set("sort", sortFilter === "all" ? "recent" : sortFilter)

      const response = await apiFetch<ReviewQueueResponse>(`/review?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      })

      const nextQuestions = Array.isArray(response.data) ? response.data : []
      const nextTotal = Number(response.pagination?.total ?? 0)
      const nextTotalPages = Number(response.pagination?.total_pages ?? 0)

      setQuestions(nextQuestions)
      setTotal(Number.isFinite(nextTotal) ? Math.max(0, Math.trunc(nextTotal)) : 0)
      setTotalPages(Number.isFinite(nextTotalPages) ? Math.max(0, Math.trunc(nextTotalPages)) : 0)
      setSummary({
        pending_count: toInt(response.summary?.pending_count ?? nextTotal),
        global_pending_count: toInt(response.summary?.global_pending_count ?? nextTotal),
        high_priority_count: toInt(response.summary?.high_priority_count ?? 0),
        reviewed_today_count: toInt(response.summary?.reviewed_today_count ?? 0),
        accuracy_rate_percent: Number(response.summary?.accuracy_rate_percent ?? 0) || 0,
        average_time_sec: toInt(response.summary?.average_time_sec ?? 0),
        total_wrong_questions_count: toInt(
          response.summary?.total_wrong_questions_count ?? response.summary?.global_pending_count ?? nextTotal
        ),
        recent_wrong_attempts_count: toInt(response.summary?.recent_wrong_attempts_count ?? 0),
        recurring_error_count: toInt(response.summary?.recurring_error_count ?? 0),
        proof_accuracy_rate_percent:
          Number(response.summary?.proof_accuracy_rate_percent ?? response.summary?.accuracy_rate_percent ?? 0) || 0,
        proof_average_time_sec: toInt(
          response.summary?.proof_average_time_sec ?? response.summary?.average_time_sec ?? 0
        ),
      })
      setExpandedQuestionId(null)
      setSelectedOptionByQuestionId({})
      setRevealAnswerByQuestionId({})
    } catch (requestError) {
      setQuestions([])
      setTotal(0)
      setTotalPages(0)
      setSummary({
        pending_count: 0,
        global_pending_count: 0,
        high_priority_count: 0,
        reviewed_today_count: 0,
        accuracy_rate_percent: 0,
        average_time_sec: 0,
        total_wrong_questions_count: 0,
        recent_wrong_attempts_count: 0,
        recurring_error_count: 0,
        proof_accuracy_rate_percent: 0,
        proof_average_time_sec: 0,
      })
      setError(getErrorMessage(requestError, "Não foi possível carregar a fila de revisão."))
    } finally {
      setLoading(false)
    }
  }, [
    page,
    debouncedQuestionSearch,
    selectedContestId,
    selectedExamBoardIds,
    selectedSubjectIds,
    selectedDifficulties,
    sortFilter,
  ])

  useEffect(() => {
    void loadReviewPage()
  }, [loadReviewPage, reloadToken])

  useEffect(() => {
    if (loading || error) return
    dispatchReviewQueueUpdatedEvent({ total: summary.global_pending_count })
  }, [loading, error, summary.global_pending_count])

  useEffect(() => {
    if (loading) return
    if (totalPages <= 0) return
    if (page <= totalPages) return
    setPage(totalPages)
  }, [loading, page, totalPages])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    setContestsLoading(true)
    setContestsError(null)

    const params = new URLSearchParams({
      page_size: String(CONTESTS_PAGE_SIZE),
    })
    if (selectedExamBoardIds.length > 0) params.set("exam_board_ids", selectedExamBoardIds.join(","))
    if (selectedSubjectIds.length > 0) params.set("subject_ids", selectedSubjectIds.join(","))
    if (selectedDifficulties.length > 0) params.set("difficulties", selectedDifficulties.join(","))

    apiFetch<ReviewContestsResponse>(`/review/filters/contests?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const items = (response.data ?? []).map((contest) => {
          const pendingCount = Number(contest.pending_count ?? 0)
          return {
            id: contest.id,
            name: contest.title?.trim() || "Concurso",
            imageUrl: resolveImageUrl(contest.image_url ?? null),
            isAiGenerated: Boolean(contest.is_ai_generated),
            pendingCount: Number.isFinite(pendingCount) ? Math.max(0, Math.trunc(pendingCount)) : 0,
          }
        })
        setContests(items)
        setSelectedContestId((current) => (current && !items.some((contest) => contest.id === current) ? null : current))
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setContests([])
        setContestsError(getErrorMessage(requestError, "Falha ao carregar concursos."))
      })
      .finally(() => {
        if (cancelled) return
        setContestsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [examBoardFilterKey, subjectFilterKey, difficultyFilterKey, reloadToken, selectedExamBoardIds, selectedSubjectIds, selectedDifficulties])

  useEffect(() => {
    if (!examBoardsLoadingMore) {
      examBoardsLoadMoreLockRef.current = false
    }
  }, [examBoardsLoadingMore])

  useEffect(() => {
    if (!subjectsLoadingMore) {
      subjectsLoadMoreLockRef.current = false
    }
  }, [subjectsLoadingMore])

  useEffect(() => {
    questionQueueRef.current = questionQueue
  }, [questionQueue])

  useEffect(() => {
    isFinalizationLoadingRef.current = isFinalizingView && finalizeStatus === "loading"
  }, [isFinalizingView, finalizeStatus])

  useEffect(() => {
    return () => {
      if (!isFinalizationLoadingRef.current) return
      // As flags já foram setadas no início da finalização; este bloco é um
      // fallback para o caso de o setItem inicial ter falhado.
      try {
        const pendingSessionId = activeSessionIdRef.current
        const pendingUserId = getCurrentSessionUserId()
        window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
        window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
        if (pendingSessionId) {
          window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, pendingSessionId)
        }
        if (pendingUserId) {
          window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, pendingUserId)
        }
      } catch {
        // best effort
      }
    }
  }, [])

  useEffect(() => {
    activeSessionIdRef.current = activeSession?.id ?? null
  }, [activeSession?.id])

  useEffect(() => {
    return () => {
      if (pendingAnswerRetryTimerRef.current !== null) {
        window.clearTimeout(pendingAnswerRetryTimerRef.current)
        pendingAnswerRetryTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    setExamBoards([])
    setExamBoardsPage(1)
    setExamBoardsHasMore(true)
    setExamBoardsError(null)
    setExamBoardsLoadingMore(false)
  }, [selectedContestId, subjectFilterKey, debouncedExamBoardSearch])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const isLoadingMore = examBoardsPage > 1
    if (isLoadingMore) {
      setExamBoardsLoadingMore(true)
    } else {
      setExamBoardsLoading(true)
      setExamBoardsError(null)
    }

    const params = new URLSearchParams({
      page: String(examBoardsPage),
      page_size: String(FILTER_OPTIONS_PAGE_SIZE),
      mode: "review",
    })
    if (selectedContestId) params.set("contest_id", selectedContestId)
    if (selectedSubjectIds.length > 0) params.set("subject_ids", selectedSubjectIds.join(","))
    if (debouncedExamBoardSearch.trim().length > 0) params.set("q", debouncedExamBoardSearch.trim())

    apiFetch<ExamBoardsResponse>(`/filters/exam-boards?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const incoming = Array.isArray(response.exam_boards) ? response.exam_boards : []
        setExamBoards((current) => {
          const base = isLoadingMore ? current : []
          const map = new Map<string, { id: string; name: string; pendingCount?: number | null }>()
          for (const item of [...base, ...incoming]) {
            if (!item?.id) continue
            const pendingCount = resolvePendingCount(item)
            map.set(item.id, { id: item.id, name: item.name ?? "Banca", pendingCount: pendingCount ?? null })
          }
          return Array.from(map.values())
        })
        setExamBoardsHasMore(response.has_more === true)
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setExamBoardsError(getErrorMessage(requestError, "Falha ao carregar bancas."))
        if (!isLoadingMore) setExamBoards([])
      })
      .finally(() => {
        if (cancelled) return
        setExamBoardsLoading(false)
        setExamBoardsLoadingMore(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [examBoardsPage, selectedContestId, subjectFilterKey, selectedSubjectIds, debouncedExamBoardSearch])

  useEffect(() => {
    setSubjects([])
    setSubjectsPage(1)
    setSubjectsHasMore(true)
    setSubjectsError(null)
    setSubjectsLoadingMore(false)
  }, [selectedContestId, examBoardFilterKey, debouncedSubjectSearch])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const isLoadingMore = subjectsPage > 1
    if (isLoadingMore) {
      setSubjectsLoadingMore(true)
    } else {
      setSubjectsLoading(true)
      setSubjectsError(null)
    }

    const params = new URLSearchParams({
      page: String(subjectsPage),
      page_size: String(FILTER_OPTIONS_PAGE_SIZE),
      mode: "review",
    })
    if (selectedContestId) params.set("contest_id", selectedContestId)
    if (selectedExamBoardIds.length > 0) params.set("exam_board_ids", selectedExamBoardIds.join(","))
    if (debouncedSubjectSearch.trim().length > 0) params.set("q", debouncedSubjectSearch.trim())

    apiFetch<SubjectsResponse>(`/filters/subjects?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const incoming = Array.isArray(response.subjects) ? response.subjects : []
        setSubjects((current) => {
          const base = isLoadingMore ? current : []
          const map = new Map<string, { id: string; name: string; pendingCount?: number | null }>()
          for (const item of [...base, ...incoming]) {
            if (!item?.id) continue
            const pendingCount = resolvePendingCount(item)
            map.set(item.id, { id: item.id, name: item.name ?? "Disciplina", pendingCount: pendingCount ?? null })
          }
          return Array.from(map.values())
        })
        setSubjectsHasMore(response.has_more === true)
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setSubjectsError(getErrorMessage(requestError, "Falha ao carregar disciplinas."))
        if (!isLoadingMore) setSubjects([])
      })
      .finally(() => {
        if (cancelled) return
        setSubjectsLoading(false)
        setSubjectsLoadingMore(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [subjectsPage, selectedContestId, examBoardFilterKey, selectedExamBoardIds, debouncedSubjectSearch])

  useEffect(() => {
    setPage(1)
  }, [
    selectedContestId,
    examBoardFilterKey,
    subjectFilterKey,
    difficultyFilterKey,
    debouncedQuestionSearch,
    sortFilter,
  ])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => updateContestCarouselState())
    return () => window.cancelAnimationFrame(frame)
  }, [updateContestCarouselState, orderedContests.length, selectedContestId, contestsLoading])

  useEffect(() => {
    const handleResize = () => updateContestCarouselState()
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [updateContestCarouselState])

  const clearFilters = () => {
    setQuestionSearch("")
    setSelectedContestId(null)
    setSelectedExamBoardIds([])
    setSelectedSubjectIds([])
    setSelectedDifficulties([])
    setSortFilter("all")
    setExamBoardSearch("")
    setSubjectSearch("")
    setPage(1)
  }

  const toggleQuestionExpansion = (questionId: string) =>
    setExpandedQuestionId((current) => (current === questionId ? null : questionId))
  const handleSelectOption = (questionId: string, optionId: string) =>
    setSelectedOptionByQuestionId((current) => ({ ...current, [questionId]: optionId }))
  const handleToggleRevealAnswer = (questionId: string) =>
    setRevealAnswerByQuestionId((current) => ({ ...current, [questionId]: !current[questionId] }))

  const getSetupReviewParams = useCallback((options?: { difficulties?: DifficultyFilter[] | null }) => {
    const params = new URLSearchParams({
      page: "1",
      page_size: "1",
      sort: "recent",
    })
    const shouldFilterExamBoards = setupExamBoardIds.length > 0 && !setupUseAllExamBoards
    const shouldFilterSubjects = setupSubjectIds.length > 0 && !setupUseAllSubjects
    const difficulties =
      options?.difficulties === undefined ? setupDifficulties : options.difficulties
    if (setupContestIds.length > 0) params.set("contest_ids", setupContestIds.join(","))
    if (shouldFilterExamBoards) params.set("exam_board_ids", setupExamBoardIds.join(","))
    if (shouldFilterSubjects) params.set("subject_ids", setupSubjectIds.join(","))
    if (difficulties && difficulties.length > 0) params.set("difficulties", difficulties.join(","))
    return params
  }, [setupContestIds, setupExamBoardIds, setupSubjectIds, setupUseAllExamBoards, setupUseAllSubjects, setupDifficulties])

  const refreshSetupAvailability = useCallback(async () => {
    if (!isSetupSheetOpen) return
    setSetupAvailableLoading(true)
    setSetupAvailableError(null)
    try {
      const params = getSetupReviewParams()
      const response = await apiFetch<ReviewQueueResponse>(`/review?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      })
      const nextTotal = Number(response.pagination?.total ?? response.summary?.pending_count ?? 0)
      const normalized = Number.isFinite(nextTotal) ? Math.max(0, Math.trunc(nextTotal)) : 0
      setSetupAvailableCount(normalized)
      setSetupQuestionCount((current) => {
        if (normalized <= 0) return 0
        if (!current || current <= 0) return normalized
        return Math.min(current, normalized)
      })
    } catch (requestError) {
      setSetupAvailableCount(0)
      setSetupQuestionCount(0)
      setSetupAvailableError(
        getErrorMessage(requestError, "Nao foi possivel atualizar a disponibilidade para a sessao.")
      )
    } finally {
      setSetupAvailableLoading(false)
    }
  }, [getSetupReviewParams, isSetupSheetOpen])

  useEffect(() => {
    if (!isSetupSheetOpen) return
    void refreshSetupAvailability()
  }, [isSetupSheetOpen, refreshSetupAvailability])

  useEffect(() => {
    if (!isSetupSheetOpen) return

    let cancelled = false
    const controller = new AbortController()
    setSetupDifficultyCountsLoading(true)

    Promise.all(
      DIFFICULTY_OPTIONS.map(async (option) => {
        const params = getSetupReviewParams({ difficulties: [option.value] })
        const response = await apiFetch<ReviewQueueResponse>(`/review?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        })
        const total = Number(response.pagination?.total ?? response.summary?.pending_count ?? 0)
        const normalized = Number.isFinite(total) ? Math.max(0, Math.trunc(total)) : 0
        return [option.value, normalized] as const
      }),
    )
      .then((entries) => {
        if (cancelled) return
        const nextCounts: Record<DifficultyFilter, number> = { easy: 0, medium: 0, hard: 0 }
        for (const [difficulty, count] of entries) {
          nextCounts[difficulty] = count
        }
        setSetupDifficultyCounts(nextCounts)
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setSetupDifficultyCounts({ easy: 0, medium: 0, hard: 0 })
      })
      .finally(() => {
        if (cancelled) return
        setSetupDifficultyCountsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [getSetupReviewParams, isSetupSheetOpen])

  useEffect(() => {
    if (!isSetupSheetOpen) return
    const requestId = ++setupExamBoardsRequestIdRef.current
    const controller = new AbortController()
    const searchTerm = debouncedSetupExamBoardSearch.trim()
    const isInitialLoad = !setupExamBoardsHydratedRef.current
    if (isInitialLoad) {
      setSetupModalExamBoardsLoading(true)
    } else {
      setSetupModalExamBoardsRefreshing(true)
    }

    const params = new URLSearchParams({ page: "1", page_size: "80", mode: "review" })
    const shouldFilterSubjects = setupSubjectIds.length > 0 && !setupUseAllSubjects
    if (setupContestIds.length > 0) params.set("contest_ids", setupContestIds.join(","))
    if (shouldFilterSubjects) params.set("subject_ids", setupSubjectIds.join(","))
    if (searchTerm) params.set("q", searchTerm)

    apiFetch<ExamBoardsResponse>(`/filters/exam-boards?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (requestId !== setupExamBoardsRequestIdRef.current) return
        setupExamBoardsHydratedRef.current = true
        const nextBoards = (Array.isArray(res.exam_boards) ? res.exam_boards : []).map((board) => ({
          id: board.id,
          name: board.name ?? "Banca",
          pendingCount: board.pending_count ?? null,
        }))
        setSetupModalExamBoards(nextBoards)

        const canReconcileSelection = searchTerm.length === 0 && res.has_more !== true
        if (canReconcileSelection) {
          const allowedIds = new Set(nextBoards.map((item) => item.id))
          setSetupExamBoardIds((current) => reconcileSelectedIds(current, allowedIds))
          if (nextBoards.length === 0) {
            setSetupUseAllExamBoards(false)
          }
        }
      })
      .catch((requestError) => {
        if (requestId !== setupExamBoardsRequestIdRef.current) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setupExamBoardsHydratedRef.current = true
      })
      .finally(() => {
        if (requestId !== setupExamBoardsRequestIdRef.current) return
        setSetupModalExamBoardsLoading(false)
        setSetupModalExamBoardsRefreshing(false)
      })

    return () => {
      controller.abort()
    }
  }, [isSetupSheetOpen, setupContestIds, setupSubjectIds, setupUseAllSubjects, debouncedSetupExamBoardSearch])

  useEffect(() => {
    if (!isSetupSheetOpen) return
    const requestId = ++setupSubjectsRequestIdRef.current
    const controller = new AbortController()
    const searchTerm = debouncedSetupSubjectSearch.trim()
    const isInitialLoad = !setupSubjectsHydratedRef.current
    if (isInitialLoad) {
      setSetupModalSubjectsLoading(true)
    } else {
      setSetupModalSubjectsRefreshing(true)
    }

    const params = new URLSearchParams({ page: "1", page_size: "80", mode: "review" })
    const shouldFilterExamBoards = setupExamBoardIds.length > 0 && !setupUseAllExamBoards
    if (setupContestIds.length > 0) params.set("contest_ids", setupContestIds.join(","))
    if (shouldFilterExamBoards) params.set("exam_board_ids", setupExamBoardIds.join(","))
    if (searchTerm) params.set("q", searchTerm)

    apiFetch<SubjectsResponse>(`/filters/subjects?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (requestId !== setupSubjectsRequestIdRef.current) return
        setupSubjectsHydratedRef.current = true
        const nextSubjects = (Array.isArray(res.subjects) ? res.subjects : []).map((subject) => ({
          id: subject.id,
          name: subject.name ?? "Disciplina",
          pendingCount: subject.pending_count ?? null,
        }))
        setSetupModalSubjects(nextSubjects)

        const canReconcileSelection = searchTerm.length === 0 && res.has_more !== true
        if (canReconcileSelection) {
          const allowedIds = new Set(nextSubjects.map((item) => item.id))
          setSetupSubjectIds((current) => reconcileSelectedIds(current, allowedIds))
          if (nextSubjects.length === 0) {
            setSetupUseAllSubjects(false)
          }
        }
      })
      .catch((requestError) => {
        if (requestId !== setupSubjectsRequestIdRef.current) return
        if (requestError instanceof Error && requestError.name === "AbortError") return
        setupSubjectsHydratedRef.current = true
      })
      .finally(() => {
        if (requestId !== setupSubjectsRequestIdRef.current) return
        setSetupModalSubjectsLoading(false)
        setSetupModalSubjectsRefreshing(false)
      })

    return () => {
      controller.abort()
    }
  }, [isSetupSheetOpen, setupContestIds, setupExamBoardIds, setupUseAllExamBoards, debouncedSetupSubjectSearch])

  const openSetupSheet = () => {
    setSetupContestIds(selectedContestId ? [selectedContestId] : [])
    setSetupExamBoardIds([...selectedExamBoardIds])
    setSetupSubjectIds([...selectedSubjectIds])
    setSetupUseAllExamBoards(false)
    setSetupUseAllSubjects(false)
    setSetupDifficulties([...selectedDifficulties])
    setSetupStep(1)
    setSetupStartError(null)
    setSetupQuestionCount(0)
    setSetupContestSearch("")
    setSetupExamBoardSearch("")
    setSetupSubjectSearch("")
    setIsSetupSheetOpen(true)
  }

  const filteredSetupContests = useMemo(() => {
    if (!setupContestSearch.trim()) return contests
    const q = setupContestSearch.trim().toLowerCase()
    return contests.filter((c) => c.name.toLowerCase().includes(q))
  }, [contests, setupContestSearch])

  const updateQuestionQueue = (nextQueue: SessionBufferedItem[]) => {
    questionQueueRef.current = nextQueue
    setQuestionQueue(nextQueue)
  }

  const mergeIncomingBufferIntoQueue = (
    incomingItems: SessionBufferedItem[],
    currentPosition: number | null,
  ): number => {
    const filteredIncoming = incomingItems.filter((item) =>
      typeof currentPosition === "number" ? item.position > currentPosition : true,
    )
    if (filteredIncoming.length === 0) {
      return questionQueueRef.current.length
    }
    const merged = mergeBufferedItems(questionQueueRef.current, filteredIncoming)
    updateQuestionQueue(merged)
    return merged.length
  }

  const maybeRefillQuestionQueue = async (sessionId: string, currentPosition: number | null) => {
    if (queueRefillInFlightRef.current) return
    if (queueRefillExhaustedRef.current) return
    if (questionQueueRef.current.length > SESSION_BUFFER_REFILL_THRESHOLD) return

    const queuedPositions = questionQueueRef.current.map((item) => item.position)
    const lastBufferedPosition = Math.max(currentPosition ?? 0, ...queuedPositions)

    queueRefillInFlightRef.current = true
    try {
      const response = await apiFetch<SessionNextResponse>(
        buildSessionNextPath(sessionId, {
          limit: SESSION_BUFFER_TARGET_SIZE,
          afterPosition: lastBufferedPosition > 0 ? lastBufferedPosition : null,
        }),
        { method: "GET" },
      )
      if (activeSessionIdRef.current !== sessionId) return

      if (response.buffer) {
        queueRefillExhaustedRef.current = response.buffer.exhausted
      }

      const incomingItems = getBufferedItemsFromResponse(response)
      if (incomingItems.length === 0) return
      mergeIncomingBufferIntoQueue(incomingItems, currentPosition)
    } catch {
      // best effort only
    } finally {
      queueRefillInFlightRef.current = false
    }
  }

  const syncPendingAnswerCountFromQueue = () => {
    writePendingAnswerOutbox(pendingAnswerQueueRef.current)
  }

  const clearPendingAnswerSync = () => {
    pendingAnswerQueueRef.current = []
    pendingAnswerSyncInFlightRef.current = false
    if (pendingAnswerRetryTimerRef.current !== null) {
      window.clearTimeout(pendingAnswerRetryTimerRef.current)
      pendingAnswerRetryTimerRef.current = null
    }
    writePendingAnswerOutbox([])
    setPendingAnswerSyncError(null)
  }

  const schedulePendingAnswerRetry = (delayMs: number) => {
    if (pendingAnswerRetryTimerRef.current !== null) {
      window.clearTimeout(pendingAnswerRetryTimerRef.current)
      pendingAnswerRetryTimerRef.current = null
    }
    pendingAnswerRetryTimerRef.current = window.setTimeout(() => {
      pendingAnswerRetryTimerRef.current = null
      void flushPendingAnswerQueue()
    }, delayMs)
  }

  const flushPendingAnswerQueue = async () => {
    if (pendingAnswerSyncInFlightRef.current) return
    if (pendingAnswerQueueRef.current.length === 0) return
    pendingAnswerSyncInFlightRef.current = true

    try {
      while (pendingAnswerQueueRef.current.length > 0) {
        const nextItem = pendingAnswerQueueRef.current[0]
        if (!nextItem) break

        try {
          const response = await apiFetch<SessionAnswerResponse>(`/sessions/${nextItem.session_id}/answer`, {
            method: "POST",
            body: JSON.stringify({
              question_id: nextItem.question_id,
              chosen_option_id: nextItem.chosen_option_id,
              time_spent_sec: nextItem.time_spent_sec,
              response_mode: "MINIMAL",
            }),
          })

          if (activeSessionIdRef.current === nextItem.session_id) {
            setSessionAnsweredCount((current) => Math.max(current, response.session.answered_count))
            setActiveSession((current) => {
              if (!current || current.id !== nextItem.session_id) return current
              const nextStatus = response.session.status === "completed" || response.session.remaining_count === 0
                ? "completed"
                : response.session.status
              return { ...current, status: nextStatus }
            })
          }

          pendingAnswerQueueRef.current.shift()
          syncPendingAnswerCountFromQueue()
          setPendingAnswerSyncError(null)
          if (!response.attempt?.is_correct) {
            dispatchReviewQueueUpdatedEvent()
          }
        } catch (requestError) {
          if (isQuestionPlanLimitReached(requestError)) {
            pendingAnswerQueueRef.current = []
            syncPendingAnswerCountFromQueue()
            setPendingAnswerSyncError(null)
            if (pendingAnswerRetryTimerRef.current !== null) {
              window.clearTimeout(pendingAnswerRetryTimerRef.current)
              pendingAnswerRetryTimerRef.current = null
            }

            if (activeSessionIdRef.current === nextItem.session_id) {
              resetActiveRuntime()
              resetFinalizingViewState()
              setSummaryStats(null)
              setSessionView("list")
              setReloadToken((current) => current + 1)
            }

            setIsQuotaLimitModalOpen(true)
            break
          }

          if (requestError instanceof ApiError) {
            const normalizedCode = String(requestError.code ?? "").trim().toUpperCase()
            const isStaleSessionError =
              requestError.status === 401 ||
              requestError.status === 403 ||
              requestError.status === 404 ||
              requestError.status === 409 ||
              normalizedCode === "SESSION_NOT_ACTIVE" ||
              normalizedCode === "NOT_FOUND"

            if (isStaleSessionError) {
              pendingAnswerQueueRef.current.shift()
              syncPendingAnswerCountFromQueue()
              continue
            }
          }

          nextItem.retries += 1
          const syncErrorMessage =
            requestError instanceof ApiError
              ? requestError.message
              : requestError instanceof Error && requestError.message.trim().length > 0
                ? requestError.message
                : "Nao foi possivel sincronizar uma resposta agora. Tentando novamente..."
          setPendingAnswerSyncError(syncErrorMessage)

          const delayMs = Math.min(
            ANSWER_SYNC_RETRY_MAX_MS,
            ANSWER_SYNC_RETRY_BASE_MS * Math.pow(2, Math.min(nextItem.retries, 6)),
          )
          schedulePendingAnswerRetry(delayMs)
          break
        }
      }
    } finally {
      pendingAnswerSyncInFlightRef.current = false
    }
  }

  const enqueueAnswerSync = (item: Omit<PendingAnswerSyncItem, "local_id" | "retries">) => {
    pendingAnswerQueueRef.current.push({
      ...item,
      local_id: `${item.session_id}:${item.question_id}:${Date.now()}:${Math.random()}`,
      retries: 0,
    })
    syncPendingAnswerCountFromQueue()
    void flushPendingAnswerQueue()
  }

  const waitForPendingAnswersSync = async (timeoutMs: number | null = 8_000): Promise<boolean> => {
    if (pendingAnswerQueueRef.current.length === 0) return true
    void flushPendingAnswerQueue()

    const startedAt = Date.now()
    while (timeoutMs === null || Date.now() - startedAt < timeoutMs) {
      if (pendingAnswerQueueRef.current.length === 0) {
        return true
      }
      void flushPendingAnswerQueue()
      await new Promise((resolve) => window.setTimeout(resolve, 100))
    }

    return pendingAnswerQueueRef.current.length === 0
  }

  useEffect(() => {
    const restoredQueue = readPendingAnswerOutbox()
    if (!restoredQueue.length) return
    pendingAnswerQueueRef.current = restoredQueue
    syncPendingAnswerCountFromQueue()
    void flushPendingAnswerQueue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const resetActiveRuntime = () => {
    activeSessionIdRef.current = null
    stopInFlightRef.current = false
    finishInFlightRef.current = false
    setActiveSession(null)
    setActiveItem(null)
    updateQuestionQueue([])
    setIsPreloadedSession(false)
    setActiveSelectedOptionId(null)
    setActiveAttempt(null)
    confirmedQuestionIdRef.current = null
    queueRefillInFlightRef.current = false
    queueRefillExhaustedRef.current = false
    clearPendingAnswerSync()
    setQuestionStartedAtMs(0)
    setSessionAnsweredCount(0)
    setSessionCorrectCount(0)
    setSessionWrongCount(0)
    setSessionRuntimeError(null)
    setSubmittingAnswer(false)
    setAdvancingQuestion(false)
    setStoppingSession(false)
    setFinishingSession(false)
    setEliminatedOptionIds(new Set())
  }

  const enterNextQuestion = (nextItem: SessionBufferedItem | null) => {
    setActiveItem(nextItem)
    setActiveSelectedOptionId(null)
    setActiveAttempt(null)
    confirmedQuestionIdRef.current = null
    setSessionRuntimeError(null)
    setQuestionStartedAtMs(Date.now())
  }

  const finishActiveSession = async () => {
    if (!activeSession) return
    if (finishInFlightRef.current) return
    finishInFlightRef.current = true

    const sessionId = activeSession.id
    const currentUserId = getCurrentSessionUserId()

    setIsFinalizingView(true)
    setFinalizeStatus("loading")
    setFinalizeSummary(null)
    setFinalizeError(null)
    setFinishingSession(true)
    setSessionRuntimeError(null)
    setEliminatedOptionIds(new Set())

    // Seta flags agora para que AppChrome detecte navegação durante o processamento,
    // independente da ordem de cleanup/effects do React no Next.js App Router.
    try {
      window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, sessionId)
      if (currentUserId) {
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
      }
      window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
    } catch { /* best effort */ }

    await waitForPendingAnswersSync(null)

    let response: SessionFinishResponse
    try {
      response = await apiFetch<SessionFinishResponse>(`/sessions/${sessionId}/finish`, {
        method: "POST",
        body: JSON.stringify({ mark_unanswered_as_wrong: false }),
      })
    } catch (requestError) {
      setFinalizeStatus("error")
      setFinalizeError(getErrorMessage(requestError, "Nao foi possivel finalizar a sessao."))
      setFinishingSession(false)
      finishInFlightRef.current = false
      try {
        window.localStorage.removeItem(SESSION_SYNC_PENDING_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_ID_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
      } catch { /* best effort */ }
      return
    }

    setFinalizeSummary(response.summary ?? null)
    setFinalizeStatus("success")

    // Usuario viu o resultado na tela - remove o toast de navegacao para nao
    // exibir o toast informativo quando ele sair da tela de sucesso.
    // SESSION_SYNC_PENDING_STORAGE_KEY e PENDING_ID permanecem; o AppChrome limpa
    // quando o socket 'session:finalization:complete' chegar.
    try {
      window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
      window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
      if (currentUserId) {
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
      }
      window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
    } catch {
      // best effort
    }

    activeSessionIdRef.current = null
    setActiveSession(null)
    setActiveItem(null)
    updateQuestionQueue([])
    queueRefillInFlightRef.current = false
    queueRefillExhaustedRef.current = false
    setIsPreloadedSession(false)
    clearPendingAnswerSync()
    setActiveSelectedOptionId(null)
    setActiveAttempt(null)
    confirmedQuestionIdRef.current = null
    setSessionAnsweredCount(0)
    setSessionCorrectCount(0)
    setSessionWrongCount(0)
    setFinishingSession(false)
    finishInFlightRef.current = false
    setReloadToken((current) => current + 1)
  }

  const startReviewSession = async () => {
    if (setupAvailableCount <= 0) {
      setSetupStartError("Nao ha questoes disponiveis para iniciar sessao com este recorte.")
      return
    }
    if (setupQuestionCount <= 0 || setupQuestionCount > setupAvailableCount) {
      setSetupStartError("Escolha uma quantidade valida para iniciar a sessao.")
      return
    }

    setStartingSession(true)
    setSetupStartError(null)
    try {
      const shouldFilterExamBoards = setupExamBoardIds.length > 0 && !setupUseAllExamBoards
      const shouldFilterSubjects = setupSubjectIds.length > 0 && !setupUseAllSubjects
      const payload: {
        mode: "REVIEW"
        delivery_mode: "PRELOADED"
        question_count: number
        duration_sec: number
        contest_id?: string
        contest_ids?: string[]
        exam_board_ids?: string[]
        subject_ids?: string[]
        difficulties?: DifficultyFilter[]
      } = {
        mode: "REVIEW",
        delivery_mode: "PRELOADED",
        question_count: setupQuestionCount,
        duration_sec: REVIEW_SESSION_DURATION_SEC,
      }
      if (setupContestIds.length === 1) payload.contest_id = setupContestIds[0]!
      if (setupContestIds.length > 1) payload.contest_ids = [...setupContestIds]
      if (shouldFilterExamBoards) payload.exam_board_ids = setupExamBoardIds
      if (shouldFilterSubjects) payload.subject_ids = setupSubjectIds
      if (setupDifficulties.length > 0) payload.difficulties = setupDifficulties

      const response = await apiFetch<SessionStartResponse>("/sessions", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      setIsSetupSheetOpen(false)
      setActiveSession(response.session)
      activeSessionIdRef.current = response.session.id
      setSessionAnsweredCount(0)
      setSessionCorrectCount(0)
      setSessionWrongCount(0)
      setActiveAttempt(null)
      setActiveSelectedOptionId(null)
      confirmedQuestionIdRef.current = null
      updateQuestionQueue([])
      queueRefillInFlightRef.current = false
      queueRefillExhaustedRef.current = false
      clearPendingAnswerSync()
      setPendingAnswerSyncError(null)
      setSummaryStats(null)
      setSessionView("active")

      const preloadedItems = Array.isArray(response.questions) ? response.questions : []
      if (preloadedItems.length > 0) {
        setIsPreloadedSession(true)
        const [firstItem, ...restItems] = preloadedItems
        enterNextQuestion(firstItem)
        updateQuestionQueue(restItems)
        queueRefillExhaustedRef.current = true
      } else {
        setIsPreloadedSession(false)
        const initialItems = getBufferedItemsFromResponse(response)
        queueRefillExhaustedRef.current = Boolean(response.buffer?.exhausted)
        if (initialItems.length > 0) {
          const [firstItem, ...restItems] = initialItems
          enterNextQuestion(firstItem)
          updateQuestionQueue(restItems)
          if (restItems.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
            void maybeRefillQuestionQueue(response.session.id, firstItem.position)
          }
        } else {
          throw new Error("A sessao foi iniciada, mas nenhuma questao foi carregada.")
        }
      }
    } catch (requestError) {
      if (isQuestionPlanLimitReached(requestError)) {
        setSetupStartError(null)
        setIsQuotaLimitModalOpen(true)
        return
      }
      setSetupStartError(getErrorMessage(requestError, "Nao foi possivel iniciar a sessao de revisao."))
    } finally {
      setStartingSession(false)
    }
  }

  const handleCloseQuotaLimitModal = () => {
    setIsQuotaLimitModalOpen(false)
  }

  const handleGoToRenewal = () => {
    window.location.assign("/conta/planos")
  }

  const submitActiveAnswer = async () => {
    if (!activeSession || !activeItem || !activeSelectedOptionId || activeAttempt || submittingAnswer) return
    if (confirmedQuestionIdRef.current === activeItem.question.id) return
    confirmedQuestionIdRef.current = activeItem.question.id

    setSubmittingAnswer(true)
    setSessionRuntimeError(null)
    try {
      const sessionId = activeSession.id
      const currentPosition = activeItem.position
      const elapsedSec = questionStartedAtMs > 0 ? Math.max(1, Math.round((Date.now() - questionStartedAtMs) / 1000)) : 1
      const correctOptionId = activeItem.question.correct_option_id ?? null
      const isCorrect = Boolean(correctOptionId && activeSelectedOptionId === correctOptionId)
      const nextAnsweredCount = Math.min(activeSession.question_count, sessionAnsweredCount + 1)
      const shouldCompleteByPosition =
        typeof currentPosition === "number" && currentPosition >= activeSession.question_count
      const shouldCompleteLocally = shouldCompleteByPosition || nextAnsweredCount >= activeSession.question_count

      setActiveAttempt({
        attempt_id: `local:${sessionId}:${activeItem.question.id}:${Date.now()}`,
        is_correct: isCorrect,
        correct_option_id: correctOptionId,
        explanation: activeItem.question.explanation ?? "Resposta registrada.",
        explanation_image_url: activeItem.question.explanation_image_url ?? null,
      })
      setSessionAnsweredCount((current) => Math.min(activeSession.question_count, current + 1))
      setActiveSession((current) =>
        current && current.id === sessionId
          ? { ...current, status: shouldCompleteLocally ? "completed" : "active" }
          : current
      )

      if (isCorrect) {
        setSessionCorrectCount((current) => current + 1)
      } else {
        setSessionWrongCount((current) => current + 1)
      }
      playAnswerFeedbackSound(isCorrect ? "correct" : "wrong")

      if (shouldCompleteLocally) {
        queueRefillExhaustedRef.current = true
      } else if (!isPreloadedSession) {
        const queueSize = questionQueueRef.current.length
        if (queueSize <= SESSION_BUFFER_REFILL_THRESHOLD) {
          void maybeRefillQuestionQueue(sessionId, currentPosition)
        }
      }

      enqueueAnswerSync({
        session_id: sessionId,
        question_id: activeItem.question.id,
        chosen_option_id: activeSelectedOptionId,
        time_spent_sec: elapsedSec,
      })
    } catch (requestError) {
      confirmedQuestionIdRef.current = null
      setSessionRuntimeError(getErrorMessage(requestError, "Nao foi possivel registrar sua resposta."))
    } finally {
      setSubmittingAnswer(false)
    }
  }

  const goToNextSessionQuestion = async () => {
    if (!activeSession || !activeItem || !activeAttempt || advancingQuestion) return
    const sessionId = activeSession.id

    if (sessionAnsweredCount >= activeSession.question_count) {
      await finishActiveSession()
      return
    }

    if (questionQueueRef.current.length > 0) {
      if (activeSessionIdRef.current !== sessionId) return
      const [nextItem, ...remainingQueue] = questionQueueRef.current
      if (!nextItem) return
      updateQuestionQueue(remainingQueue)
      enterNextQuestion(nextItem)
      if (remainingQueue.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
        void maybeRefillQuestionQueue(sessionId, nextItem.position)
      }
      return
    }

    if (isPreloadedSession) {
      await finishActiveSession()
      return
    }

    setAdvancingQuestion(true)
    setSessionRuntimeError(null)
    try {
      const response = await apiFetch<SessionNextResponse>(
        buildSessionNextPath(sessionId, {
          limit: SESSION_BUFFER_TARGET_SIZE,
          afterPosition: activeItem.position,
        }),
        {
          method: "GET",
          cache: "no-store",
        }
      )

      if (activeSessionIdRef.current !== sessionId) return
      if (response.buffer) {
        queueRefillExhaustedRef.current = response.buffer.exhausted
      }

      const incomingItems = getBufferedItemsFromResponse(response)
      if (incomingItems.length === 0) {
        updateQuestionQueue([])
        queueRefillExhaustedRef.current = true
        await finishActiveSession()
        return
      }

      const [nextItem, ...remainingQueue] = incomingItems
      if (!nextItem) return
      enterNextQuestion(nextItem)
      updateQuestionQueue(remainingQueue)
      if (remainingQueue.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
        void maybeRefillQuestionQueue(sessionId, nextItem.position)
      }
    } catch (requestError) {
      setSessionRuntimeError(getErrorMessage(requestError, "Nao foi possivel carregar a proxima questao."))
    } finally {
      setAdvancingQuestion(false)
    }
  }

  const stopActiveSession = async () => {
    if (!activeSession || stoppingSession || stopInFlightRef.current) return

    stopInFlightRef.current = true
    setSessionRuntimeError(null)
    try {
      const pendingSynced = await waitForPendingAnswersSync()
      if (!pendingSynced) {
        setSessionRuntimeError("Ainda estamos sincronizando algumas respostas. Tente novamente em instantes.")
        return
      }
      setStoppingSession(true)
      await apiFetch<SessionStopResponse>(`/sessions/${activeSession.id}/stop`, {
        method: "POST",
        body: JSON.stringify({
          reason: "STOP",
          mark_unanswered_as_wrong: false,
        }),
      })
      resetActiveRuntime()
      setSessionView("list")
      setReloadToken((current) => current + 1)
    } catch (requestError) {
      setSessionRuntimeError(getErrorMessage(requestError, "Nao foi possivel interromper a sessao."))
    } finally {
      stopInFlightRef.current = false
      setStoppingSession(false)
    }
  }

  const resetFinalizingViewState = () => {
    setIsFinalizingView(false)
    setFinalizeStatus("idle")
    setFinalizeSummary(null)
    setFinalizeError(null)
    finishInFlightRef.current = false
  }

  const handleToggleAnswerSound = () => {
    const next = !isAnswerSoundEnabled
    setIsAnswerSoundEnabled(next)
    setAnswerFeedbackSoundEnabled(next)
    toast(next ? "Som ativado" : "Som desativado", { duration: 1500 })
  }

  const backToReviewList = () => {
    resetActiveRuntime()
    resetFinalizingViewState()
    setIsFinalizingView(false)
    setSummaryStats(null)
    setSessionView("list")
    setReloadToken((current) => current + 1)
  }

  const finalizeAccuracy = useMemo(() => {
    if (!finalizeSummary || finalizeSummary.total_questions <= 0) return null
    return Math.round((finalizeSummary.total_correct / finalizeSummary.total_questions) * 100)
  }, [finalizeSummary])

  const accuracySignal = useMemo(() => {
    if (summary.proof_accuracy_rate_percent >= 75) {
      return {
        badge: "Consistência alta",
        badgeClassName:
          "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)]",
        support: "Mantenha o padrão e concentre revisão ativa nos assuntos com erro pontual.",
      }
    }
    if (summary.proof_accuracy_rate_percent >= 55) {
      return {
        badge: "Em consolidação",
        badgeClassName:
          "border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] text-[color:var(--color-warning-text)]",
        support: "Foque os temas com maior reincidência para subir seu acerto geral.",
      }
    }
    if (summary.proof_accuracy_rate_percent > 0) {
      return {
        badge: "Ponto de atenção",
        badgeClassName:
          "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]",
        support: "Refaça os temas críticos antes de aumentar o volume diário de questões.",
      }
    }
    return {
      badge: "Sem base recente",
      badgeClassName: "border-border bg-[color:var(--ds-surface-2)] text-muted",
      support: "Resolva um novo bloco de questões para gerar referência confiável.",
    }
  }, [summary.proof_accuracy_rate_percent])

  const paceSignal = useMemo(() => {
    if (summary.proof_average_time_sec <= 0) {
      return {
        badge: "Sem base recente",
        badgeClassName: "border-border bg-[color:var(--ds-surface-2)] text-muted",
        support: "Sem tempo médio calculado. Registre mais resoluções para comparar ritmo.",
      }
    }
    if (summary.proof_average_time_sec <= 75) {
      return {
        badge: "Ritmo ágil",
        badgeClassName:
          "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)]",
        support: "Velocidade boa. Mantenha leitura completa para evitar erro por pressa.",
      }
    }
    if (summary.proof_average_time_sec <= 120) {
      return {
        badge: "Ritmo estável",
        badgeClassName:
          "border-[color:var(--color-info-border)] bg-[color:var(--color-info-bg)] text-[color:var(--color-info-text)]",
        support: "Faixa equilibrada para manter controle de tempo por bloco.",
      }
    }
    return {
      badge: "Ritmo alto",
      badgeClassName:
        "border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] text-[color:var(--color-warning-text)]",
      support: "Tempo por questão elevado. Treine leitura de comando e eliminação objetiva.",
    }
  }, [summary.proof_average_time_sec])

  const reviewMetricCards = useMemo(
    () => [
      {
        id: "total",
        label: "Fila total",
        value: summary.total_wrong_questions_count.toLocaleString("pt-BR"),
        description: "Questões acumuladas para revisão com base em erro e recorrência.",
        support: `Hoje você revisou ${summary.reviewed_today_count.toLocaleString(
          "pt-BR"
        )} itens. Mantenha constância para reduzir acumulação.`,
        badge: `${summary.recent_wrong_attempts_count.toLocaleString("pt-BR")} recentes`,
        hint: "Volume total da fila inteligente. Ele cresce com novos erros e com reincidências em temas já vistos.",
        icon: CircleAlert,
        stripClassName: "bg-[color:var(--color-danger-border)]",
        iconClassName:
          "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]",
        badgeClassName:
          "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]",
        valueClassName: "text-[color:var(--color-danger-text)]",
      },
      {
        id: "urgent",
        label: "Urgentes",
        value: summary.recurring_error_count.toLocaleString("pt-BR"),
        description: "Questões com maior prioridade para revisar agora.",
        support: `${summary.high_priority_count.toLocaleString(
          "pt-BR"
        )} itens estão marcados em alta prioridade no recorte atual.`,
        badge: summary.recurring_error_count > 0 ? "Revisar primeiro" : "Fila estabilizada",
        hint: "Prioriza o que tende a virar erro recorrente. Começar por aqui reduz reincidência e esquecimento.",
        icon: Flame,
        stripClassName: "bg-[color:var(--color-warning-border)]",
        iconClassName:
          "border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] text-[color:var(--color-warning-text)]",
        badgeClassName:
          "border-[color:var(--color-warning-border)] bg-[color:var(--color-warning-bg)] text-[color:var(--color-warning-text)]",
        valueClassName: "text-[color:var(--color-warning-text)]",
      },
      {
        id: "accuracy",
        label: "Taxa de acerto (geral)",
        value: formatPercentLabel(summary.proof_accuracy_rate_percent),
        description: "Desempenho geral considerando seu histórico de resoluções.",
        support: accuracySignal.support,
        badge: accuracySignal.badge,
        hint: "Mostra a proporção geral de acertos no seu histórico. Use para ajustar revisão por matéria e banca.",
        icon: TrendingUp,
        stripClassName: "bg-[color:var(--brand-blue)]",
        iconClassName:
          "border-[color:var(--color-info-border)] bg-[color:var(--color-info-bg)] text-[color:var(--color-info-text)]",
        badgeClassName: accuracySignal.badgeClassName,
        valueClassName: "text-[color:var(--color-info-text)]",
      },
      {
        id: "time",
        label: "Tempo médio (geral)",
        value: formatAverageTimeLabel(summary.proof_average_time_sec),
        description: "Tempo médio gasto por questão no desempenho geral.",
        support: paceSignal.support,
        badge: paceSignal.badge,
        hint: "Indica seu ritmo médio geral de resolução. Equilibrar velocidade e acerto melhora a performance final.",
        icon: Clock3,
        stripClassName: "bg-[color:var(--brand-purple)]",
        iconClassName:
          "border-[color:var(--color-accent-border)] bg-[color:var(--color-accent-bg)] text-[color:var(--color-accent-text)]",
        badgeClassName: paceSignal.badgeClassName,
        valueClassName: "text-[color:var(--color-accent-text)]",
      },
    ],
    [accuracySignal, paceSignal, summary]
  )

  const setupSelectedContestName = useMemo(() => {
    if (setupContestIds.length === 0) return "Todos os concursos"
    if (setupContestIds.length === 1)
      return contests.find((c) => c.id === setupContestIds[0])?.name ?? "1 selecionado"
    return `${setupContestIds.length} selecionados`
  }, [contests, setupContestIds])

  const setupSelectedContestKindLabel = useMemo(() => {
    if (setupContestIds.length !== 1) return "Concurso/Simulado"
    const selectedContest = contests.find((c) => c.id === setupContestIds[0])
    return selectedContest?.isAiGenerated ? "Simulado" : "Concurso"
  }, [contests, setupContestIds])

  const setupHasFilters =
    setupContestIds.length > 0 ||
    setupExamBoardIds.length > 0 ||
    setupSubjectIds.length > 0 ||
    setupDifficulties.length > 0

  const setupPresetQuestionCounts = useMemo(() => {
    const base: number[] = REVIEW_SESSION_COUNT_OPTIONS
      .filter((count) => count > 0 && count < setupAvailableCount)
      .map((count) => count)
    if (base.length === 0) return base
    if (base.length % 2 === 0) return base

    // Keep it simple: if we need one extra preset, offer the next +10 option.
    const last = base[base.length - 1] ?? 0
    const plusTenCandidate = last + 10
    if (plusTenCandidate > 0 && plusTenCandidate < setupAvailableCount && !base.includes(plusTenCandidate)) {
      return [...base, plusTenCandidate]
    }

    return base
  }, [setupAvailableCount])

  const hasValidSetupQuestionCount =
    setupQuestionCount > 0 && setupQuestionCount <= setupAvailableCount
  const canAdvanceFromSetupScope =
    setupAvailableCount > 0 && !setupAvailableLoading && !setupAvailableError

  const currentSessionQuestion = activeItem?.question ?? null
  const currentSessionQuestionDifficulty = difficultyMeta(currentSessionQuestion?.difficulty ?? null)
  const hasAnsweredCurrentQuestion = activeAttempt !== null
  const canConfirmActiveAnswer =
    Boolean(activeSession && activeItem && activeSelectedOptionId && !activeAttempt && !submittingAnswer)
  const isSessionActive = sessionView === "active" && Boolean(activeSession) && Boolean(activeItem) && Boolean(currentSessionQuestion)
  const canGoNextSession = hasAnsweredCurrentQuestion && !advancingQuestion && !finishingSession
  const isLastSessionQuestion = hasAnsweredCurrentQuestion && activeSession !== null && sessionAnsweredCount >= activeSession.question_count

  // ENTER key: confirm answer -> next question -> finish session
  useEffect(() => {
    if (!isSessionActive) return

    const handleEnterSessionAction = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return
      if (event.defaultPrevented) return
      if (event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      // Skip if focus is inside a text input or contenteditable
      const target = event.target
      if (target instanceof HTMLElement) {
        if (target.isContentEditable) return
        const tag = target.tagName
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
        if (target.closest("input, textarea, select, [contenteditable='true']")) return
      }

      if (!hasAnsweredCurrentQuestion && canConfirmActiveAnswer) {
        event.preventDefault()
        void submitActiveAnswer()
        return
      }
      if (hasAnsweredCurrentQuestion && canGoNextSession) {
        event.preventDefault()
        if (isLastSessionQuestion) {
          void finishActiveSession()
        } else {
          void goToNextSessionQuestion()
        }
      }
    }

    window.addEventListener("keydown", handleEnterSessionAction)
    return () => {
      window.removeEventListener("keydown", handleEnterSessionAction)
    }
  }, [isSessionActive, hasAnsweredCurrentQuestion, canConfirmActiveAnswer, canGoNextSession, isLastSessionQuestion])

  if ((sessionView === "active" && activeSession && activeItem && currentSessionQuestion) || isFinalizingView) {
    const selectedOptionId = activeSelectedOptionId
    const correctOptionId = activeAttempt?.correct_option_id ?? currentSessionQuestion?.correct_option_id ?? null
    const canGoNext = hasAnsweredCurrentQuestion && !advancingQuestion && !finishingSession
    const isLastAnsweredQuestion = hasAnsweredCurrentQuestion && activeSession !== null && sessionAnsweredCount >= activeSession.question_count

    return (
      <div className="min-h-[calc(100vh-80px)]">
        <main className="page-transition mx-auto w-full max-w-5xl space-y-5 px-4 pb-24 pt-6 sm:px-6 sm:pb-8 sm:pt-8">
          {isFinalizingView ? (
            <div className="flex min-h-[480px] items-center justify-center">
              {finalizeStatus === "loading" ? (
                <div className="flex flex-col items-center justify-center gap-3">
                  <span
                    aria-label="Finalizando sessão"
                    className="inline-block h-10 w-10 animate-spin rounded-full border-[3px] border-slate-300 border-t-brand-blue"
                  />
                  <div className="text-small text-muted">Finalizando sessão...</div>
                </div>
              ) : finalizeStatus === "error" ? (
                <Card className="w-full max-w-xl overflow-hidden border border-border/70 bg-surface-modal shadow-xl">
                  <div className="h-1 bg-brand-gradient" />
                  <CardContent className="p-8">
                    <div className="flex flex-col items-center text-center gap-5">
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-brand-blue/25 bg-[rgba(79,107,255,0.12)]">
                        <Trophy className="h-8 w-8 text-brand-blue" />
                      </div>
                      <div className="font-display text-h5 text-text">Falha ao finalizar</div>
                      <div className="max-w-lg text-small text-muted">
                        {finalizeError ?? "Não foi possível finalizar sua sessão."}
                      </div>
                      <div className="mt-1 flex flex-wrap justify-center gap-3">
                        <Button
                          type="button"
                          variant="outline"
                          className="text-muted hover:text-text"
                          onClick={resetFinalizingViewState}
                        >
                          Voltar
                        </Button>
                        <Button type="button" onClick={() => void finishActiveSession()}>
                          Tentar novamente
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="w-full max-w-[420px] border border-border bg-surface-modal shadow-lg">
                  <CardContent className="px-8 py-10">
                    <div className="space-y-8 text-center">
                      <div className="space-y-1.5">
                        <h2 className="font-display text-[28px] leading-none text-text">Sessão concluída</h2>
                        <p className="text-small text-muted">
                          Você respondeu {finalizeSummary?.total_questions ?? 0} questões nesta sessão de revisão
                        </p>
                      </div>

                      <div className="text-center">
                        <div className="font-display text-[72px] leading-none tracking-[-0.04em] text-text tabular-nums">
                          {finalizeAccuracy ?? 0}
                          <span className="ml-1 align-baseline text-[40px] text-muted">%</span>
                        </div>
                        <p className="mt-2 text-small text-muted">de aproveitamento</p>
                      </div>

                      <div className="flex items-start justify-center gap-12">
                        <div className="text-center">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Acertos</div>
                          <div className="mt-1.5 flex items-end justify-center gap-1">
                            <span className="font-display text-[34px] leading-none text-emerald-700 tabular-nums">
                              {finalizeSummary?.total_correct ?? 0}
                            </span>
                            <span className="pb-1 text-ui text-muted/80">/{finalizeSummary?.total_questions ?? 0}</span>
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Erros</div>
                          <div className="mt-1.5 flex items-end justify-center gap-1">
                            <span className="font-display text-[34px] leading-none text-text tabular-nums">
                              {finalizeSummary?.total_wrong ?? 0}
                            </span>
                            <span className="pb-1 text-ui text-muted/80">/{finalizeSummary?.total_questions ?? 0}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={backToReviewList}
                          className="h-10 flex-1 gap-2 text-small text-muted hover:text-text"
                        >
                          <ListChecks className="mr-2 h-4 w-4" />
                          Ver fila de revisao
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-10 flex-1 gap-2 text-small text-muted hover:text-text"
                          onClick={() => {
                            try {
                              window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
                            } catch { /* best effort */ }
                            window.location.assign("/relatorios")
                          }}
                        >
                          <BarChart3 className="mr-2 h-4 w-4" />
                          Gerar relatorio
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : (
          <>
          <section className="rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-h4 text-text">
                Questao {activeItem!.position} de {activeSession!.question_count}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleToggleAnswerSound}
                  aria-label={isAnswerSoundEnabled ? "Silenciar som de resposta" : "Ativar som de resposta"}
                  title={isAnswerSoundEnabled ? "Som ligado" : "Som mudo"}
                  className={cn(
                    "h-10 w-10 shrink-0 rounded-full border-border bg-[color:var(--ds-surface)] text-muted shadow-sm transition-colors",
                    "hover:border-[color:var(--brand-blue)]/35 hover:text-text",
                    isAnswerSoundEnabled &&
                      "border-[color:var(--brand-blue)]/40 bg-[rgba(79,107,255,0.12)] text-[color:var(--brand-blue)]",
                  )}
                >
                  {isAnswerSoundEnabled ? (
                    <Volume2 className="h-4 w-4 stroke-[2.25]" />
                  ) : (
                    <VolumeX className="h-4 w-4 stroke-[2.25]" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => void stopActiveSession()}
                  aria-label="Parar sessão"
                  title="Parar sessão"
                  disabled={stoppingSession || isFinalizingView}
                  className={cn(
                    "h-10 w-10 shrink-0 rounded-full border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)] shadow-sm transition-colors",
                    "hover:border-[color:var(--color-danger-text)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55",
                  )}
                >
                  {stoppingSession ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[color:var(--color-danger-text)]" />
                  ) : (
                    <StopCircle className="h-4 w-4 stroke-[2.25] text-[color:var(--color-danger-text)]" />
                  )}
                </Button>
              </div>
            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-[color:var(--ds-surface-2)]">
              <div
                className="h-full rounded-full bg-brand-blue transition-all"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(
                      100,
                      (Math.max(sessionAnsweredCount - (hasAnsweredCurrentQuestion ? 1 : 0), 0) /
                        Math.max(activeSession!.question_count, 1)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>

            {sessionRuntimeError ? (
              <div className="mt-4 rounded-xl border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10 p-3 text-small text-[color:var(--danger-color)]">
                {sessionRuntimeError}
              </div>
            ) : null}
          </section>

          <section className="space-y-4 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2 text-ui text-muted">
              {currentSessionQuestion!.contest?.title ? <span>{currentSessionQuestion!.contest!.title}</span> : null}
              {currentSessionQuestion!.exam_board?.name ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                  {currentSessionQuestion!.exam_board!.name}
                </span>
              ) : null}
              {currentSessionQuestion!.subject?.name ? (
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                  {currentSessionQuestion!.subject!.name}
                </span>
              ) : null}
              <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-ui font-medium", currentSessionQuestionDifficulty.className)}>
                {currentSessionQuestionDifficulty.label}
              </span>
            </div>

            <div className="space-y-3">
              <h3 className="text-body font-semibold text-text whitespace-pre-line">{currentSessionQuestion!.text}</h3>
              {currentSessionQuestion!.image_url ? (
                <img
                  src={currentSessionQuestion!.image_url}
                  alt="Imagem da questão"
                  loading="lazy"
                  className="max-h-[420px] w-auto max-w-full rounded-xl border border-border object-contain"
                />
              ) : null}
            </div>

            <div className="space-y-2">
              {currentSessionQuestion!.options.map((option) => {
                const isSelected = selectedOptionId === option.id
                const isCorrect = correctOptionId === option.id
                const isWrongSelected = Boolean(activeAttempt && isSelected && !isCorrect)
                const isEliminated = eliminatedOptionIds.has(option.id)
                const optionClass = activeAttempt
                  ? isCorrect
                    ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)]"
                    : isWrongSelected
                      ? "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)]"
                      : isSelected
                        ? "border-brand-blue bg-brand-blue/5"
                        : "border-border bg-[color:var(--ds-surface)]"
                  : isEliminated && !isSelected
                    ? "border-border/70 bg-[color:var(--ds-surface-2)] opacity-60"
                    : isSelected
                      ? "border-brand-blue bg-brand-blue/5"
                      : "border-border bg-[color:var(--ds-surface)]"

                return (
                  <div key={option.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeAttempt) return
                        setEliminatedOptionIds((prev) => {
                          const next = new Set(prev)
                          if (next.has(option.id)) next.delete(option.id)
                          else next.add(option.id)
                          return next
                        })
                      }}
                      disabled={Boolean(activeAttempt)}
                      aria-label={isEliminated ? "Remover eliminacao da alternativa" : "Eliminar alternativa"}
                      title={isEliminated ? "Remover eliminacao" : "Eliminar alternativa"}
                      className={cn(
                        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        activeAttempt
                          ? "cursor-not-allowed border-border/60 bg-transparent text-muted/40"
                          : isEliminated
                            ? "border-[#64748B] bg-[rgba(100,116,139,0.12)] text-[#334155] hover:bg-[rgba(100,116,139,0.18)]"
                            : "border-border bg-[color:var(--ds-surface)] text-muted hover:border-muted/50 hover:bg-[color:var(--ds-surface-2)]",
                      )}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (activeAttempt) return
                        if (isEliminated) {
                          setEliminatedOptionIds((prev) => {
                            const next = new Set(prev)
                            next.delete(option.id)
                            return next
                          })
                        }
                        setActiveSelectedOptionId(option.id)
                      }}
                      disabled={Boolean(activeAttempt)}
                      className={cn(
                        "flex-1 rounded-xl border px-3 py-3 text-left transition-colors duration-300",
                        optionClass
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            "mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-ui font-semibold transition-colors duration-300",
                            activeAttempt && isCorrect
                              ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-border)] text-white"
                              : isWrongSelected
                                ? "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-border)] text-white"
                                : isSelected
                                  ? "border-brand-blue bg-brand-blue text-white"
                                  : "border-border bg-[color:var(--ds-surface-2)] text-muted"
                          )}
                        >
                          {option.label.toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          {option.text ? (
                            <div className={cn("text-small text-text whitespace-pre-line", isEliminated && !activeAttempt && "line-through decoration-2 opacity-70")}>
                              {option.text}
                            </div>
                          ) : null}
                          {option.image_url ? (
                            <img
                              src={option.image_url}
                              alt={`Imagem da alternativa ${option.label}`}
                              loading="lazy"
                              className="mt-2 max-h-64 w-auto max-w-full rounded-lg border border-border object-contain"
                            />
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>

            {activeAttempt?.explanation ? (
              <div ref={explanationRef} className="rounded-xl border border-[#60a5fa] bg-[color:var(--ds-surface)] px-4 py-3 text-small text-text">
                <div className="flex items-center gap-2 font-semibold">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#dbeafe] text-[#2563eb]">
                    <Lightbulb className="h-4 w-4" />
                  </span>
                  <span>Explicação</span>
                </div>
                <p className="mt-1 whitespace-pre-line">{activeAttempt.explanation}</p>
                {activeAttempt.explanation_image_url ? (
                  <img
                    src={activeAttempt.explanation_image_url}
                    alt="Imagem da explicação"
                    loading="lazy"
                    className="mt-2 max-h-[320px] w-auto max-w-full rounded-lg border border-[#93c5fd] object-contain"
                  />
                ) : null}
              </div>
            ) : null}

            <div className="fixed inset-x-0 bottom-0 z-[1280] flex justify-end border-t border-border/80 bg-[color:var(--ds-surface)] p-4 shadow-[0_-8px_30px_rgba(0,0,0,0.12)] sm:static sm:z-auto sm:mt-4 sm:border-t sm:border-border sm:bg-transparent sm:p-0 sm:pt-4 sm:shadow-none">
                {!hasAnsweredCurrentQuestion ? (
                  <Button className="h-12 w-full text-[15px] sm:h-10 sm:w-auto sm:text-sm" type="button" onClick={() => void submitActiveAnswer()} disabled={!canConfirmActiveAnswer}>
                    {submittingAnswer ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Confirmando...
                      </span>
                    ) : (
                      "Confirmar resposta"
                    )}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => void goToNextSessionQuestion()}
                    disabled={!canGoNext}
                    className="h-12 w-full text-[15px] sm:h-10 sm:w-auto sm:text-sm !bg-none !bg-[color:var(--ds-primary)] text-white hover:!bg-[color:var(--ds-primary-hover)] active:brightness-[0.98]"
                  >
                    {finishingSession ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Finalizando...
                      </span>
                    ) : advancingQuestion ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Carregando...
                      </span>
                    ) : isLastAnsweredQuestion ? (
                      "Finalizar sessão"
                    ) : (
                      "Próxima questão"
                    )}
                  </Button>
                )}
            </div>
          </section>
          </>
          )}
        </main>

      </div>
    )
  }


  const quotaLimitModal = isQuotaLimitModalOpen ? (
    <div className="fixed inset-0 z-[2050] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        aria-label="Fechar aviso de limite do plano"
        onClick={handleCloseQuotaLimitModal}
      />
      <Card className="relative w-full max-w-lg overflow-hidden border-0 bg-surface-modal shadow-xl">
        <div className="h-1 bg-[linear-gradient(90deg,rgba(79,107,255,1),rgba(122,77,255,1))]" />
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[rgba(79,107,255,0.14)]">
              <AlertTriangle className="h-6 w-6 text-brand-blue" />
            </div>
            <div className="flex-1">
              <div className="font-display text-h6 text-text">Limite do ciclo atingido</div>
              <div className="mt-1 text-small text-muted">
                Você atingiu o limite de questões do seu ciclo atual. Aguarde a renovação automática do ciclo ou faça upgrade para continuar sem limite.
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="text-muted hover:text-text"
                  onClick={handleCloseQuotaLimitModal}
                >
                  Agora não
                </Button>
                <Button
                  type="button"
                  className="bg-[color:var(--ds-primary)] text-white hover:bg-[color:var(--ds-primary-hover)] active:brightness-[0.98]"
                  onClick={handleGoToRenewal}
                >
                  Ver planos
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  ) : null

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <section className="scrollbar-hidden flex gap-3 overflow-x-auto snap-x pb-2 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:overflow-visible sm:pb-0">
          {reviewMetricCards.map((card) => {
            const Icon = card.icon
            return (
              <article
                key={card.id}
                aria-busy={loading}
                className="relative flex w-[85vw] max-w-[320px] shrink-0 snap-center sm:w-auto sm:max-w-none min-h-[164px] flex-col overflow-hidden rounded-xl border border-border bg-[color:var(--ds-surface)] px-4 py-3.5 shadow-sm"
              >
                <span className={cn("absolute inset-y-0 left-0 w-1", card.stripClassName)} aria-hidden="true" />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                          card.iconClassName
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        {card.label}
                      </span>
                    </div>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-[color:var(--ds-surface-2)] text-muted transition hover:text-text"
                        aria-label={`Como interpretar ${card.label.toLowerCase()}`}
                      >
                        <CircleAlert className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      align="end"
                      sideOffset={8}
                      collisionPadding={{ top: 72, right: 12, bottom: 12, left: 12 }}
                      className="max-w-[260px] text-[11px] leading-relaxed"
                    >
                      {card.hint}
                    </TooltipContent>
                  </Tooltip>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  {loading ? (
                    <>
                      <span
                        className="h-10 w-[88px] animate-pulse rounded-md bg-[rgba(30,42,79,0.10)]"
                        aria-hidden="true"
                      />
                      <span
                        className="h-6 w-[108px] animate-pulse rounded-full bg-[rgba(30,42,79,0.10)]"
                        aria-hidden="true"
                      />
                    </>
                  ) : (
                    <>
                      <div
                        className={cn(
                          "font-display text-[42px] font-semibold leading-none tracking-tight",
                          card.valueClassName
                        )}
                      >
                        {card.value}
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          card.badgeClassName
                        )}
                      >
                        {card.badge}
                      </span>
                    </>
                  )}
                </div>

                <p className="mt-2 text-small text-text">{card.description}</p>
              </article>
            )
          })}
        </section>

        <section className="space-y-3">
          {contestsLoading ? (
            <div className="flex min-h-[164px] items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface)]">
              <Loader2 className="h-7 w-7 animate-spin text-muted" />
            </div>
          ) : (
            <div className="relative">
              {contestCanScrollLeft ? <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12" style={{ background: "linear-gradient(to right, var(--ds-bg), transparent)" }} /> : null}
              {contestCanScrollRight ? <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12" style={{ background: "linear-gradient(to left, var(--ds-bg), transparent)" }} /> : null}
              {contestCanScrollLeft ? (
                <button type="button" className="absolute left-1 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface)] text-muted shadow-sm transition hover:text-text" onClick={() => scrollContestsBy("left")} aria-label="Rolar para a esquerda">
                  <ChevronLeft className="h-4 w-4" />
                </button>
              ) : null}
              {contestCanScrollRight ? (
                <button type="button" className="absolute right-1 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface)] text-muted shadow-sm transition hover:text-text" onClick={() => scrollContestsBy("right")} aria-label="Rolar para a direita">
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : null}

              <div ref={contestCarouselRef} onScroll={updateContestCarouselState} className="scrollbar-hidden overflow-x-auto scroll-smooth pb-1">
                <div className="flex min-w-max gap-3 pr-2">
                  <button type="button" ref={allContestsButtonRef} onClick={() => setSelectedContestId(null)} className={cn("h-[150px] w-[220px] rounded-2xl border p-4 text-left transition", !selectedContestId ? "border-brand-blue bg-[color:var(--ds-surface)]" : "border-border bg-[color:var(--ds-surface)] hover:border-brand-blue/40")}>
                    <div className="flex h-full flex-col justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-blue/15 text-brand-blue">
                        <CheckCircle2 className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="text-body font-semibold text-text">Todos</div>
                        <div className="text-small text-muted">{summary.total_wrong_questions_count.toLocaleString("pt-BR")} questões</div>
                      </div>
                    </div>
                  </button>

                  {orderedContests.map((contest) => {
                    const imageUrl = contest.imageUrl ? resolveImageThumbUrl(contest.imageUrl) || contest.imageUrl : null
                    const isFallback = !imageUrl || brokenTopContestImages[contest.id]
                    const isSelected = contest.id === selectedContestId
                    return (
                      <button
                        key={contest.id}
                        type="button"
                        ref={(element) => {
                          contestButtonRefs.current[contest.id] = element
                        }}
                        onClick={() => setSelectedContestId(contest.id)}
                        className={cn("relative h-[150px] w-[220px] overflow-hidden rounded-2xl border p-4 text-left transition", isSelected ? "border-brand-blue" : "border-border bg-[color:var(--ds-surface)] hover:border-brand-blue/40")}
                      >
                        {isSelected ? (
                          <span
                            className="pointer-events-none absolute right-3 top-3 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-300/90 bg-emerald-500 text-white shadow-[0_2px_8px_rgba(16,185,129,0.45)]"
                            aria-hidden="true"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </span>
                        ) : null}
                        {isFallback ? null : <img src={imageUrl ?? undefined} alt={contest.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={() => setBrokenTopContestImages((current) => ({ ...current, [contest.id]: true }))} />}
                        <div className={cn("absolute inset-0", isFallback ? "bg-[color:var(--ds-surface)]" : "bg-black/45")} />
                        <div className="relative flex h-full flex-col justify-between">
                          <span className={cn("inline-flex h-10 w-10 items-center justify-center rounded-xl", isFallback ? "bg-brand-blue/15 text-brand-blue" : "bg-white/20 text-white")}>
                            {isFallback ? <span className="text-body font-semibold">{contestInitial(contest.name)}</span> : <Building2 className="h-5 w-5" />}
                          </span>
                          <div className={cn("line-clamp-2 text-body font-semibold", isFallback ? "text-text" : "text-white")}>{contest.name}</div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
          {contestsError ? <div className="text-small text-[color:var(--danger-color)]">{contestsError}</div> : null}
        </section>

        <section className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-[color:var(--ds-surface)] px-3 py-2">
          <span className="text-small font-medium text-muted">Legenda:</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
            <Flame className="h-3.5 w-3.5" />
            Urgente
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
            <X className="h-3.5 w-3.5 stroke-[2.8]" />
            Erro pendente
          </span>
        </section>

        <section className="grid gap-5 lg:grid-cols-[320px,1fr] lg:items-start">
          <div className="lg:hidden">
            <Button
              type="button"
              variant="outline"
              className="w-full h-11 justify-between bg-[color:var(--ds-surface)] border-border text-text shadow-sm"
              onClick={() => setIsMobileFiltersOpen((curr) => !curr)}
            >
              <span className="flex items-center gap-2 font-semibold">
                <ListFilter className="h-4 w-4 text-[color:var(--ds-primary)]" />
                Filtros e Busca
              </span>
              <ChevronDown className={cn("h-5 w-5 text-muted transition-transform duration-300", isMobileFiltersOpen ? "rotate-180" : "rotate-0")} />
            </Button>
          </div>

          <aside className={cn("min-w-0 self-start space-y-4 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4", !isMobileFiltersOpen && "hidden lg:block")}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input value={questionSearch} onChange={(event) => setQuestionSearch(event.target.value)} placeholder="Buscar questões..." className="h-10 rounded-xl bg-[color:var(--ds-surface)] pl-9 text-small shadow-none focus:border-[color:var(--brand-blue)]/60 focus:ring-1 focus:ring-[color:var(--brand-blue)]/30" />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-ui text-muted">Filtros</span>
              <Button type="button" variant="ghost" className="h-7 px-2 text-ui text-brand-blue hover:text-brand-blue" onClick={clearFilters}>
                Limpar
              </Button>
            </div>

            {/* Sidebar filters */}
            <div className="border-t border-border pt-4">
              <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setIsFilterOpen((current) => ({ ...current, exam_board: !current.exam_board }))}>
                <span className="text-body font-semibold text-text">Banca</span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.exam_board ? "rotate-180" : "rotate-0")} />
              </button>
              <div className={cn("grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out", isFilterOpen.exam_board ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden space-y-3">
                  <Input value={examBoardSearch} onChange={(event) => setExamBoardSearch(event.target.value)} placeholder="Buscar banca..." className="h-10 rounded-xl bg-[color:var(--ds-surface)] text-small shadow-none" />
                  <div className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2" onScroll={handleExamBoardsScroll}>
                    {examBoardsLoading ? <div className="text-small text-muted">Carregando...</div> : null}
                    {examBoards.map((examBoard) => (
                      <label key={examBoard.id} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                        <input type="checkbox" className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue" checked={selectedExamBoardIds.includes(examBoard.id)} onChange={() => setSelectedExamBoardIds((current) => toggleFromList(current, examBoard.id))} />
                        <span className="min-w-0 break-words leading-5">{examBoard.name}</span>
                      </label>
                    ))}
                    {examBoardsLoadingMore ? <div className="py-1 text-small text-muted">Carregando mais...</div> : null}
                    {examBoardsError ? <p className="text-small text-[color:var(--danger-color)]">{examBoardsError}</p> : null}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setIsFilterOpen((current) => ({ ...current, subject: !current.subject }))}>
                <span className="text-body font-semibold text-text">Disciplina</span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.subject ? "rotate-180" : "rotate-0")} />
              </button>
              <div className={cn("grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out", isFilterOpen.subject ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden space-y-3">
                  <Input value={subjectSearch} onChange={(event) => setSubjectSearch(event.target.value)} placeholder="Buscar disciplina..." className="h-10 rounded-xl bg-[color:var(--ds-surface)] text-small shadow-none" />
                  <div className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2" onScroll={handleSubjectsScroll}>
                    {subjectsLoading ? <div className="text-small text-muted">Carregando...</div> : null}
                    {subjects.map((subject) => (
                      <label key={subject.id} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                        <input type="checkbox" className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue" checked={selectedSubjectIds.includes(subject.id)} onChange={() => setSelectedSubjectIds((current) => toggleFromList(current, subject.id))} />
                        <span className="min-w-0 break-words leading-5">{subject.name}</span>
                      </label>
                    ))}
                    {subjectsLoadingMore ? <div className="py-1 text-small text-muted">Carregando mais...</div> : null}
                    {subjectsError ? <p className="text-small text-[color:var(--danger-color)]">{subjectsError}</p> : null}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-4">
              <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setIsFilterOpen((current) => ({ ...current, difficulty: !current.difficulty }))}>
                <span className="text-body font-semibold text-text">Dificuldade</span>
                <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.difficulty ? "rotate-180" : "rotate-0")} />
              </button>
              <div className={cn("grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out", isFilterOpen.difficulty ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0")}>
                <div className="min-h-0 overflow-hidden">
                  <div className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2">
                    {DIFFICULTY_OPTIONS.map((option) => (
                      <label key={option.value} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                        <input type="checkbox" className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue" checked={selectedDifficulties.includes(option.value)} onChange={() => setSelectedDifficulties((current) => toggleFromList(current, option.value))} />
                        <span className="min-w-0 break-words leading-5">{option.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </aside>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="inline-flex items-center gap-2 font-display text-h4 leading-none text-text">
                  <span className="relative inline-block h-[0.95em] w-[0.95em] shrink-0 text-muted opacity-70" aria-hidden="true">
                    <i className="fa-solid fa-book absolute left-0 top-0 text-[0.9em]" />
                    <i className="fa-solid fa-pencil absolute -bottom-[0.03em] -right-[0.12em] text-[0.55em]" />
                  </span>
                  <span>Questões para revisão</span>
                </h2>
                {loading ? (
                  <p className="inline-flex items-center gap-2 self-center text-small text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Atualizando quantidade de questões...
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cameFromProgresso ? (
                  <Button asChild variant="outline">
                    <Link href="/progresso" prefetch={false}>
                      Voltar
                    </Link>
                  </Button>
                ) : null}
                <Button type="button" variant="outline" size="icon" onClick={() => setReloadToken((current) => current + 1)} disabled={loading} aria-label="Atualizar">
                  <RefreshCcw className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="icon" aria-label="Iniciar revisão" onClick={openSetupSheet} disabled={loading}>
                  <Play className="h-4 w-4" />
                </Button>
                <select value={sortFilter} onChange={(event) => setSortFilter(event.target.value as ReviewSortFilter)} className="h-10 min-w-[180px] rounded-lg border border-border bg-[color:var(--ds-surface)] px-3 text-small text-text">
                  {REVIEW_SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error ? <div className="rounded-xl border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10 p-4 text-small text-[color:var(--danger-color)]">{error}</div> : null}
            {loading ? <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface)]"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div> : null}
            {!loading && !error && questions.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-[color:var(--ds-surface)] p-6 text-center text-small text-muted">Nenhuma questão encontrada para os filtros selecionados.</div> : null}

            {!loading && !error && questions.length > 0
              ? questions.map((question) => {
                  const isExpanded = expandedQuestionId === question.question_id
                  const difficulty = difficultyMeta(question.difficulty)
                  const contestName = normalizeContestName(question.contest?.title ?? null)
                  const contestImageUrl = question.contest?.image_url
                    ? resolveImageThumbUrl(question.contest.image_url) || question.contest.image_url
                    : null
                  const hasContestImage = Boolean(contestImageUrl) && !brokenContestImages[question.question_id]
                  const queuedDate = formatQueuedDate(question.queued_at)
                  const isUrgentQuestion = isHighPriorityReviewItem(question.wrong_count)
                  const selectedOptionId = selectedOptionByQuestionId[question.question_id] ?? null
                  const isAnswerVisible = revealAnswerByQuestionId[question.question_id] === true
                  const options = Array.isArray(question.options) ? question.options : []
                  const correctOptionId = question.correct_option_id ?? null

                  return (
                    <div key={question.question_id} className="overflow-hidden rounded-2xl border border-border bg-[color:var(--ds-surface)]">
                      <div className="flex items-start gap-3 px-4 py-4 transition hover:bg-[color:var(--ds-surface-2)]">
                        <button type="button" onClick={() => toggleQuestionExpansion(question.question_id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                          <div className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-[color:var(--ds-surface-2)]">
                            {hasContestImage ? (
                              <img src={contestImageUrl ?? undefined} alt={contestName ? `Concurso ${contestName}` : "Imagem do concurso"} loading="lazy" className="h-full w-full object-cover" onError={() => setBrokenContestImages((current) => ({ ...current, [question.question_id]: true }))} />
                            ) : (
                              <span className="inline-flex h-full w-full items-center justify-center text-small font-semibold text-muted">
                                {contestName ? contestInitial(contestName) : <Building2 className="h-4 w-4" />}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={cn("text-body font-semibold text-text whitespace-pre-line transition-all", isExpanded ? "line-clamp-none" : "line-clamp-2")}>
                              {question.text}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-ui text-muted">
                              {contestName ? <span>{contestName}</span> : <span>Fila de revisão</span>}
                              {question.exam_board?.name ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                                  {question.exam_board.name}
                                </span>
                              ) : null}
                              {question.subject?.name ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                                  {question.subject.name}
                                </span>
                              ) : null}
                              <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-ui font-medium", difficulty.className)}>
                                {difficulty.label}
                              </span>
                              {question.reference_year ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                                  {question.reference_year}
                                </span>
                              ) : null}
                              {isUrgentQuestion ? (
                                <span
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-amber-300 bg-amber-100 text-amber-700"
                                  aria-label="Questão urgente para revisão"
                                  title="Questão urgente para revisão"
                                >
                                  <Flame className="h-3.5 w-3.5" />
                                </span>
                              ) : null}
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-rose-300 bg-rose-50 text-rose-700" aria-label="Errada" title="Errada">
                                <X className="h-3.5 w-3.5 shrink-0 stroke-[2.8]" aria-hidden="true" />
                              </span>
                            </div>
                          </div>
                        </button>

                        <button type="button" onClick={() => toggleQuestionExpansion(question.question_id)} className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-transparent text-muted transition-all duration-300 hover:border-border hover:bg-[color:var(--ds-surface-2)]" aria-label={isExpanded ? "Recolher questão" : "Expandir questão"}>
                          <ChevronDown className={cn("h-5 w-5 transition-transform duration-300", isExpanded ? "rotate-180" : "rotate-0")} />
                        </button>
                      </div>

                      <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-out", isExpanded ? "pointer-events-auto grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0")} aria-hidden={!isExpanded}>
                        <div className={cn("min-h-0 overflow-hidden border-t transition-colors duration-300", isExpanded ? "border-border" : "border-transparent")}>
                          <div className="space-y-3 px-4 py-4">
                            {question.image_url ? <img src={question.image_url} alt="Imagem da questão" loading="lazy" className="max-h-[360px] w-auto max-w-full rounded-xl border border-border object-contain" /> : null}

                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-body font-semibold text-text">Opções de resposta</div>
                                <Button type="button" variant="ghost" size="icon" className={cn("h-9 w-9 rounded-sm border p-0 transition-all duration-300", isAnswerVisible ? "border-brand-blue bg-brand-blue/10 text-brand-blue hover:bg-brand-blue/15" : "border-border text-muted")} onClick={() => handleToggleRevealAnswer(question.question_id)} aria-label={isAnswerVisible ? "Ocultar resposta correta" : "Mostrar resposta correta"} title={isAnswerVisible ? "Ocultar resposta" : "Mostrar resposta"}>
                                  <span className="relative inline-flex h-4 w-4 items-center justify-center">
                                    <Eye className={cn("absolute h-4 w-4 transition-all duration-200", isAnswerVisible ? "scale-75 opacity-0" : "scale-100 opacity-100")} />
                                    <EyeOff className={cn("absolute h-4 w-4 transition-all duration-200", isAnswerVisible ? "scale-100 opacity-100" : "scale-75 opacity-0")} />
                                  </span>
                                </Button>
                              </div>

                              {options.length > 0 ? (
                                options.map((option) => {
                                  const isSelected = selectedOptionId === option.id
                                  const isCorrect = correctOptionId === option.id
                                  const shouldShowCorrect = isAnswerVisible && isCorrect
                                  const isWrongSelected = isAnswerVisible && isSelected && !isCorrect
                                  const optionClass = isAnswerVisible
                                    ? isCorrect
                                      ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)]"
                                      : isWrongSelected
                                        ? "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)]"
                                        : isSelected
                                          ? "border-brand-blue bg-brand-blue/5"
                                          : "border-border bg-[color:var(--ds-surface)]"
                                    : isSelected
                                      ? "border-brand-blue bg-brand-blue/5"
                                      : "border-border bg-[color:var(--ds-surface)]"

                                  return (
                                    <button key={option.id} type="button" onClick={() => handleSelectOption(question.question_id, option.id)} className={cn("w-full rounded-xl border px-3 py-3 text-left transition-colors duration-300", optionClass)}>
                                      <div className="flex items-start gap-3">
                                        <span className={cn("mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-ui font-semibold transition-colors duration-300", shouldShowCorrect ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-border)] text-white" : isWrongSelected ? "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-border)] text-white" : isSelected ? "border-brand-blue bg-brand-blue text-white" : "border-border bg-[color:var(--ds-surface-2)] text-muted")}>
                                          {shouldShowCorrect ? <CheckCircle2 className="h-4 w-4" /> : option.label.toUpperCase()}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                          {option.text ? <div className="text-small text-text">{option.text}</div> : null}
                                          {option.image_url ? <img src={option.image_url} alt={`Imagem da alternativa ${option.label}`} loading="lazy" className="mt-2 max-h-56 w-auto max-w-full rounded-lg border border-border object-contain" /> : null}
                                        </div>
                                      </div>
                                    </button>
                                  )
                                })
                              ) : (
                                <div className="rounded-lg border border-dashed border-border p-3 text-small text-muted">
                                  Esta questão não possui alternativas disponíveis.
                                </div>
                              )}
                            </div>

                            {isAnswerVisible && question.explanation ? (
                              <div className="rounded-xl border border-[#60a5fa] bg-[color:var(--ds-surface)] px-4 py-3 text-small text-text">
                                <div className="flex items-center gap-2 font-semibold">
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#dbeafe] text-[#2563eb]">
                                    <Lightbulb className="h-4 w-4" />
                                  </span>
                                  <span>Explicação</span>
                                </div>
                                <p className="mt-1 whitespace-pre-line">{question.explanation}</p>
                                {question.explanation_image_url ? <img src={question.explanation_image_url} alt="Imagem da explicação" loading="lazy" className="mt-2 max-h-[320px] w-auto max-w-full rounded-lg border border-[#93c5fd] object-contain" /> : null}
                              </div>
                            ) : null}

                            <p className="text-small text-muted">
                              {queuedDate ? `Adicionada na revisão em ${queuedDate}.` : "Adicionada na revisão recentemente."}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              : null}

            {!loading && !error && questions.length > 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}>
                  Anterior
                </Button>
                <div className="text-small text-muted">
                  Página {page} de {Math.max(totalPages, 1)}
                </div>
                <Button type="button" variant="outline" onClick={() => setPage((current) => (totalPages > 0 ? Math.min(totalPages, current + 1) : current + 1))} disabled={loading || page >= Math.max(totalPages, 1)}>
                  Próxima
                </Button>
              </div>
            ) : null}
          </div>
        </section>

        <Dialog
          open={isSetupSheetOpen}
          onOpenChange={(open) => {
            setIsSetupSheetOpen(open)
            if (!open) {
              setSetupStep(1)
              setSetupStartError(null)
            }
          }}
        >
          <DialogContent>
            {/* HEADER */}
            <DialogHeader
              onClose={() => {
                setIsSetupSheetOpen(false)
                setSetupStep(1)
                setSetupStartError(null)
              }}
            >
              {/* Step indicator */}
              <div className="mb-5 flex items-center justify-center gap-0">
                {[1, 2, 3].map((step) => {
                  const isCompleted = setupStep > step
                  const isCurrent = setupStep === step
                  const stepLabel = step === 1 ? "Escopo" : step === 2 ? "Volume" : "Confirmar"
                  return (
                    <div key={step} className="flex items-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-all duration-300",
                            isCompleted
                              ? "bg-brand-blue text-white"
                              : isCurrent
                                ? "bg-brand-blue text-white ring-[3px] ring-brand-blue/20"
                                : "bg-[color:var(--ds-surface-2)] text-muted",
                          )}
                        >
                          {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : step}
                        </span>
                        <span className={cn("text-[10px] font-semibold uppercase tracking-wider transition-colors", isCurrent || isCompleted ? "text-brand-blue" : "text-muted/60")}>
                          {stepLabel}
                        </span>
                      </div>
                      {step < 3 ? (
                        <div className={cn("mb-5 h-[2px] w-12 sm:w-16 transition-colors duration-300", isCompleted ? "bg-brand-blue" : "bg-[color:var(--ds-surface-2)]")} />
                      ) : null}
                    </div>
                  )
                })}
              </div>

              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Etapa {setupStep} de 3 &middot;{" "}
                {setupStep === 1 ? "Escopo" : setupStep === 2 ? "Volume" : "Confirmar"}
              </p>

              <DialogTitle className="mt-1">
                {setupStep === 1 ? "Defina o escopo" : setupStep === 2 ? "Quantas questões?" : "Tudo pronto?"}
              </DialogTitle>

              <DialogDescription>
                {setupStep === 1
                  ? "Escolha o concurso, bancas, disciplinas e dificuldade para esta sessão."
                  : setupStep === 2
                    ? "Selecione o volume com base nas questões disponíveis no seu recorte."
                    : "Revise antes de iniciar. A ordem será aleatória e fixa para toda a sessão."}
              </DialogDescription>
            </DialogHeader>

            {/* BODY */}
            <DialogBody>
              {/* STEP 1: ESCOPO */}
              {setupStep === 1 ? (
                /* Desktop: two-column landscape. Mobile: single column */
                <div className="flex flex-col gap-6 sm:flex-row sm:gap-0 sm:divide-x sm:divide-border">

                  {/* LEFT COLUMN: Concurso */}
                  <div className="flex flex-col gap-3 sm:w-[44%] sm:shrink-0 sm:pr-6">
                    <div>
                      <div className="mb-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-semibold text-text">Concurso</p>
                          {setupContestIds.length > 0 ? (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand-blue/10 px-1.5 text-[11px] font-bold tabular-nums leading-none text-brand-blue">
                              {setupContestIds.length}
                            </span>
                          ) : null}
                        </div>
                        {filteredSetupContests.length > 0 ? (() => {
                          const allSelected = filteredSetupContests.every((c) => setupContestIds.includes(c.id))
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (allSelected) {
                                  setSetupContestIds([])
                                } else {
                                  setSetupContestIds(filteredSetupContests.map((c) => c.id))
                                }
                              }}
                              className="text-[11px] font-medium text-brand-blue hover:underline"
                            >
                              {allSelected ? "Desmarcar todos" : "Selecionar todos"}
                            </button>
                          )
                        })() : null}
                      </div>
                      <div className="relative mb-2.5">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <Input
                          value={setupContestSearch}
                          onChange={(e) => setSetupContestSearch(e.target.value)}
                          placeholder="Buscar concurso"
                          className="h-9 rounded-xl border-border bg-[color:var(--ds-surface-2)] pl-8 text-small shadow-none focus:border-brand-blue/50 focus:ring-1 focus:ring-brand-blue/20"
                        />
                      </div>
                      <div className="scrollbar-soft max-h-[152px] overflow-y-auto rounded-xl border border-border bg-[color:var(--ds-surface)] sm:max-h-[460px]">
                        {filteredSetupContests.length === 0 ? (
                          <p className="px-4 py-3 text-[12px] text-muted">Nenhum concurso encontrado.</p>
                        ) : (
                          filteredSetupContests.map((contest) => {
                            const checked = setupContestIds.includes(contest.id)
                            return (
                              <label
                                key={contest.id}
                                onMouseDown={(e) => e.preventDefault()}
                                className={cn(
                                  "group relative flex cursor-pointer items-center gap-3 border-b border-border/60 px-3.5 py-2.5 transition-all duration-150 last:border-b-0",
                                  checked
                                    ? "bg-brand-blue/[0.04]"
                                    : "hover:bg-[color:var(--ds-surface-2)]",
                                )}
                              >
                                <input type="checkbox" className="sr-only" tabIndex={-1} checked={checked} onChange={() => setSetupContestIds((cur) => toggleFromList(cur, contest.id))} />
                                <span
                                  className={cn(
                                    "inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-all duration-150",
                                    checked
                                      ? "border-brand-blue bg-brand-blue text-white"
                                      : "border-[color:var(--ds-border)] bg-[color:var(--ds-surface)] group-hover:border-brand-blue/40",
                                  )}
                                >
                                  <Check className={cn("h-3 w-3 stroke-[3] transition-all duration-150", checked ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
                                </span>
                                <span className="flex min-w-0 flex-1 items-center gap-2">
                                  <span className={cn("min-w-0 truncate text-[13px] leading-5", checked ? "font-semibold text-text" : "font-medium text-text")}>{contest.name}</span>
                                  <span className={cn(
                                    "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none",
                                    contest.isAiGenerated
                                      ? "border-violet-400/35 bg-violet-400/10 text-violet-200"
                                      : "border-brand-blue/25 bg-brand-blue/10 text-brand-blue",
                                  )}>
                                    {contest.isAiGenerated ? "Simulado" : "Concurso"}
                                  </span>
                                </span>
                                <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] tabular-nums", checked ? "bg-brand-blue/10 font-semibold text-brand-blue" : "text-muted")}>
                                  {contest.pendingCount.toLocaleString("pt-BR")}
                                </span>
                              </label>
                            )
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Bancas + Disciplinas + Dificuldade */}
                  <div className="flex flex-col gap-5 sm:flex-1 sm:pl-6">

                    {/* Bancas */}
                    <div>
                      <div className="mb-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-semibold text-text">Bancas</p>
                          {setupExamBoardIds.length > 0 && !setupUseAllExamBoards ? (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand-blue/10 px-1.5 text-[11px] font-bold tabular-nums leading-none text-brand-blue">
                              {setupExamBoardIds.length}
                            </span>
                          ) : null}
                          {setupModalExamBoardsRefreshing ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Atualizando...
                            </span>
                          ) : null}
                        </div>
                        {!setupModalExamBoardsLoading && setupModalExamBoards.length > 0 ? (() => {
                          const allSelected =
                            setupUseAllExamBoards ||
                            setupModalExamBoards.every((b) => setupExamBoardIds.includes(b.id))
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (allSelected) {
                                  setSetupUseAllExamBoards(false)
                                  setSetupExamBoardIds([])
                                } else {
                                  setSetupUseAllExamBoards(true)
                                  setSetupExamBoardIds(setupModalExamBoards.map((b) => b.id))
                                }
                              }}
                              className="text-[11px] font-medium text-brand-blue hover:underline"
                            >
                              {allSelected ? "Desmarcar todas" : "Selecionar todas"}
                            </button>
                          )
                        })() : null}
                      </div>
                      <div className="relative mb-2.5">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <Input
                          value={setupExamBoardSearch}
                          onChange={(e) => setSetupExamBoardSearch(e.target.value)}
                          placeholder="Buscar banca..."
                          className="h-9 rounded-xl border-border bg-[color:var(--ds-surface-2)] pl-8 text-small shadow-none focus:border-brand-blue/50 focus:ring-1 focus:ring-brand-blue/20"
                        />
                      </div>
                      <div className="scrollbar-soft h-[152px] overflow-y-auto rounded-xl border border-border bg-[color:var(--ds-surface)] sm:h-[120px]">
                        {setupModalExamBoardsLoading ? (
                          <div className="space-y-2 px-3 py-3">
                            {[0, 1, 2, 3].map((row) => (
                              <div
                                key={`setup-board-skeleton-${row}`}
                                className="h-8 animate-pulse rounded-lg bg-[color:var(--ds-surface-2)]"
                              />
                            ))}
                          </div>
                        ) : setupModalExamBoards.length === 0 ? (
                          <p className="px-4 py-3 text-[12px] text-muted">
                            {setupExamBoardSearch.trim() ? "Nenhuma banca encontrada." : "Nenhuma banca disponível para este recorte."}
                          </p>
                        ) : (
                          <div className={cn("transition-opacity duration-200", setupModalExamBoardsRefreshing ? "opacity-80" : "opacity-100")}>
                            {setupModalExamBoards.map((board) => {
                              const checked = setupUseAllExamBoards || setupExamBoardIds.includes(board.id)
                              return (
                                <label
                                  key={board.id}
                                  onMouseDown={(e) => e.preventDefault()}
                                  className={cn(
                                    "group relative flex cursor-pointer items-center gap-3 border-b border-border/60 px-3.5 py-2.5 transition-all duration-150 last:border-b-0",
                                    checked
                                      ? "bg-brand-blue/[0.04]"
                                      : "hover:bg-[color:var(--ds-surface-2)]",
                                  )}
                                >
                                  <input type="checkbox" className="sr-only" tabIndex={-1} checked={checked} onChange={() => { setSetupUseAllExamBoards(false); setSetupExamBoardIds((cur) => { const base = setupUseAllExamBoards ? setupModalExamBoards.map((item) => item.id) : cur; return toggleFromList(base, board.id) }) }} />
                                  <span
                                    className={cn(
                                      "inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-all duration-150",
                                      checked
                                        ? "border-brand-blue bg-brand-blue text-white"
                                        : "border-[color:var(--ds-border)] bg-[color:var(--ds-surface)] group-hover:border-brand-blue/40",
                                    )}
                                  >
                                    <Check className={cn("h-3 w-3 stroke-[3] transition-all duration-150", checked ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
                                  </span>
                                  <span className={cn("min-w-0 flex-1 truncate text-[13px] leading-5", checked ? "font-semibold text-text" : "font-medium text-text")}>{board.name}</span>
                                  {typeof board.pendingCount === "number" ? (
                                    <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] tabular-nums", checked ? "bg-brand-blue/10 font-semibold text-brand-blue" : "text-muted")}>
                                      {board.pendingCount.toLocaleString("pt-BR")}
                                    </span>
                                  ) : null}
                                </label>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Disciplinas */}
                    <div>
                      <div className="mb-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-semibold text-text">Disciplinas</p>
                          {setupSubjectIds.length > 0 && !setupUseAllSubjects ? (
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand-blue/10 px-1.5 text-[11px] font-bold tabular-nums leading-none text-brand-blue">
                              {setupSubjectIds.length}
                            </span>
                          ) : null}
                          {setupModalSubjectsRefreshing ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Atualizando...
                            </span>
                          ) : null}
                        </div>
                        {!setupModalSubjectsLoading && setupModalSubjects.length > 0 ? (() => {
                          const allSelected =
                            setupUseAllSubjects ||
                            setupModalSubjects.every((s) => setupSubjectIds.includes(s.id))
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (allSelected) {
                                  setSetupUseAllSubjects(false)
                                  setSetupSubjectIds([])
                                } else {
                                  setSetupUseAllSubjects(true)
                                  setSetupSubjectIds(setupModalSubjects.map((s) => s.id))
                                }
                              }}
                              className="text-[11px] font-medium text-brand-blue hover:underline"
                            >
                              {allSelected ? "Desmarcar todas" : "Selecionar todas"}
                            </button>
                          )
                        })() : null}
                      </div>
                      <div className="relative mb-2.5">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <Input
                          value={setupSubjectSearch}
                          onChange={(e) => setSetupSubjectSearch(e.target.value)}
                          placeholder="Buscar disciplina..."
                          className="h-9 rounded-xl border-border bg-[color:var(--ds-surface-2)] pl-8 text-small shadow-none focus:border-brand-blue/50 focus:ring-1 focus:ring-brand-blue/20"
                        />
                      </div>
                      <div className="scrollbar-soft h-[152px] overflow-y-auto rounded-xl border border-border bg-[color:var(--ds-surface)] sm:h-[120px]">
                        {setupModalSubjectsLoading ? (
                          <div className="space-y-2 px-3 py-3">
                            {[0, 1, 2, 3].map((row) => (
                              <div
                                key={`setup-subject-skeleton-${row}`}
                                className="h-8 animate-pulse rounded-lg bg-[color:var(--ds-surface-2)]"
                              />
                            ))}
                          </div>
                        ) : setupModalSubjects.length === 0 ? (
                          <p className="px-4 py-3 text-[12px] text-muted">
                            {setupSubjectSearch.trim() ? "Nenhuma disciplina encontrada." : "Nenhuma disciplina disponível para este recorte."}
                          </p>
                        ) : (
                          <div className={cn("transition-opacity duration-200", setupModalSubjectsRefreshing ? "opacity-80" : "opacity-100")}>
                            {setupModalSubjects.map((subject) => {
                              const checked = setupUseAllSubjects || setupSubjectIds.includes(subject.id)
                              return (
                                <label
                                  key={subject.id}
                                  onMouseDown={(e) => e.preventDefault()}
                                  className={cn(
                                    "group relative flex cursor-pointer items-center gap-3 border-b border-border/60 px-3.5 py-2.5 transition-all duration-150 last:border-b-0",
                                    checked
                                      ? "bg-brand-blue/[0.04]"
                                      : "hover:bg-[color:var(--ds-surface-2)]",
                                  )}
                                >
                                  <input type="checkbox" className="sr-only" tabIndex={-1} checked={checked} onChange={() => { setSetupUseAllSubjects(false); setSetupSubjectIds((cur) => { const base = setupUseAllSubjects ? setupModalSubjects.map((item) => item.id) : cur; return toggleFromList(base, subject.id) }) }} />
                                  <span
                                    className={cn(
                                      "inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-all duration-150",
                                      checked
                                        ? "border-brand-blue bg-brand-blue text-white"
                                        : "border-[color:var(--ds-border)] bg-[color:var(--ds-surface)] group-hover:border-brand-blue/40",
                                    )}
                                  >
                                    <Check className={cn("h-3 w-3 stroke-[3] transition-all duration-150", checked ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
                                  </span>
                                  <span className={cn("min-w-0 flex-1 truncate text-[13px] leading-5", checked ? "font-semibold text-text" : "font-medium text-text")}>{subject.name}</span>
                                  {typeof subject.pendingCount === "number" ? (
                                    <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] tabular-nums", checked ? "bg-brand-blue/10 font-semibold text-brand-blue" : "text-muted")}>
                                      {subject.pendingCount.toLocaleString("pt-BR")}
                                    </span>
                                  ) : null}
                                </label>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Dificuldade */}
                    <div>
                      <div className="mb-2.5 flex items-baseline justify-between">
                        <p className="text-[13px] font-semibold text-text">Dificuldade</p>
                        <p className="text-[11px] text-muted">Vazio = todas incluídas</p>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {DIFFICULTY_OPTIONS.map((opt) => {
                          const sel = setupDifficulties.includes(opt.value)
                          const pendingCount = setupDifficultyCounts[opt.value] ?? 0
                          const colorMap = {
                            easy: {
                              active: "border-emerald-500 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20",
                              idle: "border-border text-text hover:border-emerald-400/60 hover:bg-emerald-50/40",
                              dot: "bg-emerald-500",
                            },
                            medium: {
                              active: "border-amber-500 bg-amber-50 text-amber-700 ring-1 ring-amber-500/20",
                              idle: "border-border text-text hover:border-amber-400/60 hover:bg-amber-50/40",
                              dot: "bg-amber-500",
                            },
                            hard: {
                              active: "border-rose-500 bg-rose-50 text-rose-700 ring-1 ring-rose-500/20",
                              idle: "border-border text-text hover:border-rose-400/60 hover:bg-rose-50/40",
                              dot: "bg-rose-500",
                            },
                          }
                          const colors = colorMap[opt.value as keyof typeof colorMap]
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setSetupDifficulties((cur) => toggleFromList(cur, opt.value))}
                              className={cn(
                                "relative flex items-center justify-center gap-2 rounded-xl border px-2 py-3 text-[13px] font-semibold transition-all duration-150",
                                sel ? colors.active : colors.idle,
                              )}
                            >
                              <span className={cn("h-2 w-2 rounded-full transition-transform duration-150", colors.dot, sel ? "scale-100" : "scale-75 opacity-50")} />
                              <span>{opt.label}</span>
                              <span className={cn(
                                "rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                                sel ? "bg-white/50" : "bg-[color:var(--ds-surface-2)] text-muted",
                              )}>
                                {setupDifficultyCountsLoading ? "..." : pendingCount.toLocaleString("pt-BR")}
                              </span>
                              {sel ? (
                                <span className="absolute right-2 top-2">
                                  <Check className="h-3 w-3 stroke-[3] opacity-60" />
                                </span>
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className={cn(
                      "rounded-xl border px-3.5 py-3 transition-colors",
                      setupAvailableLoading
                        ? "border-border bg-[color:var(--ds-surface-2)]"
                        : setupAvailableCount > 0 && !setupAvailableError
                          ? "border-brand-blue/25 bg-brand-blue/5"
                          : "border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10",
                    )}>
                      {setupAvailableLoading ? (
                        <div className="flex items-center gap-2 text-[12px] text-muted">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Calculando questões do recorte...
                        </div>
                      ) : setupAvailableError ? (
                        <p className="text-[12px] text-[color:var(--danger-color)]">{setupAvailableError}</p>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                              Questões no recorte
                            </p>
                            <p className={cn("mt-1 text-[12px]", setupAvailableCount > 0 ? "text-muted" : "text-[color:var(--danger-color)]")}>
                              {setupAvailableCount > 0
                                ? "Esse é o total real disponível para avançar."
                                : "Ajuste o concurso, banca, disciplina ou dificuldade para liberar a sessão."}
                            </p>
                          </div>
                          <span className={cn(
                            "shrink-0 font-display text-[26px] font-bold tabular-nums leading-none",
                            setupAvailableCount > 0 ? "text-brand-blue" : "text-[color:var(--danger-color)]",
                          )}>
                            {setupAvailableCount.toLocaleString("pt-BR")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}

              {/* STEP 2: VOLUME */}
              {setupStep === 2 ? (
                <div className="mx-auto w-full max-w-md space-y-5">
                  {/* Available count */}
                  <div className={cn(
                    "rounded-xl border px-4 py-4 text-center transition-colors",
                    setupAvailableLoading
                      ? "border-border bg-[color:var(--ds-surface-2)]"
                      : setupAvailableCount > 0
                        ? "border-brand-blue/25 bg-brand-blue/5"
                        : "border-border bg-[color:var(--ds-surface-2)]",
                  )}>
                    {setupAvailableLoading ? (
                      <div className="flex items-center justify-center gap-2.5 text-[13px] text-muted">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Calculando questões disponíveis⬦
                      </div>
                    ) : (
                      <>
                        <p className="font-display text-[2.25rem] font-bold leading-none tabular-nums text-text">
                          {setupAvailableCount.toLocaleString("pt-BR")}
                        </p>
                        <p className="mt-1.5 text-[12px] text-muted">
                          {setupAvailableCount === 1 ? "questão disponível" : "questões disponíveis"} no recorte
                        </p>
                      </>
                    )}
                    {setupAvailableError ? (
                      <p className="mt-2 text-[12px] text-[color:var(--danger-color)]">{setupAvailableError}</p>
                    ) : null}
                  </div>

                  <div>
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-text">Tamanho da sessão</p>
                      {setupAvailableCount > 0 ? (
                        <span className="text-[11px] text-muted">
                          Escolha entre 1 e {setupAvailableCount.toLocaleString("pt-BR")}
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={setupAvailableCount <= 0}
                        onClick={() => setSetupQuestionCount(setupAvailableCount)}
                        className={cn(
                          "relative rounded-xl border px-4 py-4 text-left transition-all sm:col-span-2",
                          setupQuestionCount === setupAvailableCount && setupAvailableCount > 0
                            ? "border-brand-blue bg-brand-blue/8 shadow-[0_0_0_1px_var(--brand-blue)]"
                            : "border-border hover:border-brand-blue/40",
                          setupAvailableCount <= 0 && "cursor-not-allowed opacity-35",
                        )}
                      >
                        {setupQuestionCount === setupAvailableCount && setupAvailableCount > 0 ? (
                          <span className="absolute right-3 top-3 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-blue">
                            <CheckCircle2 className="h-3 w-3 text-white" />
                          </span>
                        ) : null}
                        <p className={cn(
                          "text-[17px] font-bold tabular-nums leading-none",
                          setupQuestionCount === setupAvailableCount && setupAvailableCount > 0 ? "text-brand-blue" : "text-text",
                        )}>
                          {setupAvailableCount.toLocaleString("pt-BR")}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">todas disponíveis</p>
                      </button>

                      {setupPresetQuestionCounts.map((count) => {
                        const selected = setupQuestionCount === count
                        return (
                          <button
                            key={`setup-count-${count}`}
                            type="button"
                            onClick={() => setSetupQuestionCount(count)}
                            className={cn(
                              "relative rounded-xl border px-4 py-4 text-left transition-all",
                              selected
                                ? "border-brand-blue bg-brand-blue/8 shadow-[0_0_0_1px_var(--brand-blue)]"
                                : "border-border hover:border-brand-blue/40",
                            )}
                          >
                            {selected ? (
                              <span className="absolute right-3 top-3 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-blue">
                                <CheckCircle2 className="h-3 w-3 text-white" />
                              </span>
                            ) : null}
                            <p className={cn("text-[17px] font-bold tabular-nums leading-none", selected ? "text-brand-blue" : "text-text")}>
                              {count}
                            </p>
                            <p className="mt-1 text-[11px] text-muted">questões</p>
                          </button>
                        )
                      })}

                      <div className="rounded-xl border border-border bg-[color:var(--ds-surface)] px-4 py-3.5 sm:col-span-2">
                        <p className="text-[12px] font-semibold text-text">Quantidade personalizada</p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={setupAvailableCount <= 0 || setupQuestionCount <= 1}
                            onClick={() => {
                              if (setupAvailableCount <= 0) return
                              setSetupQuestionCount((current) => Math.max(1, Math.min(setupAvailableCount, current - 1)))
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text transition-colors hover:border-brand-blue/40 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Diminuir quantidade"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <Input
                            type="number"
                            min={1}
                            max={setupAvailableCount}
                            inputMode="numeric"
                            value={setupQuestionCount > 0 ? String(setupQuestionCount) : ""}
                            onChange={(event) => {
                              const raw = event.target.value.replace(/[^\d]/g, "")
                              if (!raw) {
                                setSetupQuestionCount(0)
                                return
                              }
                              const parsed = Number(raw)
                              if (!Number.isFinite(parsed)) {
                                setSetupQuestionCount(0)
                                return
                              }
                              setSetupQuestionCount(Math.max(1, Math.min(setupAvailableCount, Math.trunc(parsed))))
                            }}
                            onBlur={() => {
                              if (setupAvailableCount <= 0) {
                                setSetupQuestionCount(0)
                                return
                              }
                              if (setupQuestionCount <= 0) {
                                setSetupQuestionCount(setupAvailableCount)
                              }
                            }}
                            disabled={setupAvailableCount <= 0}
                            placeholder="0"
                            className="h-9 text-center text-[14px] font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={setupAvailableCount <= 0 || setupQuestionCount >= setupAvailableCount}
                            onClick={() => {
                              if (setupAvailableCount <= 0) return
                              setSetupQuestionCount((current) => {
                                const base = current <= 0 ? 1 : current + 1
                                return Math.max(1, Math.min(setupAvailableCount, base))
                              })
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text transition-colors hover:border-brand-blue/40 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Aumentar quantidade"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] text-muted">
                          Digite um valor entre 1 e {setupAvailableCount.toLocaleString("pt-BR")}.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* STEP 3: CONFIRMAR */}
              {setupStep === 3 ? (
                <div className="mx-auto w-full max-w-md space-y-4">
                  <div className="overflow-hidden rounded-xl border border-border">
                    {[
                      { label: setupSelectedContestKindLabel, value: setupSelectedContestName },
                      {
                        label: "Bancas",
                        value: setupUseAllExamBoards
                          ? "Todas"
                          : setupExamBoardIds.length > 0
                          ? `${setupExamBoardIds.length} selecionada${setupExamBoardIds.length > 1 ? "s" : ""}`
                          : "Todas",
                      },
                      {
                        label: "Disciplinas",
                        value: setupUseAllSubjects
                          ? "Todas"
                          : setupSubjectIds.length > 0
                          ? `${setupSubjectIds.length} selecionada${setupSubjectIds.length > 1 ? "s" : ""}`
                          : "Todas",
                      },
                      {
                        label: "Dificuldade",
                        value: setupDifficulties.length > 0
                          ? setupDifficulties.map((d) => DIFFICULTY_OPTIONS.find((o) => o.value === d)?.label ?? d).join(", ")
                          : "Todas",
                      },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex items-center justify-between gap-4 border-b border-border bg-[color:var(--ds-surface)] px-4 py-3 last:border-b-0">
                        <span className="text-[12px] text-muted">{label}</span>
                        <span className="max-w-[55%] text-right text-[13px] font-medium text-text">{value}</span>
                      </div>
                    ))}
                    {/* Quantity row - highlighted */}
                    <div className="flex items-center justify-between gap-4 border-t border-brand-blue/20 bg-brand-blue/5 px-4 py-3.5">
                      <span className="text-[12px] font-semibold text-brand-blue">Questões na sessão</span>
                      <span className="font-display text-[22px] font-bold tabular-nums leading-none text-brand-blue">
                        {setupQuestionCount.toLocaleString("pt-BR")}
                      </span>
                    </div>
                  </div>

                  <p className="text-[12px] leading-relaxed text-muted">
                    A sessão iniciará em modo revisão com {setupQuestionCount.toLocaleString("pt-BR")} {setupQuestionCount === 1 ? "questão" : "questões"} em ordem aleatória fixa. Você terá até 4 horas para concluir.
                  </p>
                </div>
              ) : null}

              {setupStartError ? (
                <div className="mt-4 rounded-xl border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10 px-4 py-3 text-[12px] text-[color:var(--danger-color)]">
                  {setupStartError}
                </div>
              ) : null}
            </DialogBody>

            {/* FOOTER */}
            <DialogFooter className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (setupStep === 1) { setIsSetupSheetOpen(false); return }
                  setSetupStep((cur) => (cur > 1 ? ((cur - 1) as 1 | 2 | 3) : cur))
                }}
                disabled={startingSession}
                className="min-w-[100px]"
              >
                {setupStep === 1 ? (
                  "Cancelar"
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Voltar
                  </span>
                )}
              </Button>

              {setupStep < 3 ? (
                <Button
                  type="button"
                  onClick={() => setSetupStep((cur) => (cur < 3 ? ((cur + 1) as 1 | 2 | 3) : cur))}
                  disabled={
                    (setupStep === 1 && !canAdvanceFromSetupScope) ||
                    (setupStep === 2 && !hasValidSetupQuestionCount) ||
                    setupAvailableLoading
                  }
                  className="min-w-[128px] !bg-none !bg-[color:var(--ds-primary)] text-white hover:!bg-[color:var(--ds-primary-hover)] active:brightness-[0.98]"
                >
                  <span className="inline-flex items-center gap-1">
                    Avançar
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => void startReviewSession()}
                  disabled={startingSession || !hasValidSetupQuestionCount || setupAvailableCount <= 0}
                  className="min-w-[148px] !bg-none !bg-[color:var(--ds-primary)] text-white hover:!bg-[color:var(--ds-primary-hover)] active:brightness-[0.98]"
                >
                  {startingSession ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Iniciando
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Iniciar sessão
                    </span>
                  )}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      {quotaLimitModal}
    </div>
  )
}
