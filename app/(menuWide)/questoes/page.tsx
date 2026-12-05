"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createPortal } from "react-dom"
import { toast } from "sonner"
import type { NoteItem } from "@/components/anotacoes/types"
import { QuestionNoteDialog, type QuestionNoteDraft } from "@/components/anotacoes/QuestionNoteDialog"
import { TrialAdsSlot } from "@/components/ads/TrialAdsSlot"
import { defaultFilters, type FiltersValue } from "@/components/questoes/FiltersSection"
import { QuestionsBankWorkspace } from "@/components/questoes/QuestionsBankWorkspace"
import { SessionQuestionCard } from "@/components/questoes/SessionQuestionCard"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Textarea } from "@/components/ui/textarea"
import { ApiError, apiFetch } from "@/lib/http"
import { cn } from "@/lib/cn"
import { getJwtSubject } from "@/lib/jwt"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import { dispatchReviewQueueUpdatedEvent } from "@/lib/review-events"
import { SPLIT_QUESTION_BANKS } from "@/lib/features"
import { getStoredSession } from "@/lib/session"
import {
  ANSWER_FEEDBACK_SOUND_STORAGE_KEY,
  getAnswerFeedbackSoundEnabled,
  playAnswerFeedbackSound,
  setAnswerFeedbackSoundEnabled,
} from "@/lib/answer-feedback-sound"
import {
  QUESTION_BUG_CATEGORIES,
  type QuestionBugCategoryId,
  submitQuestionBugReport,
} from "@/lib/question-bug-report"
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  BarChart3,
  Briefcase,
  BookOpen,
  Bug,
  CheckCircle2,
  Clock,
  Frown,
  Landmark,
  Loader2,
  ListChecks,
  Lock,
  Minus,
  MoveHorizontal,
  Play,
  Plus,
  RefreshCcw,
  Sparkles,
  Star,
  StopCircle,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react"

type SessionInfo = {
  id: string
  status: "active" | "stopped" | "completed" | "abandoned"
  started_at: string
  ends_at: string
  duration_sec: number
  question_count: number
}

type ExamBoardPayload = {
  id: string
  name: string
}

type SubjectPayload = {
  id: string
  name: string
}

type QuestionPayload = {
  id: string
  type: string
  text: string
  image_url?: string | null
  difficulty: string
  is_favorite?: boolean
  answer_format?: string
  sequence_length?: number
  options: Array<{ id: string; label: string; text?: string | null; image_url?: string | null }>
  exam_board?: ExamBoardPayload | null
  contest?: { id: string; title: string } | null
  subject?: SubjectPayload | null
  correct_option_id?: string | null
  explanation?: string | null
  explanation_image_url?: string | null
  is_ai_generated?: boolean | null
}

type SessionBufferedItem = {
  position: number
  question: QuestionPayload
}

type SessionQuestionBuffer = {
  items: SessionBufferedItem[]
  exhausted: boolean
  after_position: number | null
}

type SessionStartResponse = {
  session: SessionInfo
  delivery_mode?: "PRELOADED" | "BUFFERED"
  questions?: SessionBufferedItem[]
  next: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
  question_quota?: QuestionsQuotaResponse | null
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
  question_quota?: QuestionsQuotaResponse | null
}

type SessionNextResponse = {
  next: SessionBufferedItem | null
  buffer?: SessionQuestionBuffer
  question_quota?: QuestionsQuotaResponse | null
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
    status: "stopped" | "abandoned" | "completed" | "active"
    total: number
    answered: number
    remaining: number
  }
  question_quota?: QuestionsQuotaResponse | null
}

type SessionFinishResponse = {
  ok: boolean
  session: {
    id: string
    status: "completed" | "stopped" | "abandoned" | "active"
    total: number
    answered: number
    remaining: number
  }
  summary?: {
    total_questions: number
    total_correct: number
    total_wrong: number
  }
  quota_limit_reached?: boolean
  question_quota?: QuestionsQuotaResponse | null
}

const toSecondsLabel = (totalSec: number) => {
  const clamped = Math.max(0, Math.floor(totalSec))
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

type UiErrorKind = "no_questions" | "not_enough" | "generic"

const renderPortal = (node: React.ReactNode) => {
  if (typeof document === "undefined") return node
  return createPortal(node, document.body)
}

const useDebouncedValue = (value: string, delayMs = 300) => {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

const timeOptions = [1, 10, 20, 30, 40, 50, 60]
const DEFAULT_DURATION_MIN = 20
const QUESTION_COUNT_MIN = 10
const QUESTION_COUNT_MAX = 100
const QUESTION_COUNT_STEP = 10
const DEFAULT_QUESTION_COUNT = 50
const FAVORITE_QUESTIONS_PAGE_SIZE = 5
const GRID_SKELETON_COUNT = 15
const SESSION_BUFFER_TARGET_SIZE = 5
const SESSION_BUFFER_REFILL_THRESHOLD = 2
const ANSWER_SYNC_RETRY_BASE_MS = 800
const ANSWER_SYNC_RETRY_MAX_MS = 30_000
const PENDING_ANSWER_OUTBOX_STORAGE_KEY = "presenq_questions_answer_outbox_v1"
const PENDING_ANSWER_OUTBOX_VERSION = 1
const PENDING_ANSWER_OUTBOX_MAX_AGE_MS = 24 * 60 * 60 * 1000
const PENDING_ANSWER_KEEPALIVE_FLUSH_BATCH = 4
const SESSION_SYNC_PENDING_STORAGE_KEY = "presenq_session_sync_pending"
const SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY = "presenq_session_finalization_nav_toast_pending"
const SESSION_FINALIZATION_PENDING_ID_KEY = "presenq_session_finalization_pending_id"
const SESSION_FINALIZATION_PENDING_USER_ID_KEY = "presenq_session_finalization_pending_user_id"
const SESSION_FINALIZATION_START_EVENT = "session:finalization:start"
const BACK_BUTTON_CLASSNAME =
  "mb-3 rounded-full !border-brand-purple !bg-brand-purple !text-white shadow-sm hover:!border-brand-purple hover:!bg-brand-purple/90"

const LEFT_SIDEBAR_VISIBILITY_EVENT = "qs-left-sidebar-visibility-change"

const getCurrentSessionUserId = () => {
  const session = getStoredSession()
  const token = typeof session?.accessToken === "string" ? session.accessToken : ""
  return token ? getJwtSubject(token) : null
}

const isTextEntryTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"))
}

type PendingAnswerOutboxPayload = {
  version: number
  updated_at: number
  items: PendingAnswerSyncItem[]
}

type LeaveModalContext = "sessao_ativa"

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

type FavoriteQuestionItem = {
  id: string
  question_number: number | null
  text: string
  contest_id: string | null
  contest_title: string | null
  subject_name: string | null
  saved_at: string
}

type FavoriteQuestionsListResponse = {
  data?: Array<{
    id?: string
    question_id?: string
    type?: string | null
    text?: string | null
    image_url?: string | null
    difficulty?: string | null
    is_favorite?: boolean
    favorited_at?: string | null
    queued_at?: string | null
    contest?: { id: string; title: string } | null
    contest_title?: string | null
    subject?: { id: string; name: string } | null
    subject_name?: string | null
  }>
  pagination?: {
    page?: number
    page_size?: number
    total?: number
    total_pages?: number
  }
  question_quota?: QuestionsQuotaResponse | null
}

type FavoriteQuestionDetailOption = {
  id: string
  label: string
  text: string | null
  image_url: string | null
}

type FavoriteQuestionDetail = {
  id: string
  text: string
  image_url: string | null
  type: string | null
  difficulty: string | null
  answer_format: string | null
  sequence_length: number | null
  contest_title: string | null
  subject_name: string | null
  exam_board_name: string | null
  options: FavoriteQuestionDetailOption[]
}

const getBugCategoryVisual = (categoryId: QuestionBugCategoryId) => {
  switch (categoryId) {
    case "wrong_answer":
      return {
        Icon: CheckCircle2,
        iconClassName: "text-emerald-600",
        selectedClassName: "border-emerald-400/70 bg-emerald-500/15",
      }
    case "wrong_statement":
      return {
        Icon: AlertTriangle,
        iconClassName: "text-amber-600",
        selectedClassName: "border-amber-400/70 bg-amber-500/15",
      }
    case "missing_option":
      return {
        Icon: ListChecks,
        iconClassName: "text-sky-600",
        selectedClassName: "border-sky-400/70 bg-sky-500/15",
      }
    case "technical_issue":
      return {
        Icon: Bug,
        iconClassName: "text-rose-600",
        selectedClassName: "border-rose-400/70 bg-rose-500/15",
      }
    default:
      return {
        Icon: Frown,
        iconClassName: "text-slate-600",
        selectedClassName: "border-slate-300/70 bg-slate-500/20",
      }
  }
}

type PrepareNotePayloadResult =
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | {
      kind: "payload"
      payload: {
        title: string
        content: string
      }
    }

const normalizeText = (value: string) => value.trim()

const buildQuestionPreview = (value: string) => {
  const normalized = normalizeText(value).replace(/\s+/g, " ")
  if (!normalized) return ""
  if (normalized.length <= 320) return normalized
  return `${normalized.slice(0, 317).trimEnd()}...`
}

const prepareNotePayload = (titleInput: string, contentInput: string): PrepareNotePayloadResult => {
  const normalizedTitle = normalizeText(titleInput)
  const normalizedContent = normalizeText(contentInput)

  if (!normalizedTitle && !normalizedContent) {
    return { kind: "empty" }
  }

  const title = normalizedTitle || "Sem título"
  const content = normalizedContent || "Sem conteúdo"

  if (title.length > 120) {
    return { kind: "error", message: "Título com no máximo 120 caracteres." }
  }
  if (content.length > 20000) {
    return { kind: "error", message: "Conteúdo com no máximo 20000 caracteres." }
  }

  return {
    kind: "payload",
    payload: {
      title,
      content,
    },
  }
}

const shouldRetryWithoutColor = (error: unknown) => {
  if (!(error instanceof ApiError)) return false
  return error.status === 400 || error.status === 422
}

type NetflixCardProps = {
  title: string
  imageUrl?: string | null
  subtitle?: string | null
  selected?: boolean
  disabled?: boolean
  locked?: boolean
  lockedLabel?: string
  centerTitle?: boolean
  backgroundClassName?: string
  aspect?: "wide" | "poster"
  size?: "md" | "sm"
  variant?: "default" | "onboarding"
  muted?: boolean
  className?: string
  imageClassName?: string
  titleClassName?: string
  subtitleClassName?: string
  stretch?: boolean
  onClick?: () => void
}

type NetflixCardSkeletonProps = {
  aspect?: "wide" | "poster"
  className?: string
  stretch?: boolean
}

type MobileSelectionRowProps = {
  title: string
  subtitle?: string | null
  imageUrl?: string | null
  selected?: boolean
  disabled?: boolean
  locked?: boolean
  lockedLabel?: string
  onClick?: () => void
}

const NetflixCard = ({
  title,
  imageUrl,
  subtitle,
  selected,
  disabled,
  locked,
  lockedLabel = "Em breve",
  centerTitle,
  backgroundClassName,
  aspect = "wide",
  size = "md",
  variant = "default",
  muted,
  className,
  imageClassName,
  titleClassName,
  subtitleClassName,
  stretch,
  onClick,
}: NetflixCardProps) => {
  const resolvedImageUrl = imageUrl ?? undefined
  const hasImage = Boolean(resolvedImageUrl)
  const isOnboardingVariant = variant === "onboarding"
  const sizeClass =
    stretch
      ? aspect === "poster"
        ? "w-full aspect-[2/3]"
        : "w-full aspect-[16/9]"
      : aspect === "poster"
        ? size === "sm"
          ? "w-[130px] sm:w-[150px] aspect-[2/3]"
          : "w-[180px] sm:w-[200px] aspect-[2/3]"
        : size === "sm"
          ? "w-[160px] sm:w-[180px] aspect-[16/9]"
          : "w-[220px] sm:w-[240px] aspect-[16/9]"
  const stateClass = isOnboardingVariant
    ? selected
      ? hasImage
        ? "border-brand-blue/60 bg-white shadow-[0_18px_40px_rgba(37,99,235,0.18)]"
        : "border-brand-blue/60 bg-slate-800 shadow-[0_18px_40px_rgba(37,99,235,0.18)]"
      : hasImage
        ? "border-white/70 bg-white/70"
        : "border-slate-500/70 bg-slate-800"
    : selected
      ? "border-emerald-400 ring-2 ring-emerald-400"
      : "border-white/30"
  const interactiveClass = disabled || locked
    ? isOnboardingVariant
      ? "opacity-70 cursor-not-allowed"
      : "opacity-60 cursor-not-allowed"
    : isOnboardingVariant && selected
      ? ""
      : "hover:-translate-y-1 hover:shadow-lg"
  const shouldExpandFooter = !centerTitle && !disabled && !locked
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || locked}
      className={cn(
        "group relative min-w-0 overflow-hidden border shadow-sm transition-all duration-300 ease-out cursor-pointer [&_*]:cursor-inherit",
        isOnboardingVariant ? "rounded-3xl" : "rounded-2xl",
        stretch ? "" : "flex-none",
        sizeClass,
        muted ? "grayscale opacity-60" : null,
        className,
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40",
        interactiveClass,
        stateClass,
      )}
    >
      {hasImage ? (
        <img
          src={resolvedImageUrl}
          alt={title}
          loading="lazy"
          className={cn(
            "absolute inset-0 h-full w-full object-cover pointer-events-none select-none",
            isOnboardingVariant && "object-[center_20%] opacity-95 transition duration-300",
            isOnboardingVariant && (selected ? "scale-[1.03] blur-[1.5px]" : "scale-100 blur-0"),
            imageClassName,
          )}
        />
      ) : (
        <div
          className={cn(
            "absolute inset-0 pointer-events-none",
            backgroundClassName ?? "bg-[linear-gradient(135deg,rgba(15,23,42,0.92),rgba(51,65,85,0.85))]",
          )}
        />
      )}
      {isOnboardingVariant ? (
        <>
          {selected && hasImage ? <div className="absolute inset-0 pointer-events-none bg-slate-950/40" /> : null}
          {selected ? <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-slate-950/70 via-slate-950/30 to-transparent" /> : null}
        </>
      ) : (
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-slate-950/70 via-slate-950/25 to-transparent" />
      )}
      {centerTitle ? (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center pointer-events-none">
          <div
            className={cn(
              "max-w-full text-small font-semibold uppercase leading-tight whitespace-normal break-words text-white drop-shadow-sm",
              titleClassName,
            )}
          >
            {title}
          </div>
        </div>
      ) : isOnboardingVariant ? (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-20 max-h-16 overflow-hidden border-t border-white/10 bg-slate-900/90 px-3 py-2 backdrop-blur-[2px] transition-[max-height] duration-300 ease-out",
            shouldExpandFooter && "group-hover:max-h-full",
          )}
        >
          <div
            className={cn(
              "line-clamp-2 text-small font-semibold uppercase leading-tight whitespace-normal break-words text-white group-hover:line-clamp-none",
              titleClassName,
            )}
          >
            {title}
          </div>
          {subtitle ? (
            <div
              className={cn(
                "line-clamp-1 text-micro leading-tight whitespace-normal break-words text-white/70 group-hover:line-clamp-none",
                subtitleClassName,
              )}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
      ) : (
        <div
          className={cn(
            "absolute bottom-3 left-3 right-3 max-h-16 overflow-hidden transition-[max-height] duration-300 ease-out",
            shouldExpandFooter && "group-hover:max-h-full",
          )}
        >
          <div
            className={cn(
              "line-clamp-2 text-small font-semibold uppercase leading-tight whitespace-normal break-words text-white group-hover:line-clamp-none",
              titleClassName,
            )}
          >
            {title}
          </div>
          {subtitle ? (
            <div
              className={cn(
                "line-clamp-1 text-micro leading-tight whitespace-normal break-words text-white/70 group-hover:line-clamp-none",
                subtitleClassName,
              )}
            >
              {subtitle}
            </div>
          ) : null}
        </div>
      )}
      {selected ? (
        <div
          className={cn(
            "absolute top-3 right-3 rounded-full bg-emerald-500 text-[10px] font-semibold uppercase text-white pointer-events-none",
            isOnboardingVariant ? "z-10 px-2.5 py-1 tracking-[0.12em] shadow-sm" : "px-2 py-0.5 tracking-wide shadow",
          )}
        >
          Selecionado
        </div>
      ) : null}
      {locked ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-950/62 text-white backdrop-blur-[1px] pointer-events-none">
          <span className="rounded-full border border-white/25 bg-black/25 p-2">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-[0.2em]">{lockedLabel}</span>
        </div>
      ) : null}
    </button>
  )
}

const NetflixCardSkeleton = ({ aspect = "wide", className, stretch }: NetflixCardSkeletonProps) => {
  const sizeClass =
    stretch
      ? aspect === "poster"
        ? "w-full aspect-[2/3]"
        : "w-full aspect-[16/9]"
      : aspect === "poster"
        ? "w-[180px] sm:w-[200px] aspect-[2/3]"
        : "w-[220px] sm:w-[240px] aspect-[16/9]"
  return (
    <div
      className={cn(
        "relative min-w-0 overflow-hidden rounded-2xl border border-white/30 shadow-sm",
        "bg-[linear-gradient(135deg,rgba(15,23,42,0.18),rgba(15,23,42,0.32))] animate-pulse",
        stretch ? "" : "flex-none",
        sizeClass,
        className,
      )}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-slate-900/10 to-transparent" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      </div>
      <div className="absolute bottom-4 left-4 right-12 h-3 rounded-full bg-white/20" />
      <div className="absolute bottom-8 left-4 right-24 h-2 rounded-full bg-white/15" />
    </div>
  )
}

const MobileSelectionRow = ({
  title,
  subtitle,
  imageUrl,
  selected,
  disabled,
  locked,
  lockedLabel = "Em breve",
  onClick,
}: MobileSelectionRowProps) => {
  const normalizedSubtitle = subtitle?.trim() || null
  const imageInitial = title.trim().charAt(0).toUpperCase()
  const isDisabled = Boolean(disabled || locked)
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      className={cn(
        "group flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-all",
        selected
          ? "border-[color:var(--brand-purple)] bg-[rgba(122,77,255,0.14)] shadow-[0_0_0_1px_rgba(122,77,255,0.3)]"
          : "border-border bg-transparent",
        isDisabled ? "cursor-not-allowed opacity-70" : "hover:border-brand-blue/40",
      )}
    >
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-[color:var(--ds-surface-3)]">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-small font-semibold text-muted">{imageInitial}</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "line-clamp-2 break-words text-body font-semibold uppercase leading-tight",
            selected ? "text-[color:var(--brand-purple)]" : "text-text",
          )}
        >
          {title}
        </div>
        {normalizedSubtitle || locked ? (
          <div className="line-clamp-2 break-words text-small leading-tight text-muted">{locked ? lockedLabel : normalizedSubtitle}</div>
        ) : null}
      </div>
      <span
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors",
          selected
            ? "border-[color:var(--brand-purple)] bg-[color:var(--brand-purple)] text-white"
            : "border-border bg-[color:var(--ds-surface-3)] text-transparent",
        )}
        aria-hidden="true"
      >
        {locked ? <Lock className="h-4 w-4 text-muted" /> : <CheckCircle2 className={cn("h-4 w-4", selected ? "opacity-100" : "opacity-0")} />}
      </span>
    </button>
  )
}

const MobileSelectionRowSkeleton = () => {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-transparent px-3 py-2.5">
      <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
        <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
      </div>
      <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
    </div>
  )
}

type CareerResponse = {
  careers: Array<{
    id: string
    name: string
    slug: string
    image_url?: string | null
    imageUrl?: string | null
    is_blocked?: boolean
  }>
  question_quota?: QuestionsQuotaResponse | null
}

type CareerOption = {
  id: string
  name: string
  imageUrl?: string | null
  isBlocked: boolean
}

type ContestResponseItem = {
  id: string
  name?: string
  nome?: string
  title?: string
  career_id?: string | null
  is_ai_generated?: boolean
  status?: string | null
  status_label?: string | null
  image_url?: string | null
  imageUrl?: string | null
}

type ContestListResponse = {
  data?: ContestResponseItem[]
  contests?: ContestResponseItem[]
  pagination?: {
    total?: number
  }
}

type QuestionsListResponse = {
  pagination?: {
    total?: number
  }
  question_quota?: QuestionsQuotaResponse | null
}

type QuestionsQuotaResponse = {
  scope?: "MONTHLY" | "TRIAL"
  limit_type?: string
  limitType?: string
  limit?: number
  used?: number
  remaining?: number
  additional_remaining?: number
  remaining_total?: number
}

type ContestOption = {
  id: string
  name: string
  imageUrl?: string | null
}

type SubjectOption = {
  id: string
  name: string
}

type SubjectsResponse = {
  subjects?: Array<{ id: string; career_id: string | null; name: string; slug: string }>
  data?: Array<{ id: string; career_id?: string | null; name: string; slug?: string }>
  question_quota?: QuestionsQuotaResponse | null
}

type Step = 1 | 2 | 3 | 4
type SearchMode = "career" | "contest"
type ContestLifecycleStatus = "planned" | "open" | "closed"

type QuestionsLimitType = "QUESTIONS_MONTHLY" | "QUESTIONS_TRIAL_TOTAL"

const QUESTION_PLAN_LIMIT_TYPES = new Set<QuestionsLimitType>([
  "QUESTIONS_MONTHLY",
  "QUESTIONS_TRIAL_TOTAL",
])

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const resolveQuestionsLimitType = (value: unknown): QuestionsLimitType | null => {
  if (value === "QUESTIONS_MONTHLY" || value === "QUESTIONS_TRIAL_TOTAL") {
    return value
  }
  return null
}

const resolveLimitType = (details: unknown): QuestionsLimitType | null => {
  if (!isRecord(details)) return null
  return resolveQuestionsLimitType(details.limit_type ?? details.limitType)
}

const isQuestionPlanLimitReached = (error: unknown): error is ApiError => {
  if (!(error instanceof ApiError)) return false
  if (error.code !== "PLAN_LIMIT_REACHED") return false
  const limitType = resolveLimitType(error.details)
  return Boolean(limitType && QUESTION_PLAN_LIMIT_TYPES.has(limitType))
}

const toNullableString = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim()
  return normalized.length ? normalized : null
}

const toNullableNonNegativeInt = (value: unknown): number | null => {
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(numeric)) return null
  const normalized = Math.floor(numeric)
  return normalized >= 0 ? normalized : null
}

const unwrapQuestionDetailPayload = (value: unknown): Record<string, unknown> | null => {
  if (!isRecord(value)) return null

  if (isRecord(value.question)) return value.question
  if (isRecord(value.item)) return value.item

  if ("data" in value) {
    const data = value.data
    if (isRecord(data)) return data
    if (Array.isArray(data)) {
      const firstRecord = data.find((entry) => isRecord(entry))
      return firstRecord ?? null
    }
  }

  return value
}

const normalizeFavoriteQuestionDetail = (
  payload: unknown,
  fallback: FavoriteQuestionItem,
): FavoriteQuestionDetail | null => {
  const record = unwrapQuestionDetailPayload(payload)
  if (!record) return null

  const id = toNullableString(record.id) ?? fallback.id
  if (!id) return null

  const optionsSource = Array.isArray(record.options) ? record.options : []
  const options = optionsSource
    .map((entry, index): FavoriteQuestionDetailOption | null => {
      if (!isRecord(entry)) return null
      const idValue = toNullableString(entry.id) ?? `${id}-option-${index + 1}`
      const labelValue = toNullableString(entry.label) ?? String.fromCharCode(65 + index)
      return {
        id: idValue,
        label: labelValue.toUpperCase(),
        text: toNullableString(entry.text),
        image_url: toNullableString(entry.image_url),
      }
    })
    .filter((entry): entry is FavoriteQuestionDetailOption => Boolean(entry))

  const contest = isRecord(record.contest) ? record.contest : null
  const subject = isRecord(record.subject) ? record.subject : null
  const examBoard = isRecord(record.exam_board) ? record.exam_board : null

  return {
    id,
    text: toNullableString(record.text) ?? fallback.text,
    image_url: toNullableString(record.image_url),
    type: toNullableString(record.type),
    difficulty: toNullableString(record.difficulty),
    answer_format: toNullableString(record.answer_format),
    sequence_length: toNullableNonNegativeInt(record.sequence_length),
    contest_title: toNullableString(contest?.title) ?? fallback.contest_title,
    subject_name: toNullableString(subject?.name) ?? fallback.subject_name,
    exam_board_name: toNullableString(examBoard?.name),
    options,
  }
}

const resolveDifficultyLabel = (value: string | null | undefined): string | null => {
  const normalized = (value ?? "").trim().toLowerCase()
  if (!normalized) return null
  if (normalized === "easy" || normalized === "facil") return "Fácil"
  if (normalized === "medium" || normalized === "medio") return "Médio"
  if (normalized === "hard" || normalized === "dificil") return "Difícil"
  return value?.trim() ?? null
}

const resolveQuestionTypeLabel = (value: string | null | undefined): string | null => {
  const normalized = (value ?? "").trim().toUpperCase()
  if (!normalized) return null
  if (normalized === "MCQ" || normalized === "SINGLE_CHOICE") return "Multipla escolha"
  if (normalized === "TF" || normalized === "TRUE_FALSE_ITEMS" || normalized === "TRUE_FALSE") return "V ou F"
  return value?.trim() ?? null
}

const normalizeFavoriteQuestionsList = (payload: FavoriteQuestionsListResponse): FavoriteQuestionItem[] => {
  const list = Array.isArray(payload.data) ? payload.data : []
  return list
    .map((item): FavoriteQuestionItem | null => {
      const resolvedId =
        typeof item.id === "string" && item.id.trim()
          ? item.id
          : typeof item.question_id === "string" && item.question_id.trim()
            ? item.question_id
            : null

      if (!resolvedId) return null

      return {
        id: resolvedId,
        question_number: null as number | null,
        text: buildQuestionPreview(typeof item.text === "string" ? item.text : ""),
        contest_id: item.contest?.id ?? null,
        contest_title: item.contest?.title ?? item.contest_title ?? null,
        subject_name: item.subject?.name ?? item.subject_name ?? null,
        saved_at:
          typeof item.favorited_at === "string"
            ? item.favorited_at
            : typeof item.queued_at === "string"
              ? item.queued_at
              : new Date().toISOString(),
      }
    })
    .filter((item): item is FavoriteQuestionItem => item !== null)
}

const resolveInitialStep = (): Step => 1
const resolveSearchModeFromQuery = (value: string | null): SearchMode =>
  value === "contest" ? "contest" : "career"
const normalizeContestLifecycleStatus = (value: unknown): ContestLifecycleStatus | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase()
  if (normalized === "planned" || normalized === "open" || normalized === "closed") {
    return normalized
  }
  return null
}
const isClosedContestForQuestionsMode = (contest: ContestResponseItem): boolean => {
  const status = normalizeContestLifecycleStatus(contest.status)
  if (status) return status === "closed"

  if (typeof contest.status_label === "string") {
    const normalizedLabel = contest.status_label.trim().toLowerCase()
    if (
      normalizedLabel.includes("abert") ||
      normalizedLabel.includes("previst") ||
      normalizedLabel.includes("open") ||
      normalizedLabel.includes("planned")
    ) {
      return false
    }
    if (normalizedLabel.includes("encerrad") || normalizedLabel.includes("closed")) {
      return true
    }
  }

  return true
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

export default function QuestoesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedSearchMode = resolveSearchModeFromQuery(searchParams.get("searchMode"))
  const requestedEntryMode = searchParams.get("mode") === "simulado"
    ? "simulado"
    : searchParams.get("mode") === "questoes"
      ? "questoes"
      : null
  const autoModeHandledRef = useRef(false)
  const [entryMode, setEntryMode] = useState<"select" | "questoes" | "simulado">("select")
  const [searchMode, setSearchMode] = useState<SearchMode>(requestedSearchMode)
  const [filters, setFilters] = useState<FiltersValue>(defaultFilters)
  const filtersRef = useRef<FiltersValue>(filters)
  const [currentStep, setCurrentStep] = useState<Step>(() => resolveInitialStep())
  const [hasVisitedStep4, setHasVisitedStep4] = useState(false)
  const [isStepVisible, setIsStepVisible] = useState(true)
  const stepTransitionRef = useRef<number | null>(null)
  const entryModeCarouselRef = useRef<HTMLDivElement | null>(null)
  const [entryModeCarouselIndex, setEntryModeCarouselIndex] = useState(0)

  const handleFiltersChange = (next: FiltersValue) => {
    setFilters(next)
  }

  const [questionCountValue, setQuestionCountValue] = useState(String(DEFAULT_QUESTION_COUNT))
  const [durationMinValue, setDurationMinValue] = useState(String(DEFAULT_DURATION_MIN))
  const [careerSearch, setCareerSearch] = useState("")
  const [contestSearch, setContestSearch] = useState("")
  const [subjectSearch, setSubjectSearch] = useState("")
  const debouncedCareerSearch = useDebouncedValue(careerSearch)
  const debouncedContestSearch = useDebouncedValue(contestSearch)
  const debouncedSubjectSearch = useDebouncedValue(subjectSearch)

  const [careers, setCareers] = useState<CareerOption[]>([])
  const [careersLoading, setCareersLoading] = useState(true)
  const [careersError, setCareersError] = useState<string | null>(null)

  const [contests, setContests] = useState<ContestOption[]>([])
  const [contestsLoading, setContestsLoading] = useState(false)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [contestsTotal, setContestsTotal] = useState<number | null>(null)

  const [subjects, setSubjects] = useState<SubjectOption[]>([])
  const [subjectsLoading, setSubjectsLoading] = useState(false)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [subjectTouched, setSubjectTouched] = useState(false)
  const [contestQuestionTotal, setContestQuestionTotal] = useState<number | null>(null)
  const [contestQuestionTotalLoading, setContestQuestionTotalLoading] = useState(false)
  const [contestQuestionTotalError, setContestQuestionTotalError] = useState<string | null>(null)
  const [simulationQuestionTotal, setSimulationQuestionTotal] = useState<number | null>(null)
  const [simulationQuestionTotalLoading, setSimulationQuestionTotalLoading] = useState(false)
  const [simulationQuestionTotalError, setSimulationQuestionTotalError] = useState<string | null>(null)
  const [isQuestionsAccessBlocked, setIsQuestionsAccessBlocked] = useState(false)
  const [isQuotaLimitModalOpen, setIsQuotaLimitModalOpen] = useState(false)
  const [quotaLimitModalContext, setQuotaLimitModalContext] = useState<"entry" | "session_success" | "session_error">(
    "entry",
  )
  const [quotaLimitModalSummary, setQuotaLimitModalSummary] = useState<SessionFinishResponse["summary"] | null>(null)
  const [quotaLimitModalError, setQuotaLimitModalError] = useState<string | null>(null)

  const [session, setSession] = useState<SessionInfo | null>(null)
  const [sessionQuotaRemainingBudget, setSessionQuotaRemainingBudget] = useState<number | null>(null)
  const [position, setPosition] = useState<number | null>(null)
  const [question, setQuestion] = useState<QuestionPayload | null>(null)
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState<SessionAnswerResponse["attempt"] | null>(null)
  const [questionQueue, setQuestionQueue] = useState<SessionBufferedItem[]>([])
  const [isPreloadedSession, setIsPreloadedSession] = useState(false)
  const [pendingAnswerSyncCount, setPendingAnswerSyncCount] = useState(0)
  const [pendingAnswerSyncError, setPendingAnswerSyncError] = useState<string | null>(null)
  const [answerRetryCount, setAnswerRetryCount] = useState(0)
  const [isQuestionNoteDialogOpen, setIsQuestionNoteDialogOpen] = useState(false)
  const [questionNoteError, setQuestionNoteError] = useState<string | null>(null)
  const [isCreatingQuestionNote, setIsCreatingQuestionNote] = useState(false)
  const [favoriteQuestions, setFavoriteQuestions] = useState<Record<string, FavoriteQuestionItem>>({})
  const [favoriteQuestionsFeed, setFavoriteQuestionsFeed] = useState<FavoriteQuestionItem[]>([])
  const [isFavoriteQuestionsFeedLoading, setIsFavoriteQuestionsFeedLoading] = useState(false)
  const [favoriteQuestionsFeedError, setFavoriteQuestionsFeedError] = useState<string | null>(null)
  const [favoriteQuestionsSearch, setFavoriteQuestionsSearch] = useState("")
  const [favoriteQuestionsPage, setFavoriteQuestionsPage] = useState(1)
  const [favoriteQuestionsTotalCount, setFavoriteQuestionsTotalCount] = useState(0)
  const [favoriteQuestionsTotalPages, setFavoriteQuestionsTotalPages] = useState(1)
  const [isFavoriteQuestionsSectionCollapsed, setIsFavoriteQuestionsSectionCollapsed] = useState(true)
  const [openingFavoriteQuestionId, setOpeningFavoriteQuestionId] = useState<string | null>(null)
  const [favoriteQuestionDetailTarget, setFavoriteQuestionDetailTarget] = useState<FavoriteQuestionItem | null>(null)
  const [favoriteQuestionDetail, setFavoriteQuestionDetail] = useState<FavoriteQuestionDetail | null>(null)
  const [favoriteQuestionDetailError, setFavoriteQuestionDetailError] = useState<string | null>(null)
  const [isFavoriteQuestionDetailLoading, setIsFavoriteQuestionDetailLoading] = useState(false)
  const favoriteQuestionsFeedLoadedRef = useRef(false)
  const favoriteQuestionsFeedInFlightRef = useRef(false)
  const favoriteQuestionsFeedLastQueryRef = useRef<string>("")
  const favoriteQuestionsFeedLastRequestKeyRef = useRef<string>("")
  const favoriteQuestionDetailRequestIdRef = useRef(0)
  const [isBugPopoverOpen, setIsBugPopoverOpen] = useState(false)
  const [bugReportStep, setBugReportStep] = useState<1 | 2>(1)
  const [selectedBugCategoryId, setSelectedBugCategoryId] = useState<QuestionBugCategoryId>(
    QUESTION_BUG_CATEGORIES[0]?.id ?? "other",
  )
  const [bugDescription, setBugDescription] = useState("")
  const [bugReportError, setBugReportError] = useState<string | null>(null)
  const [isSubmittingBugReport, setIsSubmittingBugReport] = useState(false)
  const [bugPopoverPlacement, setBugPopoverPlacement] = useState<"top" | "bottom">("bottom")
  const [bugPopoverMaxHeight, setBugPopoverMaxHeight] = useState(420)
  const notesApiColorSupportRef = useRef<boolean | null>(null)
  const bugPopoverRef = useRef<HTMLDivElement | null>(null)
  const bugPopoverContextRef = useRef<{ questionId: string | null; sessionId: string | null }>({
    questionId: null,
    sessionId: null,
  })
  const resetBugPopoverFlow = useCallback(() => {
    setBugReportStep(1)
    setBugDescription("")
    setBugReportError(null)
  }, [])

  const updateBugPopoverLayout = useCallback(() => {
    const container = bugPopoverRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const topSafe = 16
    const bottomSafe = session ? 116 : 20
    const spaceAbove = rect.top - topSafe
    const spaceBelow = viewportHeight - rect.bottom - bottomSafe
    const shouldOpenTop = spaceBelow < 320 && spaceAbove > spaceBelow
    const availableSpace = Math.max(220, Math.floor((shouldOpenTop ? spaceAbove : spaceBelow) - 12))

    setBugPopoverPlacement(shouldOpenTop ? "top" : "bottom")
    setBugPopoverMaxHeight(availableSpace)
  }, [session])

  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCount, setWrongCount] = useState(0)
  const [answeredCount, setAnsweredCount] = useState(0)

  const [isBusy, setIsBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [errorKind, setErrorKind] = useState<UiErrorKind | null>(null)
  const [errorMeta, setErrorMeta] = useState<{ available?: number; requested?: number } | null>(null)
  const [lastSummary, setLastSummary] = useState<string | null>(null)

  const [leaveHref, setLeaveHref] = useState<string | null>(null)
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false)
  const [leaveModalContext, setLeaveModalContext] = useState<LeaveModalContext>("sessao_ativa")
  const [isAnswerSoundEnabled, setIsAnswerSoundEnabledState] = useState(true)

  const [isFinishModalOpen, setIsFinishModalOpen] = useState(false)
  const [finishModalSummary, setFinishModalSummary] = useState<SessionFinishResponse["summary"] | null>(null)
  const [isFinalizingView, setIsFinalizingView] = useState(false)
  const [finalizeStatus, setFinalizeStatus] = useState<"idle" | "loading" | "success" | "error">("idle")
  const [finalizeSummary, setFinalizeSummary] = useState<SessionFinishResponse["summary"] | null>(null)
  const [finalizeError, setFinalizeError] = useState<string | null>(null)
  const [finalizedContestContext, setFinalizedContestContext] = useState<{ contestId: string | null; contestName: string | null }>({
    contestId: null,
    contestName: null,
  })

  const [timeoutInfo, setTimeoutInfo] = useState<{ total: number; answered: number; unanswered: number } | null>(null)
  const [isTimeoutModalOpen, setIsTimeoutModalOpen] = useState(false)
  const [timeoutStatus, setTimeoutStatus] = useState<"idle" | "loading" | "success" | "error">("idle")
  const [timeoutSummary, setTimeoutSummary] = useState<SessionFinishResponse["summary"] | null>(null)
  const [timeoutError, setTimeoutError] = useState<string | null>(null)
  const debouncedFavoriteQuestionsSearch = useDebouncedValue(favoriteQuestionsSearch, 350)

  const [isStartLoaderOpen, setIsStartLoaderOpen] = useState(false)
  const [startLoaderProgress, setStartLoaderProgress] = useState(0)

  const [isStopLoaderOpen, setIsStopLoaderOpen] = useState(false)
  const [stopLoaderStatus, setStopLoaderStatus] = useState<"loading" | "success" | "error">("loading")
  const [stopLoaderProgress, setStopLoaderProgress] = useState(0)
  const [stopLoaderSession, setStopLoaderSession] = useState<SessionStopResponse["session"] | null>(null)
  const [stopLoaderError, setStopLoaderError] = useState<string | null>(null)
  const stopNavigateTimeoutRef = useRef<number | null>(null)
  const startLoaderTimeoutRef = useRef<number | null>(null)
  const timeoutInFlightRef = useRef(false)
  const timeoutHandledRef = useRef(false)
  const isSimulationMode = entryMode === "simulado"
  const backendAiGeneratedFilter = useMemo<"true" | "false" | null>(() => {
    if (!SPLIT_QUESTION_BANKS) return null
    if (entryMode === "simulado") return "true"
    if (entryMode === "questoes") return "false"
    if (requestedEntryMode === "simulado") return "true"
    if (requestedEntryMode === "questoes") return "false"
    return null
  }, [entryMode, requestedEntryMode])
  const isDirectContestMode = searchMode === "contest"
  const contestStep = (isDirectContestMode ? 1 : 2) as Step
  const subjectStep = (isDirectContestMode ? 2 : 3) as Step
  const sessionStep = (isDirectContestMode ? (isSimulationMode ? 3 : 2) : 4) as Step
  const totalSteps = isDirectContestMode ? (isSimulationMode ? 3 : 2) : isSimulationMode ? 4 : 3

  const configuredQuestionCount = useMemo(() => {
    const parsed = Number(questionCountValue)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }, [questionCountValue])

  const configuredDurationMin = useMemo(() => {
    const parsed = Number(durationMinValue)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }, [durationMinValue])

  const simulationQuestionCountMax = useMemo(() => {
    if (!isSimulationMode) return QUESTION_COUNT_MAX
    if (simulationQuestionTotal === null) return QUESTION_COUNT_MAX
    return Math.max(0, Math.min(QUESTION_COUNT_MAX, Math.floor(simulationQuestionTotal)))
  }, [isSimulationMode, simulationQuestionTotal])

  const simulationQuestionCountLowerBound = useMemo(() => {
    if (!isSimulationMode) return QUESTION_COUNT_MIN
    if (simulationQuestionCountMax <= 0) return 0
    return Math.min(QUESTION_COUNT_MIN, simulationQuestionCountMax)
  }, [isSimulationMode, simulationQuestionCountMax])

  const effectiveQuestionCount = isSimulationMode
    ? Math.max(0, Math.min(configuredQuestionCount, simulationQuestionTotal ?? 0))
    : contestQuestionTotal ?? 0

  const canStartSession =
    effectiveQuestionCount > 0 &&
    configuredDurationMin > 0 &&
    (isSimulationMode ? !simulationQuestionTotalLoading : !contestQuestionTotalLoading)
  const selectedCareerId = filters.careerId !== "all" ? filters.careerId : null
  const selectedContestId = filters.contestId !== "all" ? filters.contestId : null
  const selectedSubjectId = filters.subjectId !== "all" ? filters.subjectId : null

  const handleToggleAnswerSound = useCallback(() => {
    const next = !isAnswerSoundEnabled
    setIsAnswerSoundEnabledState(next)
    setAnswerFeedbackSoundEnabled(next)
  }, [isAnswerSoundEnabled])

  useEffect(() => {
    setSearchMode((current) => (current === requestedSearchMode ? current : requestedSearchMode))
  }, [requestedSearchMode])

  useEffect(() => {
    const syncPreference = () => {
      setIsAnswerSoundEnabledState(getAnswerFeedbackSoundEnabled())
    }

    syncPreference()

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key !== ANSWER_FEEDBACK_SOUND_STORAGE_KEY) return
      syncPreference()
    }

    window.addEventListener("storage", handleStorage)
    return () => {
      window.removeEventListener("storage", handleStorage)
    }
  }, [])

  useEffect(() => {
    if (!isSimulationMode) return
    if (simulationQuestionTotalLoading) return

    const fallbackValue =
      simulationQuestionCountMax > 0 ? Math.min(DEFAULT_QUESTION_COUNT, simulationQuestionCountMax) : 0

    setQuestionCountValue((currentValue) => {
      const parsed = Number(currentValue)
      if (!Number.isFinite(parsed) || parsed <= 0) return String(fallbackValue)
      const clamped = Math.max(simulationQuestionCountLowerBound, Math.min(simulationQuestionCountMax, parsed))
      return String(clamped)
    })
  }, [
    isSimulationMode,
    simulationQuestionCountLowerBound,
    simulationQuestionCountMax,
    simulationQuestionTotalLoading,
  ])

  const openEntryQuotaLimitModal = () => {
    setIsQuestionsAccessBlocked(true)
    setQuotaLimitModalContext("entry")
    setQuotaLimitModalSummary(null)
    setQuotaLimitModalError(null)
    setIsQuotaLimitModalOpen(true)
  }

  const loadFavoriteQuestionsFeed = useCallback(
    async (force = false) => {
      const normalizedSearch = debouncedFavoriteQuestionsSearch.trim()
      const isNewSearch = favoriteQuestionsFeedLastQueryRef.current !== normalizedSearch
      if (isNewSearch && favoriteQuestionsPage !== 1) {
        setFavoriteQuestionsPage(1)
        return
      }

      const normalizedPage = Math.max(1, isNewSearch ? 1 : favoriteQuestionsPage)
      const requestKey = `${normalizedSearch}::${normalizedPage}`
      if (favoriteQuestionsFeedInFlightRef.current) return
      const hasAttemptedCurrentQuery = favoriteQuestionsFeedLastRequestKeyRef.current === requestKey
      if (!force && hasAttemptedCurrentQuery) return

      favoriteQuestionsFeedLastRequestKeyRef.current = requestKey
      favoriteQuestionsFeedInFlightRef.current = true
      setIsFavoriteQuestionsFeedLoading(true)
      setFavoriteQuestionsFeedError(null)
      try {
        const params = new URLSearchParams()
        params.set("page", String(normalizedPage))
        params.set("page_size", String(FAVORITE_QUESTIONS_PAGE_SIZE))
        if (normalizedSearch) {
          params.set("q", normalizedSearch)
          params.set("search", normalizedSearch)
        }

        const response = await apiFetch<FavoriteQuestionsListResponse>(`/questions/favorites?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        })
        const normalizedList = normalizeFavoriteQuestionsList(response)
        const totalFromBackend = Number(response.pagination?.total)
        const totalPagesFromBackend = Number(response.pagination?.total_pages)
        const pageFromBackend = Number(response.pagination?.page)

        const resolvedTotal =
          Number.isFinite(totalFromBackend) && totalFromBackend >= 0
            ? Math.floor(totalFromBackend)
            : normalizedList.length
        const resolvedTotalPages =
          Number.isFinite(totalPagesFromBackend) && totalPagesFromBackend > 0
            ? Math.floor(totalPagesFromBackend)
            : Math.max(1, Math.ceil(resolvedTotal / FAVORITE_QUESTIONS_PAGE_SIZE))
        const resolvedPage =
          Number.isFinite(pageFromBackend) && pageFromBackend > 0 ? Math.floor(pageFromBackend) : normalizedPage
        const clampedPage = Math.min(Math.max(1, resolvedPage), resolvedTotalPages)

        setFavoriteQuestionsFeed(normalizedList)
        setFavoriteQuestionsTotalCount(resolvedTotal)
        setFavoriteQuestionsTotalPages(resolvedTotalPages)
        setFavoriteQuestionsPage((current) => (current === clampedPage ? current : clampedPage))
        favoriteQuestionsFeedLoadedRef.current = true
        favoriteQuestionsFeedLastQueryRef.current = normalizedSearch
        favoriteQuestionsFeedLastRequestKeyRef.current = `${normalizedSearch}::${clampedPage}`
      } catch (error) {
        setFavoriteQuestionsFeedError(error instanceof Error ? error.message : "Falha ao carregar favoritas.")
        if (!favoriteQuestionsFeedLoadedRef.current) {
          setFavoriteQuestionsFeed([])
          setFavoriteQuestionsTotalCount(0)
          setFavoriteQuestionsTotalPages(1)
        }
      } finally {
        favoriteQuestionsFeedInFlightRef.current = false
        setIsFavoriteQuestionsFeedLoading(false)
      }
    },
    [debouncedFavoriteQuestionsSearch, favoriteQuestionsPage],
  )

  useEffect(() => {
    if (entryMode !== "select") return
    if (isFavoriteQuestionsSectionCollapsed) return
    if (isFavoriteQuestionsFeedLoading) return
    void loadFavoriteQuestionsFeed(false)
  }, [entryMode, isFavoriteQuestionsSectionCollapsed, isFavoriteQuestionsFeedLoading, loadFavoriteQuestionsFeed])

  useEffect(() => {
    if (!question?.id || !question.is_favorite) return
    setFavoriteQuestions((current) => {
      if (current[question.id]) return current
      const fallbackContestTitle =
        question.contest?.title ??
        (selectedContestId ? contests.find((contest) => contest.id === selectedContestId)?.name ?? null : null)
      return {
        [question.id]: {
          id: question.id,
          question_number: position ?? null,
          text: buildQuestionPreview(question.text ?? ""),
          contest_id: question.contest?.id ?? selectedContestId ?? null,
          contest_title: fallbackContestTitle,
          subject_name: question.subject?.name ?? null,
          saved_at: new Date().toISOString(),
        },
        ...current,
      }
    })
    setFavoriteQuestionsFeed((current) => {
      if (current.some((item) => item.id === question.id)) return current
      const fallbackContestTitle =
        question.contest?.title ??
        (selectedContestId ? contests.find((contest) => contest.id === selectedContestId)?.name ?? null : null)
      return [
        {
          id: question.id,
          question_number: position ?? null,
          text: buildQuestionPreview(question.text ?? ""),
          contest_id: question.contest?.id ?? selectedContestId ?? null,
          contest_title: fallbackContestTitle,
          subject_name: question.subject?.name ?? null,
          saved_at: new Date().toISOString(),
        },
        ...current,
      ]
    })
  }, [
    contests,
    position,
    question?.contest?.id,
    question?.contest?.title,
    question?.id,
    question?.is_favorite,
    question?.subject?.name,
    question?.text,
    selectedContestId,
  ])

  useEffect(() => {
    filtersRef.current = filters
  }, [filters])

  useEffect(() => {
    if (currentStep === sessionStep) setHasVisitedStep4(true)
  }, [currentStep, sessionStep])

  useEffect(() => {
    if (!isBugPopoverOpen) return

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (bugPopoverRef.current?.contains(target)) return
      if (isSubmittingBugReport) return
      setIsBugPopoverOpen(false)
      resetBugPopoverFlow()
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (isSubmittingBugReport) return
      setIsBugPopoverOpen(false)
      resetBugPopoverFlow()
    }

    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("touchstart", handlePointerDown)
    window.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("touchstart", handlePointerDown)
      window.removeEventListener("keydown", handleEscape)
    }
  }, [isBugPopoverOpen, isSubmittingBugReport, resetBugPopoverFlow])

  useEffect(() => {
    if (!isBugPopoverOpen) return

    const rafId = window.requestAnimationFrame(() => {
      updateBugPopoverLayout()
    })

    const handleReposition = () => {
      updateBugPopoverLayout()
    }

    window.addEventListener("resize", handleReposition)
    window.addEventListener("scroll", handleReposition, true)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener("resize", handleReposition)
      window.removeEventListener("scroll", handleReposition, true)
    }
  }, [isBugPopoverOpen, bugReportStep, updateBugPopoverLayout])

  useEffect(() => {
    const nextQuestionId = question?.id ?? null
    const nextSessionId = session?.id ?? null
    const previous = bugPopoverContextRef.current
    const hasContextChanged = previous.questionId !== nextQuestionId || previous.sessionId !== nextSessionId

    bugPopoverContextRef.current = {
      questionId: nextQuestionId,
      sessionId: nextSessionId,
    }

    if (!hasContextChanged || !isBugPopoverOpen) return
    setIsBugPopoverOpen(false)
    resetBugPopoverFlow()
  }, [question?.id, session?.id, isBugPopoverOpen, resetBugPopoverFlow])

  const selectedCareerName = useMemo(() => {
    if (!selectedCareerId) return null
    return careers.find((career) => career.id === selectedCareerId)?.name ?? null
  }, [careers, selectedCareerId])

  const selectedCareerImage = useMemo(() => {
    if (!selectedCareerId) return null
    return careers.find((career) => career.id === selectedCareerId)?.imageUrl ?? null
  }, [careers, selectedCareerId])

  const selectedContestName = useMemo(() => {
    if (!selectedContestId) return null
    return contests.find((contest) => contest.id === selectedContestId)?.name ?? null
  }, [contests, selectedContestId])

  const selectedContestImage = useMemo(() => {
    if (!selectedContestId) return null
    return contests.find((contest) => contest.id === selectedContestId)?.imageUrl ?? null
  }, [contests, selectedContestId])
  const activeContestImage = useMemo(() => {
    const questionContestId = question?.contest?.id
    const contestImageFromQuestion = questionContestId
      ? contests.find((contest) => contest.id === questionContestId)?.imageUrl ?? null
      : null
    const sourceImage = contestImageFromQuestion ?? selectedContestImage
    if (!sourceImage) return null
    return resolveImageThumbUrl(sourceImage) || sourceImage
  }, [contests, question?.contest?.id, selectedContestImage])

  const subjectOptions = useMemo<SubjectOption[]>(() => {
    return subjects
  }, [subjects])

  const careerSearchQuery = debouncedCareerSearch.trim()
  const hasCareerSearch = careerSearchQuery.length > 0
  const filteredCareers = useMemo(() => {
    if (!hasCareerSearch) return careers
    const normalizedQuery = careerSearchQuery.toLowerCase()
    return careers.filter((career) => career.name.toLowerCase().includes(normalizedQuery))
  }, [careers, careerSearchQuery, hasCareerSearch])
  const visibleCareers = useMemo(
    () => (hasCareerSearch ? filteredCareers.slice(0, 60) : filteredCareers),
    [filteredCareers, hasCareerSearch],
  )

  const contestSearchQuery = debouncedContestSearch.trim()
  const hasContestSearch = contestSearchQuery.length > 0

  const filteredSubjects = useMemo(() => {
    const query = debouncedSubjectSearch.trim().toLowerCase()
    if (!query) return subjectOptions
    return subjectOptions.filter((subject) => subject.name.toLowerCase().includes(query))
  }, [debouncedSubjectSearch, subjectOptions])

  const selectedSubjectName = useMemo(() => {
    if (!selectedSubjectId) return null
    return subjectOptions.find((subject) => subject.id === selectedSubjectId)?.name ?? null
  }, [selectedSubjectId, subjectOptions])
  const isSessionWorkspaceMode = Boolean(session) && !isFinalizingView
  const isLastQuestionLocally = Boolean(
    session &&
      (answeredCount >= session.question_count ||
        (typeof position === "number" && position >= session.question_count)),
  )
  const shouldAdvanceToNextQuestion = Boolean(
    session && attempt && session.status === "active" && !isLastQuestionLocally,
  )

  const resolveStepForMode = (mode: "questoes" | "simulado", hasCareer: boolean, hasContest: boolean): Step => {
    if (searchMode === "career") {
      if (!hasCareer) return 1
      if (!hasContest) return contestStep
      return mode === "simulado" ? subjectStep : sessionStep
    }

    if (!hasContest) return contestStep
    return mode === "simulado" ? subjectStep : sessionStep
  }

  const handleEnterQuestoesMode = () => {
    const current = filtersRef.current
    const nextFilters: FiltersValue = {
      ...current,
      subjectId: "all",
    }

    if (current.subjectId !== "all") {
      handleFiltersChange(nextFilters)
    }

    setSubjectTouched(false)
    setSubjectSearch("")
    setEntryMode("questoes")
    setCurrentStep(resolveStepForMode("questoes", nextFilters.careerId !== "all", nextFilters.contestId !== "all"))
  }

  const handleEnterSimuladoMode = () => {
    const current = filtersRef.current
    setEntryMode("simulado")
    setCurrentStep(resolveStepForMode("simulado", current.careerId !== "all", current.contestId !== "all"))
  }

  const resetStudyDeskSetup = () => {
    handleFiltersChange(defaultFilters)
    filtersRef.current = defaultFilters
    setQuestionCountValue(String(DEFAULT_QUESTION_COUNT))
    setDurationMinValue(String(DEFAULT_DURATION_MIN))
    setCareerSearch("")
    setContestSearch("")
    setSubjectSearch("")
    setSubjectTouched(false)
    setHasVisitedStep4(false)
  }

  const handleBackToModeSelection = () => {
    resetStudyDeskSetup()
    setEntryMode("select")
    setCurrentStep(1)
    setLastSummary(null)
  }

  const handleSearchModeChange = (nextMode: SearchMode) => {
    if (nextMode === searchMode) return
    setSearchMode(nextMode)
    handleFiltersChange(defaultFilters)
    setCareerSearch("")
    setContestSearch("")
    setSubjectSearch("")
    setSubjectTouched(false)
    setCurrentStep(1)
    setHasVisitedStep4(false)
    setLastSummary(null)
  }

  const showTopBackButton =
    !isFinalizingView &&
    !session &&
    (currentStep === 1 ||
      currentStep === contestStep ||
      (isSimulationMode && currentStep === subjectStep) ||
      currentStep === sessionStep)

  const finalizeAccuracy = useMemo(() => {
    if (!finalizeSummary || finalizeSummary.total_questions <= 0) return null
    return Math.round((finalizeSummary.total_correct / finalizeSummary.total_questions) * 100)
  }, [finalizeSummary])

  const handleTopBackClick = () => {
    if (currentStep === 1) {
      handleBackToModeSelection()
      return
    }

    if (currentStep === contestStep) {
      if (searchMode === "career") {
        goToStep(1)
        return
      }
      handleBackToModeSelection()
      return
    }

    if (isSimulationMode && currentStep === subjectStep) {
      goToStep(contestStep)
      return
    }

    if (currentStep === sessionStep) {
      goToStep(isSimulationMode ? subjectStep : contestStep)
    }
  }

  const resetFinalizingViewState = () => {
    setIsFinalizingView(false)
    setFinalizeStatus("idle")
    setFinalizeSummary(null)
    setFinalizeError(null)
  }

  const handleRetrySessionFromFinalView = () => {
    resetFinalizingViewState()
    setLastSummary(null)
    goToStep(sessionStep)
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  const handleOpenReviewFromFinalView = () => {
    router.push("/revisao")
  }

  const handleGenerateReportFromFinalView = () => {
    const contestId = finalizedContestContext.contestId ?? selectedContestId ?? null
    const contestName = finalizedContestContext.contestName ?? selectedContestName ?? null
    const params = new URLSearchParams()
    params.set("open_generate", "1")
    if (contestId) params.set("contest_id", contestId)
    if (contestName) params.set("contest_name", contestName)
    const query = params.toString()
    window.location.assign(query ? `/progresso?${query}` : "/progresso")
  }

  useEffect(() => {
    if (autoModeHandledRef.current) return
    if (!requestedEntryMode) return
    if (entryMode !== "select") return

    autoModeHandledRef.current = true

    if (requestedEntryMode === "simulado") {
      void handleEnterSimuladoMode()
      return
    }
    void handleEnterQuestoesMode()
  }, [entryMode, requestedEntryMode, handleEnterSimuladoMode, handleEnterQuestoesMode])

  useEffect(() => {
    if (entryMode !== "select") return
    const carousel = entryModeCarouselRef.current
    if (!carousel) return

    const updateActiveSlide = () => {
      const cards = Array.from(carousel.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
      if (!cards.length) {
        setEntryModeCarouselIndex(0)
        return
      }

      const viewportCenter = carousel.scrollLeft + carousel.clientWidth / 2
      let closestIndex = 0
      let closestDistance = Number.POSITIVE_INFINITY

      cards.forEach((card, index) => {
        const cardCenter = card.offsetLeft + card.offsetWidth / 2
        const distance = Math.abs(cardCenter - viewportCenter)
        if (distance < closestDistance) {
          closestDistance = distance
          closestIndex = index
        }
      })

      setEntryModeCarouselIndex(closestIndex)
    }

    updateActiveSlide()
    carousel.addEventListener("scroll", updateActiveSlide, { passive: true })
    window.addEventListener("resize", updateActiveSlide)
    return () => {
      carousel.removeEventListener("scroll", updateActiveSlide)
      window.removeEventListener("resize", updateActiveSlide)
    }
  }, [entryMode])

  const summaryItems = useMemo(() => {
    const items: Array<{ id: string; label: string; title: string; imageUrl?: string | null; step: Step }> = []
    if (searchMode === "career" && selectedCareerName) {
      items.push({
        id: "career",
        label: "Profissão",
        title: selectedCareerName,
        imageUrl: selectedCareerImage ?? null,
        step: 1,
      })
    }
    if (selectedContestName) {
      items.push({
        id: "contest",
        label: "Concurso",
        title: selectedContestName,
        imageUrl: selectedContestImage ?? null,
        step: contestStep,
      })
    }
    if (isSimulationMode && subjectTouched) {
      items.push({
        id: "subject",
        label: "Matéria",
        title: selectedSubjectName ?? "Todas as matérias",
        imageUrl: null,
        step: subjectStep,
      })
    }
    if (hasVisitedStep4 && durationMinValue) {
      items.push({
        id: "time",
        label: "Tempo",
        title: `${durationMinValue} min`,
        imageUrl: null,
        step: sessionStep,
      })
    }
    if (hasVisitedStep4 && effectiveQuestionCount > 0 && durationMinValue) {
      items.push({
        id: "quantity",
        label: "Quantidade",
        title: `${effectiveQuestionCount} Questões`,
        imageUrl: null,
        step: sessionStep,
      })
    }
    return items
  }, [
    contestStep,
    durationMinValue,
    effectiveQuestionCount,
    hasVisitedStep4,
    isSimulationMode,
    searchMode,
    selectedCareerImage,
    selectedCareerName,
    selectedContestImage,
    selectedContestName,
    subjectTouched,
    selectedSubjectName,
    subjectStep,
    sessionStep,
  ])

  const isQuestionsEntryLocked = isQuestionsAccessBlocked
  const canPlay =
    canStartSession && !!selectedContestId && !isBusy && !isQuestionsAccessBlocked
  const hasCareerSelection = Boolean(selectedCareerId)
  const hasContestSelection = Boolean(selectedContestId)
  const activeContestTitle = question?.contest?.title ?? selectedContestName
  const isFavoriteSearchLoading =
    isFavoriteQuestionsFeedLoading && debouncedFavoriteQuestionsSearch.trim() !== favoriteQuestionsFeedLastQueryRef.current
  const totalFavoriteQuestionsPages = useMemo(() => Math.max(1, favoriteQuestionsTotalPages), [favoriteQuestionsTotalPages])
  const visibleFavoriteQuestionsList = useMemo(() => favoriteQuestionsFeed, [favoriteQuestionsFeed])
  const isCurrentQuestionFavorite = question ? Boolean(favoriteQuestions[question.id]) : false
  const noteDescription = question
    ? [question.contest?.title ?? selectedContestName, question.subject?.name ?? selectedSubjectName]
        .filter((value): value is string => Boolean(value))
        .join(" - ")
    : null
  const noteContestTitle = noteDescription ? noteDescription.split(" - ")[0]?.trim() ?? "" : ""
  const noteTitlePrefill = question
    ? noteContestTitle
      ? `${noteContestTitle} - Questão ${position ?? 1}`
      : activeContestTitle
        ? `${activeContestTitle} - Questão ${position ?? 1}`
        : `Questão ${position ?? 1}`
    : ""
  const selectedBugCategory = QUESTION_BUG_CATEGORIES.find((item) => item.id === selectedBugCategoryId) ?? null

  const buildFavoriteQuestionItem = (
    currentQuestion: QuestionPayload,
    currentPosition: number | null,
  ): FavoriteQuestionItem => ({
    id: currentQuestion.id,
    question_number: currentPosition ?? null,
    text: buildQuestionPreview(currentQuestion.text ?? ""),
    contest_id: currentQuestion.contest?.id ?? selectedContestId ?? null,
    contest_title: currentQuestion.contest?.title ?? selectedContestName ?? null,
    subject_name: currentQuestion.subject?.name ?? selectedSubjectName ?? null,
    saved_at: new Date().toISOString(),
  })

  const handleCreateNoteFromQuestion = () => {
    if (!question) return
    setQuestionNoteError(null)
    setIsQuestionNoteDialogOpen(true)
  }

  const handleCloseQuestionNoteDialog = () => {
    if (isCreatingQuestionNote) return
    setIsQuestionNoteDialogOpen(false)
    setQuestionNoteError(null)
  }

  const handleCreateQuestionNote = async (draft: QuestionNoteDraft) => {
    if (isCreatingQuestionNote) return
    if (!question) {
      setQuestionNoteError("Questão indisponível para anotação.")
      return
    }

    const prepared = prepareNotePayload(draft.title, draft.content)
    if (prepared.kind === "empty") {
      setQuestionNoteError("Digite um título ou conteúdo para salvar.")
      return
    }
    if (prepared.kind === "error") {
      setQuestionNoteError(prepared.message)
      return
    }

    setQuestionNoteError(null)
    setIsCreatingQuestionNote(true)
    try {
      const resolvedContestId = question.contest?.id ?? selectedContestId ?? undefined
      const resolvedSubjectId = question.subject?.id ?? selectedSubjectId ?? undefined
      const basePayload = {
        title: prepared.payload.title,
        content: prepared.payload.content,
        is_pinned: false,
        contest_id: resolvedContestId,
        subject_id: resolvedSubjectId,
        question_id: question.id,
      }
      const tryWithColor = notesApiColorSupportRef.current !== false
      if (tryWithColor) {
        try {
          await apiFetch<NoteItem>("/notes", {
            method: "POST",
            body: JSON.stringify({
              ...basePayload,
              color: draft.color,
            }),
          })
          notesApiColorSupportRef.current = true
        } catch (errorWithColor) {
          if (!shouldRetryWithoutColor(errorWithColor)) {
            throw errorWithColor
          }
          notesApiColorSupportRef.current = false
          await apiFetch<NoteItem>("/notes", {
            method: "POST",
            body: JSON.stringify(basePayload),
          })
        }
      } else {
        await apiFetch<NoteItem>("/notes", {
          method: "POST",
          body: JSON.stringify(basePayload),
        })
      }

      setIsQuestionNoteDialogOpen(false)
      toast.success("Anotação criada.")
    } catch (error) {
      setQuestionNoteError(error instanceof Error ? error.message : "Não foi possível criar anotação.")
    } finally {
      setIsCreatingQuestionNote(false)
    }
  }

  const handleToggleFavoriteQuestion = async () => {
    if (!question) return
    const questionId = question.id
    const wasFavorite = Boolean(favoriteQuestions[questionId])
    const favoriteItem = buildFavoriteQuestionItem(question, position)

    setFavoriteQuestions((current) => {
      if (wasFavorite) {
        const { [questionId]: _removed, ...rest } = current
        return rest
      }
      return {
        [questionId]: favoriteItem,
        ...current,
      }
    })
    setFavoriteQuestionsFeed((current) => {
      if (wasFavorite) {
        return current.filter((item) => item.id !== questionId)
      }
      const withoutCurrent = current.filter((item) => item.id !== questionId)
      return [favoriteItem, ...withoutCurrent]
    })

    try {
      await apiFetch(`/questions/${questionId}/favorite`, {
        method: wasFavorite ? "DELETE" : "POST",
      })
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
        return
      }
      toast.error(error instanceof Error ? error.message : "Não foi possível sincronizar favorito.")
    }
  }

  const handleFavoriteQuestionsPageChange = useCallback(
    (nextPage: number) => {
      const normalized = Math.min(Math.max(1, nextPage), totalFavoriteQuestionsPages)
      setFavoriteQuestionsPage(normalized)
    },
    [totalFavoriteQuestionsPages],
  )

  const closeFavoriteQuestionDetailModal = useCallback(() => {
    favoriteQuestionDetailRequestIdRef.current += 1
    setOpeningFavoriteQuestionId(null)
    setFavoriteQuestionDetailTarget(null)
    setFavoriteQuestionDetail(null)
    setFavoriteQuestionDetailError(null)
    setIsFavoriteQuestionDetailLoading(false)
  }, [])

  const openFavoriteQuestionDetail = useCallback(async (item: FavoriteQuestionItem) => {
    const requestId = favoriteQuestionDetailRequestIdRef.current + 1
    favoriteQuestionDetailRequestIdRef.current = requestId

    setOpeningFavoriteQuestionId(item.id)
    setFavoriteQuestionDetailTarget(item)
    setFavoriteQuestionDetail(null)
    setFavoriteQuestionDetailError(null)
    setIsFavoriteQuestionDetailLoading(true)

    try {
      const response = await apiFetch<unknown>(`/questions/${encodeURIComponent(item.id)}`, {
        method: "GET",
        cache: "no-store",
      })
      if (favoriteQuestionDetailRequestIdRef.current !== requestId) return

      const normalized = normalizeFavoriteQuestionDetail(response, item)
      if (!normalized) {
        throw new Error("Não foi possível carregar os detalhes desta questão.")
      }
      setFavoriteQuestionDetail(normalized)
    } catch (error) {
      if (favoriteQuestionDetailRequestIdRef.current !== requestId) return
      setFavoriteQuestionDetailError(
        error instanceof Error ? error.message : "Não foi possível carregar os detalhes desta questão.",
      )
    } finally {
      if (favoriteQuestionDetailRequestIdRef.current !== requestId) return
      setOpeningFavoriteQuestionId(null)
      setIsFavoriteQuestionDetailLoading(false)
    }
  }, [])

  const handleRetryFavoriteQuestionDetail = useCallback(() => {
    if (!favoriteQuestionDetailTarget) return
    void openFavoriteQuestionDetail(favoriteQuestionDetailTarget)
  }, [favoriteQuestionDetailTarget, openFavoriteQuestionDetail])

  useEffect(() => {
    setFavoriteQuestionsPage((current) => Math.min(current, totalFavoriteQuestionsPages))
  }, [totalFavoriteQuestionsPages])

  const closeBugPopover = () => {
    if (isSubmittingBugReport) return
    setIsBugPopoverOpen(false)
    resetBugPopoverFlow()
  }

  const handleToggleBugPopover = () => {
    if (isSubmittingBugReport || !question) return
    if (isBugPopoverOpen) {
      closeBugPopover()
      return
    }
    setBugReportError(null)
    setBugReportStep(1)
    setIsBugPopoverOpen(true)
  }

  const handleSubmitBugReport = async () => {
    if (isSubmittingBugReport) return
    if (!question) {
      setBugReportError("Questão indisponível para relato.")
      return
    }
    if (!selectedBugCategory) {
      setBugReportError("Selecione o tipo de problema.")
      return
    }

    const normalizedDescription = bugDescription.trim()
    if (normalizedDescription.length < 10) {
      setBugReportError("Descreva o problema com pelo menos 10 caracteres.")
      return
    }

    setBugReportError(null)
    setIsSubmittingBugReport(true)
    try {
      await submitQuestionBugReport({
        categoryId: selectedBugCategory.id,
        categoryLabel: selectedBugCategory.label,
        description: normalizedDescription,
        context: {
          questionId: question.id,
          questionNumber: position ?? null,
          totalQuestions: session?.question_count ?? null,
          contestId: question.contest?.id ?? selectedContestId ?? null,
          contestTitle: question.contest?.title ?? selectedContestName ?? null,
          subjectId: question.subject?.id ?? selectedSubjectId ?? null,
          subjectName: question.subject?.name ?? selectedSubjectName ?? null,
          examBoardName: question.exam_board?.name ?? null,
          mode: isSimulationMode ? "simulado" : "questoes",
          pageUrl: typeof window !== "undefined" ? window.location.href : null,
        },
      })
      toast.success("Chamado de bug enviado para análise.")
      setIsBugPopoverOpen(false)
      resetBugPopoverFlow()
      setSelectedBugCategoryId(QUESTION_BUG_CATEGORIES[0]?.id ?? "other")
    } catch (error) {
      setBugReportError(error instanceof Error ? error.message : "Não foi possível enviar o chamado.")
    } finally {
      setIsSubmittingBugReport(false)
    }
  }

  const comboLoading =
    (!!selectedCareerId && careersLoading) ||
    (!!selectedContestId && contestsLoading) ||
    (isSimulationMode && !!selectedSubjectId && subjectsLoading)

  const goToStep = (nextStep: Step) => {
    if (nextStep === currentStep) return
    if (stepTransitionRef.current) window.clearTimeout(stepTransitionRef.current)
    setIsStepVisible(false)
    stepTransitionRef.current = window.setTimeout(() => {
      setCurrentStep(nextStep)
      setIsStepVisible(true)
    }, 140)
  }

  const handleSelectCareer = (careerId: string) => {
    const selectedCareer = careers.find((career) => career.id === careerId)
    if (!selectedCareer || selectedCareer.isBlocked) return
    handleFiltersChange({
      ...defaultFilters,
      careerId,
    })
    setContestSearch("")
    setSubjectSearch("")
    setSubjectTouched(false)
    goToStep(contestStep)
  }

  const handleSelectContest = (contestId: string) => {
    handleFiltersChange({
      ...filters,
      contestId,
      subjectId: "all",
      difficulty: "all",
    })
    setSubjectSearch("")
    setSubjectTouched(false)
    goToStep(isSimulationMode ? subjectStep : sessionStep)
  }

  const handleSelectSubject = (subjectId: string) => {
    // Do not toggle off a selected subject on repeated clicks.
    // "All subjects" must be an explicit choice via the dedicated card.
    if (subjectId === "all") {
      handleFiltersChange({
        ...filters,
        subjectId: "all",
      })
      setSubjectTouched(true)
      goToStep(sessionStep)
      return
    }

    handleFiltersChange({
      ...filters,
      subjectId,
    })
    setSubjectTouched(true)
    goToStep(sessionStep)
  }


  const handleSelectTime = (value: number) => {
    setDurationMinValue(String(value))
  }

  const handleSelectQuestionCount = (value: number) => {
    const shouldUseStep = !isSimulationMode || simulationQuestionCountMax >= QUESTION_COUNT_STEP
    const stepped = shouldUseStep ? Math.round(value / QUESTION_COUNT_STEP) * QUESTION_COUNT_STEP : Math.round(value)
    const lowerBound = isSimulationMode ? simulationQuestionCountLowerBound : QUESTION_COUNT_MIN
    const upperBound = isSimulationMode ? simulationQuestionCountMax : QUESTION_COUNT_MAX
    const clamped = Math.max(lowerBound, Math.min(upperBound, stepped))
    setQuestionCountValue(String(clamped))
  }

  const isSessionRunning = session?.status === "active"
  const isFinalizingLoading = isFinalizingView && finalizeStatus === "loading"

  useEffect(() => {
    if (typeof window === "undefined") return
    window.dispatchEvent(
      new CustomEvent(LEFT_SIDEBAR_VISIBILITY_EVENT, {
        detail: { hidden: isSessionWorkspaceMode },
      }),
    )
  }, [isSessionWorkspaceMode])

  useEffect(() => {
    return () => {
      if (typeof window === "undefined") return
      window.dispatchEvent(
        new CustomEvent(LEFT_SIDEBAR_VISIBILITY_EVENT, {
          detail: { hidden: false },
        }),
      )
    }
  }, [])

  const stopInFlightRef = useRef(false)
  const finishInFlightRef = useRef(false)
  const activeSessionIdRef = useRef<string | null>(null)
  const shouldScrollToStatementRef = useRef(false)
  const questionQueueRef = useRef<SessionBufferedItem[]>([])
  const queueRefillInFlightRef = useRef(false)
  const queueRefillExhaustedRef = useRef(false)
  const pendingAnswerQueueRef = useRef<PendingAnswerSyncItem[]>([])
  const pendingAnswerSyncInFlightRef = useRef(false)
  const pendingAnswerRetryTimerRef = useRef<number | null>(null)
  const confirmedQuestionIdRef = useRef<string | null>(null)

  useEffect(() => {
    questionQueueRef.current = questionQueue
  }, [questionQueue])

  useEffect(() => {
    return () => {
      if (pendingAnswerRetryTimerRef.current !== null) {
        window.clearTimeout(pendingAnswerRetryTimerRef.current)
        pendingAnswerRetryTimerRef.current = null
      }
    }
  }, [])

  const endsAtMs = useMemo(() => (session ? Date.parse(session.ends_at) : NaN), [session])
  const [clientEndsAtMs, setClientEndsAtMs] = useState<number | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const timeLeftSec = useMemo(() => {
    if (!session) return 0
    const effectiveEndsAtMs =
      typeof clientEndsAtMs === "number" && Number.isFinite(clientEndsAtMs)
        ? Math.min(endsAtMs, clientEndsAtMs)
        : endsAtMs

    if (!Number.isFinite(effectiveEndsAtMs)) return 0
    return Math.max(0, Math.floor((effectiveEndsAtMs - nowMs) / 1000))
  }, [clientEndsAtMs, endsAtMs, nowMs, session])

  useEffect(() => {
    if (!isSessionWorkspaceMode) {
      shouldScrollToStatementRef.current = false
      return
    }
    if (!shouldScrollToStatementRef.current || !question?.id) return

    shouldScrollToStatementRef.current = false
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false
    const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth"
    let timeoutId: number | null = null

    const scrollToStatement = () => {
      const statement = document.querySelector<HTMLElement>('[data-qs-statement="true"]')
      if (!statement) {
        window.scrollTo({
          top: 0,
          behavior,
        })
        return
      }
      const topPill = document.querySelector<HTMLElement>('[data-qs-top-pill="true"]')
      const stopPill = document.querySelector<HTMLElement>('[data-qs-stop-pill="true"]')
      const topInset = 14 + Math.max(topPill?.offsetHeight ?? 0, stopPill?.offsetHeight ?? 0) + 8
      const rect = statement.getBoundingClientRect()
      const targetTop = window.scrollY + rect.top - topInset

      statement.scrollIntoView({
        block: "start",
        behavior,
      })
      window.scrollTo({
        top: Math.max(0, Math.round(targetTop)),
        behavior,
      })
      statement.focus({ preventScroll: true })
    }

    const rafId = window.requestAnimationFrame(() => {
      scrollToStatement()
      timeoutId = window.setTimeout(scrollToStatement, prefersReducedMotion ? 0 : 140)
    })

    return () => {
      window.cancelAnimationFrame(rafId)
      if (timeoutId !== null) window.clearTimeout(timeoutId)
    }
  }, [isSessionWorkspaceMode, question?.id])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    setCareersLoading(true)
    setCareersError(null)
    const params = new URLSearchParams()
    if (backendAiGeneratedFilter !== null) {
      params.set("is_ai_generated", backendAiGeneratedFilter)
      // Alias para compatibilidade com contratos legados.
      params.set("is_generated_ia", backendAiGeneratedFilter)
    }
    if (careerSearchQuery.length > 0) {
      params.set("q", careerSearchQuery)
      params.set("page", "1")
      params.set("page_size", "60")
    }
    const endpoint = params.size ? `/filters/careers?${params.toString()}` : "/filters/careers"

    apiFetch<CareerResponse>(endpoint, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data.careers) ? data.careers : []
        const normalized = list.map((career) => ({
          id: career.id,
          name: career.name,
          imageUrl: resolveImageUrl(career.image_url ?? career.imageUrl),
          isBlocked: Boolean(career.is_blocked),
        }))
        setCareers(normalized)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        setCareersError(error instanceof Error ? error.message : "Falha ao carregar profissões.")
      })
      .finally(() => {
        if (cancelled) return
        setCareersLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [backendAiGeneratedFilter, careerSearchQuery])

  useEffect(() => {
    if (searchMode === "career" && !selectedCareerId) {
      setContests([])
      setContestsTotal(0)
      setContestsError(null)
      setContestsLoading(false)
      setSubjects([])
      setSubjectsError(null)
      setSubjectsLoading(false)
      setSubjectTouched(false)
      return
    }

    let cancelled = false
    const controller = new AbortController()
    setContestsLoading(true)
    setContestsError(null)
    setContests([])
    setContestsTotal(null)

    const params = new URLSearchParams()
    if (selectedCareerId) {
      params.set("career_id", selectedCareerId)
    }
    params.set("mode", isSimulationMode ? "simulado" : "questoes")
    if (backendAiGeneratedFilter !== null) {
      params.set("is_ai_generated", backendAiGeneratedFilter)
      // Alias para compatibilidade com contratos legados.
      params.set("is_generated_ia", backendAiGeneratedFilter)
    }
    const shouldRestrictToClosedContests = !isSimulationMode && SPLIT_QUESTION_BANKS
    if (shouldRestrictToClosedContests) {
      params.set("status", "closed")
    }
    const usePicker = contestSearchQuery.length > 0
    if (usePicker) {
      params.set("q", contestSearchQuery)
      params.set("page", "1")
      params.set("page_size", "60")
    }
    const endpoint = params.size
      ? `${usePicker ? "/public/contests/picker" : "/public/contests"}?${params.toString()}`
      : usePicker
        ? "/public/contests/picker"
        : "/public/contests"

    apiFetch<ContestListResponse>(endpoint, { signal: controller.signal })
      .then((response) => {
        if (cancelled) return
        const list = response.data ?? response.contests ?? []
        const normalized = list
          .filter((contest) => {
            if (!shouldRestrictToClosedContests) return true
            return isClosedContestForQuestionsMode(contest)
          })
          .map((contest) => ({
            id: contest.id,
            name: contest.name ?? contest.nome ?? contest.title ?? "Concurso",
            imageUrl: resolveImageUrl(contest.image_url ?? contest.imageUrl),
          }))
        setContests(normalized)
        const totalCandidate = response.pagination?.total
        const parsedTotal = typeof totalCandidate === "number" ? totalCandidate : Number(totalCandidate)
        if (Number.isFinite(parsedTotal) && parsedTotal >= 0) {
          setContestsTotal(Math.max(0, Math.trunc(parsedTotal)))
        } else {
          setContestsTotal(normalized.length)
        }
        if (isSimulationMode) {
          const currentContestId = filtersRef.current.contestId
          const hasCurrentContest =
            currentContestId !== "all" && normalized.some((contest) => contest.id === currentContestId)
          if (currentContestId !== "all" && !hasCurrentContest) {
            setSubjectTouched(false)
            setFilters((current) => ({
              ...current,
              contestId: "all",
              subjectId: "all",
            }))
          }
        }
        if (shouldRestrictToClosedContests && contestSearchQuery.length === 0) {
          const currentContestId = filtersRef.current.contestId
          const hasCurrentContest =
            currentContestId !== "all" && normalized.some((contest) => contest.id === currentContestId)
          if (currentContestId !== "all" && !hasCurrentContest) {
            setFilters((current) => ({
              ...current,
              contestId: "all",
            }))
          }
        }
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        setContestsTotal(0)
        setContestsError(error instanceof Error ? error.message : "Falha ao carregar concursos.")
      })
      .finally(() => {
        if (cancelled) return
        setContestsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [searchMode, selectedCareerId, isSimulationMode, backendAiGeneratedFilter, contestSearchQuery])

  useEffect(() => {
    if (!isSimulationMode) {
      setSubjects([])
      setSubjectsError(null)
      setSubjectsLoading(false)
      setSubjectTouched(false)
      return
    }

    if (!selectedContestId) {
      setSubjects([])
      setSubjectsError(null)
      setSubjectsLoading(false)
      setSubjectTouched(false)
      return
    }

    let cancelled = false
    setSubjectsLoading(true)
    setSubjectsError(null)
    setSubjects([])

    const params = new URLSearchParams({ contest_id: selectedContestId })
    if (selectedCareerId) {
      params.set("career_id", selectedCareerId)
    }

    apiFetch<SubjectsResponse>(`/filters/subjects?${params.toString()}`, { method: "GET", cache: "no-store" })
      .then((response) => {
        if (cancelled) return
        const list =
          (Array.isArray(response.subjects) ? response.subjects : null) ??
          (Array.isArray(response.data) ? response.data : [])
        const normalized = list.map((subject) => ({ id: subject.id, name: subject.name }))
        setSubjects(normalized)
      })
      .catch((error) => {
        if (cancelled) return
        setSubjectsError(error instanceof Error ? error.message : "Falha ao carregar matérias.")
      })
      .finally(() => {
        if (cancelled) return
        setSubjectsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedContestId, selectedCareerId, isSimulationMode])

  useEffect(() => {
    if (isSimulationMode) {
      setContestQuestionTotal(null)
      setContestQuestionTotalError(null)
      setContestQuestionTotalLoading(false)
      return
    }

    if (!selectedContestId) {
      setContestQuestionTotal(null)
      setContestQuestionTotalError(null)
      setContestQuestionTotalLoading(false)
      return
    }

    let cancelled = false
    setContestQuestionTotal(null)
    setContestQuestionTotalError(null)
    setContestQuestionTotalLoading(true)

    const params = new URLSearchParams({
      contest_id: selectedContestId,
      page: "1",
      page_size: "1",
    })
    if (SPLIT_QUESTION_BANKS) {
      // Modo "questoes" usa apenas banco não-gerado por IA.
      params.set("is_ai_generated", "false")
      // Alias para compatibilidade com contratos legados.
      params.set("is_generated_ia", "false")
    }


    apiFetch<QuestionsListResponse>(`/questions?${params.toString()}`, { method: "GET", cache: "no-store" })
      .then((response) => {
        if (cancelled) return
        const total = Number(response.pagination?.total ?? 0)
        setContestQuestionTotal(Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0)
      })
      .catch((error) => {
        if (cancelled) return
        setContestQuestionTotal(0)
        setContestQuestionTotalError(error instanceof Error ? error.message : "Falha ao carregar total de Questões.")
      })
      .finally(() => {
        if (cancelled) return
        setContestQuestionTotalLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isSimulationMode, selectedContestId])

  useEffect(() => {
    if (!isSimulationMode) {
      setSimulationQuestionTotal(null)
      setSimulationQuestionTotalError(null)
      setSimulationQuestionTotalLoading(false)
      return
    }

    if (!selectedContestId) {
      setSimulationQuestionTotal(null)
      setSimulationQuestionTotalError(null)
      setSimulationQuestionTotalLoading(false)
      return
    }

    let cancelled = false
    setSimulationQuestionTotal(null)
    setSimulationQuestionTotalError(null)
    setSimulationQuestionTotalLoading(true)

    const params = new URLSearchParams({
      contest_id: selectedContestId,
      page: "1",
      page_size: "1",
    })
    if (selectedSubjectId) {
      params.set("subject_id", selectedSubjectId)
    }
    if (SPLIT_QUESTION_BANKS) {
      params.set("is_ai_generated", "true")
      // Alias para compatibilidade com contratos legados.
      params.set("is_generated_ia", "true")
    }

    apiFetch<QuestionsListResponse>(`/questions?${params.toString()}`, { method: "GET", cache: "no-store" })
      .then((response) => {
        if (cancelled) return
        const total = Number(response.pagination?.total ?? 0)
        setSimulationQuestionTotal(Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0)
      })
      .catch((error) => {
        if (cancelled) return
        setSimulationQuestionTotal(0)
        setSimulationQuestionTotalError(
          error instanceof Error ? error.message : "Falha ao carregar total de questões do simulado.",
        )
      })
      .finally(() => {
        if (cancelled) return
        setSimulationQuestionTotalLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isSimulationMode, selectedContestId, selectedSubjectId])

  useEffect(() => {
    if (searchMode === "career" && currentStep === contestStep && !hasCareerSelection) {
      setCurrentStep(1)
      return
    }

    if (currentStep > contestStep && !hasContestSelection) {
      if (searchMode === "career") {
        setCurrentStep(hasCareerSelection ? contestStep : 1)
        return
      }
      setCurrentStep(contestStep)
    }
  }, [contestStep, currentStep, hasCareerSelection, hasContestSelection, searchMode])

  useEffect(() => {
    if (!isSimulationMode && subjectStep !== sessionStep && currentStep === subjectStep) {
      if (hasContestSelection) {
        setCurrentStep(sessionStep)
        return
      }
      if (searchMode === "career" && hasCareerSelection) {
        setCurrentStep(contestStep)
        return
      }
      setCurrentStep(1)
    }
  }, [
    contestStep,
    currentStep,
    hasCareerSelection,
    hasContestSelection,
    isSimulationMode,
    searchMode,
    sessionStep,
    subjectStep,
  ])


  useEffect(() => {
    return () => {
      if (stepTransitionRef.current) {
        window.clearTimeout(stepTransitionRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!isSessionRunning) return
    setNowMs(Date.now())
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [isSessionRunning])

  useEffect(() => {
    activeSessionIdRef.current = session?.id ?? null
    if (typeof window !== "undefined") {
      if (session?.id) {
        window.localStorage.setItem("presenq_questions_active_session_id", session.id)
      } else {
        window.localStorage.removeItem("presenq_questions_active_session_id")
      }
    }
  }, [session?.id])

  useEffect(() => {
    timeoutHandledRef.current = false
  }, [session?.id])

  useEffect(() => {
    return () => {
      if (stopNavigateTimeoutRef.current) window.clearTimeout(stopNavigateTimeoutRef.current)
      if (startLoaderTimeoutRef.current) window.clearTimeout(startLoaderTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!isStartLoaderOpen) return
    setStartLoaderProgress(10)
    const interval = window.setInterval(() => {
      setStartLoaderProgress((value) => {
        if (value >= 90) return value
        return Math.min(90, value + Math.max(1, Math.round(Math.random() * 8)))
      })
    }, 180)
    return () => window.clearInterval(interval)
  }, [isStartLoaderOpen])

  useEffect(() => {
    if (!isStopLoaderOpen) return
    if (stopLoaderStatus !== "loading") return
    setStopLoaderProgress(10)
    const interval = window.setInterval(() => {
      setStopLoaderProgress((value) => {
        if (value >= 90) return value
        return Math.min(90, value + Math.max(1, Math.round(Math.random() * 8)))
      })
    }, 180)
    return () => window.clearInterval(interval)
  }, [isStopLoaderOpen, stopLoaderStatus])

  const clearErrors = () => {
    setErrorKind(null)
    setErrorMeta(null)
    setErrorMessage(null)
  }

  const stopSession = async (reason: "STOP" | "NAVIGATE_AWAY" | "TIMEOUT"): Promise<SessionStopResponse | null> => {
    if (!session) return null
    if (stopInFlightRef.current) return null
    stopInFlightRef.current = true
    const sessionId = session.id
    const currentUserId = getCurrentSessionUserId()

    const unansweredBeforeStop = Math.max(0, session.question_count - answeredCount)
    const answeredBeforeStop = Math.max(0, session.question_count - unansweredBeforeStop)
    const shouldCountUnanswered = reason === "TIMEOUT"

    const pendingSynced = await waitForPendingAnswersSync()
    if (!pendingSynced) {
      setErrorKind("generic")
      setErrorMessage("Ainda estamos sincronizando algumas respostas. Aguarde alguns segundos e tente novamente.")
      stopInFlightRef.current = false
      return null
    }

    setIsBusy(true)
    clearErrors()
    let response: SessionStopResponse
    try {
      response = await apiFetch<SessionStopResponse>(`/sessions/${sessionId}/stop`, {
        method: "POST",
        body: JSON.stringify({ reason, mark_unanswered_as_wrong: shouldCountUnanswered }),
      })

      if (shouldCountUnanswered && unansweredBeforeStop > 0) {
        setWrongCount((v) => v + unansweredBeforeStop)
      }

      setLastSummary(
        `Sessão finalizada (${response.session.status}). Respondidas: ${response.session.answered}/${response.session.total}.`,
      )
    } catch (error) {
      setErrorKind("generic")
      setErrorMessage(error instanceof Error ? error.message : "Falha ao encerrar sessão.")
      stopInFlightRef.current = false
      setIsBusy(false)
      return null
    }

    if (reason === "TIMEOUT") {
      setTimeoutInfo({ total: session.question_count, answered: answeredBeforeStop, unanswered: unansweredBeforeStop })
      setIsTimeoutModalOpen(true)
    }

    activeSessionIdRef.current = null

    // Sessão encerrada: sinaliza para a home que há sincronização pendente
    if (reason === "NAVIGATE_AWAY" || reason === "TIMEOUT") {
      try {
        window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
        window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, sessionId)
        if (currentUserId) {
          window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
        }
        window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
      } catch {
        // best effort
      }
    }

    setSession(null)
    setSessionQuotaRemainingBudget(null)
    setClientEndsAtMs(null)
    setPosition(null)
    setQuestion(null)
    setSelectedOptionId(null)
    setAttempt(null)
    confirmedQuestionIdRef.current = null
    updateQuestionQueue([])
    queueRefillInFlightRef.current = false
    queueRefillExhaustedRef.current = false
    setIsPreloadedSession(false)
    clearPendingAnswerSync()
    setAnsweredCount(0)
    setCorrectCount(0)
    setWrongCount(0)
    setIsLeaveModalOpen(false)
    setLeaveHref(null)
    setIsBusy(false)
    stopInFlightRef.current = false
    return response
  }

  const finalizeTimeout = async () => {
    if (!session) return
    if (timeoutInFlightRef.current) return
    timeoutInFlightRef.current = true
    const sessionId = session.id
    const currentUserId = getCurrentSessionUserId()

    const pendingSynced = await waitForPendingAnswersSync()
    if (!pendingSynced) {
      setTimeoutStatus("error")
      setTimeoutError("Ainda estamos sincronizando algumas respostas. Tente novamente em instantes.")
      timeoutInFlightRef.current = false
      return
    }

    const unansweredBeforeStop = Math.max(0, session.question_count - answeredCount)
    const answeredBeforeStop = Math.max(0, session.question_count - unansweredBeforeStop)

    setIsBusy(true)
    clearErrors()
    setTimeoutInfo({ total: session.question_count, answered: answeredBeforeStop, unanswered: unansweredBeforeStop })
    setTimeoutSummary(null)
    setTimeoutError(null)
    setTimeoutStatus("loading")
    setIsTimeoutModalOpen(true)

    let response: SessionFinishResponse
    try {
      response = await apiFetch<SessionFinishResponse>(`/sessions/${sessionId}/finish`, {
        method: "POST",
        body: JSON.stringify({ mark_unanswered_as_wrong: true }),
      })

      setTimeoutSummary(response.summary ?? null)
      setTimeoutStatus("success")

      if (response.summary) {
        setLastSummary(
          `Sessão finalizada. Acertos: ${response.summary.total_correct}. Erros: ${response.summary.total_wrong}.`,
        )
      } else {
        setLastSummary(
          `Sessão finalizada (${response.session.status}). Respondidas: ${response.session.answered}/${response.session.total}.`,
        )
      }
    } catch (error) {
      setTimeoutStatus("error")
      setTimeoutError(error instanceof Error ? error.message : "Falha ao finalizar sessão.")
      setIsBusy(false)
      timeoutInFlightRef.current = false
      return
    }

    activeSessionIdRef.current = null

    // Sinaliza para a home que há sincronização pendente
    try {
      window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, sessionId)
      if (currentUserId) {
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
      }
      window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
    } catch {
      // best effort
    }

    setSession(null)
    setSessionQuotaRemainingBudget(null)
    setClientEndsAtMs(null)
    setPosition(null)
    setQuestion(null)
    setSelectedOptionId(null)
    setAttempt(null)
    confirmedQuestionIdRef.current = null
    updateQuestionQueue([])
    queueRefillInFlightRef.current = false
    queueRefillExhaustedRef.current = false
    setIsPreloadedSession(false)
    clearPendingAnswerSync()
    setAnsweredCount(0)
    setCorrectCount(0)
    setWrongCount(0)
    setIsLeaveModalOpen(false)
    setLeaveHref(null)
    setIsBusy(false)
    timeoutInFlightRef.current = false
  }

  const finishSession = async (): Promise<SessionFinishResponse | null> => {
    if (!session) return null
    if (finishInFlightRef.current) return null
    finishInFlightRef.current = true

    const sessionId = session.id
    const currentUserId = getCurrentSessionUserId()
    const finalizedContestId = question?.contest?.id ?? selectedContestId ?? null
    const finalizedContestName = question?.contest?.title ?? selectedContestName ?? null

    setIsFinalizingView(true)
    setFinalizeStatus("loading")
    setFinalizeSummary(null)
    setFinalizeError(null)
    setFinalizedContestContext({
      contestId: finalizedContestId,
      contestName: finalizedContestName,
    })
    setIsFinishModalOpen(false)
    setFinishModalSummary(null)
    setIsBusy(true)
    clearErrors()
    setLastSummary(null)

    // Flags setadas eagerly: AppChrome detecta saída durante processamento
    // independente de timing de cleanup/effects do Next.js App Router.
    try {
      window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
      window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, sessionId)
      if (currentUserId) {
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
      }
      window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
    } catch {
      // best effort
    }

    await waitForPendingAnswersSync(null)

    let response: SessionFinishResponse
    try {
      response = await apiFetch<SessionFinishResponse>(`/sessions/${sessionId}/finish`, {
        method: "POST",
        body: JSON.stringify({ mark_unanswered_as_wrong: true }),
      })
    } catch (error) {
      setFinalizeStatus("error")
      setFinalizeError(error instanceof Error ? error.message : "Falha ao finalizar sessão.")
      finishInFlightRef.current = false
      setIsBusy(false)
      try {
        window.localStorage.removeItem(SESSION_SYNC_PENDING_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_ID_KEY)
        window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
      } catch {
        // best effort
      }
      return null
    }

    setFinalizeSummary(response.summary ?? null)
    setFinalizeStatus("success")

    activeSessionIdRef.current = null

    // Usuário vê o resultado na tela — remove nav_toast para não exibir o toast
    // informativo se ele navegar a partir daqui (processamento já foi comunicado).
    // SESSION_SYNC_PENDING_STORAGE_KEY e PENDING_ID permanecem; AppChrome limpa
    // quando o socket 'session:finalization:complete' chegar.
    try {
      window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
    } catch {
      // best effort
    }

    setSession(null)
    setSessionQuotaRemainingBudget(null)
    setClientEndsAtMs(null)
    setPosition(null)
    setQuestion(null)
    setSelectedOptionId(null)
    setAttempt(null)
    confirmedQuestionIdRef.current = null
    updateQuestionQueue([])
    queueRefillInFlightRef.current = false
    queueRefillExhaustedRef.current = false
    setIsPreloadedSession(false)
    clearPendingAnswerSync()
    setAnsweredCount(0)
    setCorrectCount(0)
    setWrongCount(0)
    setIsLeaveModalOpen(false)
    setLeaveHref(null)
    setIsBusy(false)
    finishInFlightRef.current = false
    return response
  }


  useEffect(() => {
    if (!isSessionRunning) return
    if (timeLeftSec > 0) return
    if (timeoutHandledRef.current) return
    timeoutHandledRef.current = true
    void finalizeTimeout()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionRunning, timeLeftSec])

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isSessionRunning || isFinalizingLoading) return
      event.preventDefault()
      event.returnValue = ""
    }

    const handleLinkClick = (event: MouseEvent) => {
      // Quando finalizando, as flags já estão no localStorage e o AppChrome
      // exibe o toast de progresso — não bloqueia a navegação.
      if (!isSessionRunning || isFinalizingLoading) return
      const target = event.target as HTMLElement | null
      const anchor = target?.closest?.("a") as HTMLAnchorElement | null
      if (!anchor) return

      const href = anchor.getAttribute("href")
      if (!href || href.startsWith("#")) return
      if (href.startsWith("/questoes")) return

      event.preventDefault()
      setLeaveHref(href)
      setLeaveModalContext("sessao_ativa")
      setIsLeaveModalOpen(true)
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    document.addEventListener("click", handleLinkClick, true)
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)
      document.removeEventListener("click", handleLinkClick, true)
    }
  }, [isFinalizingLoading, isSessionRunning])

  useEffect(() => {
    if (!errorKind) return
    clearErrors()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, questionCountValue, durationMinValue])

  const startSession = async () => {
    if (!selectedContestId) {
      setLastSummary("Selecione um concurso para iniciar.")
      return
    }
    if (!canStartSession) {
      if (!configuredDurationMin) {
        setLastSummary("Configure o tempo antes de dar Play.")
        return
      }

      if (!isSimulationMode) {
        if (contestQuestionTotalLoading) {
          setLastSummary("Calculando total de questões do concurso...")
          return
        }
        if (contestQuestionTotalError) {
          setLastSummary("Não foi possível calcular o total de questões deste concurso.")
          return
        }
        if (effectiveQuestionCount <= 0) {
          setLastSummary("Nenhuma questão encontrada para o concurso selecionado.")
          return
        }
      } else {
        if (simulationQuestionTotalLoading) {
          setLastSummary("Calculando total de questões do simulado...")
          return
        }
        if (simulationQuestionTotalError) {
          setLastSummary("Não foi possível calcular o total de questões deste simulado.")
          return
        }
        if ((simulationQuestionTotal ?? 0) <= 0) {
          setLastSummary("Nenhuma questão encontrada para os filtros selecionados.")
          return
        }
        setLastSummary("Configure tempo e quantidade antes de dar Play.")
        return
      }
    }

    setStartLoaderProgress(0)
    setIsStartLoaderOpen(true)
    setIsBusy(true)
    clearErrors()
    setLastSummary(null)
    setIsFinalizingView(false)
    setFinalizeStatus("idle")
    setFinalizeSummary(null)
    setFinalizeError(null)
    setFinalizedContestContext({ contestId: null, contestName: null })
    setSessionQuotaRemainingBudget(null)

    const simulationOnlyPayload = isSimulationMode && SPLIT_QUESTION_BANKS
      ? {
          // Em simulado, a sessão deve buscar apenas questões geradas por IA.
          is_ai_generated: true,
          is_generated_ia: true,
        }
      : {}

    const body = {
      mode: isSimulationMode ? "SIMULATION" : "BANK",
      delivery_mode: "PRELOADED",
      question_count: effectiveQuestionCount,
      duration_sec: configuredDurationMin * 60,
      contest_id: filters.contestId !== "all" ? filters.contestId : undefined,
      subject_id: isSimulationMode && filters.subjectId !== "all" ? filters.subjectId : undefined,
      ...simulationOnlyPayload,
    }

    try {
      const response = await apiFetch<SessionStartResponse>("/sessions", {
        method: "POST",
        body: JSON.stringify(body),
      })

      setIsQuestionsAccessBlocked(false)
      setClientEndsAtMs(Date.now() + response.session.duration_sec * 1000)
      setNowMs(Date.now())
      setSession(response.session)
      setSessionQuotaRemainingBudget(
        toNullableNonNegativeInt(
          response.question_quota?.remaining_total ?? response.question_quota?.remaining,
        ),
      )
      activeSessionIdRef.current = response.session.id
      setAnsweredCount(0)
      setCorrectCount(0)
      setWrongCount(0)
      setTimeoutInfo(null)
      setTimeoutSummary(null)
      setTimeoutError(null)
      setTimeoutStatus("idle")
      setIsTimeoutModalOpen(false)

      setAttempt(null)
      confirmedQuestionIdRef.current = null
      updateQuestionQueue([])
      queueRefillInFlightRef.current = false
      queueRefillExhaustedRef.current = false
      clearPendingAnswerSync()
      setSelectedOptionId(null)
      setPendingAnswerSyncError(null)
      setAnswerRetryCount(0)

      const preloadedItems = Array.isArray(response.questions) ? response.questions : []
      if (preloadedItems.length > 0) {
        setIsPreloadedSession(true)
        const [firstItem, ...restItems] = preloadedItems
        setPosition(firstItem.position)
        setQuestion(firstItem.question)
        updateQuestionQueue(restItems)
        queueRefillExhaustedRef.current = true
      } else {
        setIsPreloadedSession(false)
        const initialItems = getBufferedItemsFromResponse(response)
        queueRefillExhaustedRef.current = Boolean(response.buffer?.exhausted)

        if (initialItems.length > 0) {
          const [firstItem, ...restItems] = initialItems
          setPosition(firstItem.position)
          setQuestion(firstItem.question)
          updateQuestionQueue(restItems)
          if (restItems.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
            void maybeRefillQuestionQueue(response.session.id, firstItem.position)
          }
        } else {
          setPosition(null)
          setQuestion(null)
          updateQuestionQueue([])
          queueRefillExhaustedRef.current = true
        }
      }
    } catch (error) {
      if (isQuestionPlanLimitReached(error)) {
        openEntryQuotaLimitModal()
        return
      }

      if (error instanceof ApiError) {
        if (error.code === "NO_QUESTIONS_FOR_FILTER") {
          setErrorKind("no_questions")
          setErrorMessage(error.message)
          return
        }

        if (error.code === "NOT_ENOUGH_QUESTIONS") {
          const details = (error.details ?? {}) as { requested?: number; available?: number }
          setErrorKind("not_enough")
          setErrorMeta({ requested: details.requested, available: details.available })
          setErrorMessage(error.message)
          return
        }
      }

      setErrorKind("generic")
      setErrorMessage(error instanceof Error ? error.message : "Falha ao iniciar sessão.")
    } finally {
      setIsBusy(false)
      setStartLoaderProgress(100)
      if (startLoaderTimeoutRef.current) window.clearTimeout(startLoaderTimeoutRef.current)
      startLoaderTimeoutRef.current = window.setTimeout(() => {
        setIsStartLoaderOpen(false)
        setStartLoaderProgress(0)
      }, 250)
    }
  }

  const handleCancelLeave = () => {
    setIsLeaveModalOpen(false)
    setLeaveHref(null)
    setLeaveModalContext("sessao_ativa")
  }

  const handleConfirmLeave = async () => {
    const href = leaveHref
    if (!href) return

    setIsLeaveModalOpen(false)
    setStopLoaderError(null)
    setStopLoaderSession(null)
    setStopLoaderStatus("loading")
    setStopLoaderProgress(0)
    setIsStopLoaderOpen(true)

    const stopped = await stopSession("NAVIGATE_AWAY")
    if (!stopped) {
      setStopLoaderStatus("error")
      setStopLoaderError("Não foi possível finalizar sua sessão. Tente novamente.")
      setStopLoaderProgress(100)
      return
    }

    setStopLoaderSession(stopped.session)
    setStopLoaderStatus("success")
    setStopLoaderProgress(100)

    if (stopNavigateTimeoutRef.current) window.clearTimeout(stopNavigateTimeoutRef.current)
    stopNavigateTimeoutRef.current = window.setTimeout(() => {
      window.location.assign(href)
    }, 900)
  }

  const handleCloseStopLoader = () => {
    if (stopLoaderStatus === "loading") return
    setIsStopLoaderOpen(false)
    setStopLoaderSession(null)
    setStopLoaderError(null)
  }

  const handleCloseTimeoutModal = () => {
    if (timeoutStatus === "loading") return
    setIsTimeoutModalOpen(false)
    setTimeoutInfo(null)
    setTimeoutSummary(null)
    setTimeoutError(null)
    setTimeoutStatus("idle")
  }

  const handleGoToRenewal = async () => {
    window.location.assign("/conta/planos")
  }


  const handleGoToHome = () => {
    window.location.assign("/")
  }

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
    if (isQuestionsAccessBlocked) return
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
      // Refill is best effort and should not interrupt the question flow.
    } finally {
      queueRefillInFlightRef.current = false
    }
  }

  const syncPendingAnswerCountFromQueue = () => {
    setPendingAnswerSyncCount(pendingAnswerQueueRef.current.length)
    writePendingAnswerOutbox(pendingAnswerQueueRef.current)
  }

  const clearPendingAnswerSync = () => {
    pendingAnswerQueueRef.current = []
    pendingAnswerSyncInFlightRef.current = false
    if (pendingAnswerRetryTimerRef.current !== null) {
      window.clearTimeout(pendingAnswerRetryTimerRef.current)
      pendingAnswerRetryTimerRef.current = null
    }
    setPendingAnswerSyncCount(0)
    writePendingAnswerOutbox([])
    setPendingAnswerSyncError(null)
    setAnswerRetryCount(0)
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
            setAnsweredCount((current) => Math.max(current, response.session.answered_count))
            setSession((current) => {
              if (!current || current.id !== nextItem.session_id) return current
              const shouldComplete = response.session.status === "completed" || response.session.remaining_count === 0
              return { ...current, status: shouldComplete ? "completed" : response.session.status }
            })
          }

          pendingAnswerQueueRef.current.shift()
          syncPendingAnswerCountFromQueue()
          setPendingAnswerSyncError(null)
          if (!response.attempt?.is_correct) {
            dispatchReviewQueueUpdatedEvent()
          }
        } catch (error) {
          if (isQuestionPlanLimitReached(error)) {
            pendingAnswerQueueRef.current = []
            syncPendingAnswerCountFromQueue()
            setPendingAnswerSyncError(null)
            if (pendingAnswerRetryTimerRef.current !== null) {
              window.clearTimeout(pendingAnswerRetryTimerRef.current)
              pendingAnswerRetryTimerRef.current = null
            }
            openEntryQuotaLimitModal()
            break
          }

          if (error instanceof ApiError) {
            const normalizedCode = String(error.code ?? "").trim().toUpperCase()
            const isStaleSessionError =
              error.status === 401 ||
              error.status === 403 ||
              error.status === 404 ||
              error.status === 409 ||
              normalizedCode === "SESSION_NOT_ACTIVE" ||
              normalizedCode === "NOT_FOUND"

            if (isStaleSessionError) {
              pendingAnswerQueueRef.current.shift()
              syncPendingAnswerCountFromQueue()
              continue
            }
          }

          nextItem.retries += 1
          setAnswerRetryCount((value) => value + 1)
          const syncErrorMessage =
            error instanceof ApiError
              ? error.message
              : error instanceof Error && error.message.trim().length > 0
                ? error.message
                : "Não foi possível sincronizar uma resposta agora. Tentando novamente..."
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

  useEffect(() => {
    const flushPendingWithKeepalive = () => {
      if (pendingAnswerQueueRef.current.length === 0) return
      writePendingAnswerOutbox(pendingAnswerQueueRef.current)

      const snapshot = pendingAnswerQueueRef.current.slice(0, PENDING_ANSWER_KEEPALIVE_FLUSH_BATCH)
      for (const item of snapshot) {
        const endpoint = `/functions/v1/sessions/${encodeURIComponent(item.session_id)}/answer`
        const body = JSON.stringify({
          question_id: item.question_id,
          chosen_option_id: item.chosen_option_id,
          time_spent_sec: item.time_spent_sec,
          response_mode: "MINIMAL",
        })

        void fetch(endpoint, {
          method: "POST",
          credentials: "include",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body,
        }).catch(() => {
          // best effort only
        })
      }
    }

    const stopSessionWithKeepalive = () => {
      const sessionId = activeSessionIdRef.current
      if (!sessionId) return
      const currentUserId = getCurrentSessionUserId()
      // Sinaliza sincronização pendente para a home acompanhar
      try {
        window.localStorage.setItem(SESSION_SYNC_PENDING_STORAGE_KEY, "1")
        window.localStorage.setItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY, "1")
        window.localStorage.setItem(SESSION_FINALIZATION_PENDING_ID_KEY, sessionId)
        if (currentUserId) {
          window.localStorage.setItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY, currentUserId)
        }
        window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_START_EVENT))
      } catch {
        // best effort
      }
      const endpoint = `/functions/v1/sessions/${encodeURIComponent(sessionId)}/stop`
      void fetch(endpoint, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "NAVIGATE_AWAY", mark_unanswered_as_wrong: false }),
      }).catch(() => {
        // best effort — o sweeper server-side garante finalização se falhar
      })
    }

    const handlePageHide = () => {
      flushPendingWithKeepalive()
      stopSessionWithKeepalive()
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return
      flushPendingWithKeepalive()
      stopSessionWithKeepalive()
    }

    window.addEventListener("pagehide", handlePageHide)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.removeEventListener("pagehide", handlePageHide)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  const handleConfirm = async () => {
    if (isQuestionsAccessBlocked) return
    if (!session || !question || !selectedOptionId) return
    if (confirmedQuestionIdRef.current === question.id) return
    confirmedQuestionIdRef.current = question.id
    const sessionId = session.id
    const currentPosition = position
    clearErrors()

    const correctOptionId = question.correct_option_id ?? null
    const isCorrect = Boolean(correctOptionId && selectedOptionId === correctOptionId)
    const nextAnsweredCount = Math.min(session.question_count, answeredCount + 1)
    const shouldCompleteByPosition =
      typeof currentPosition === "number" && currentPosition >= session.question_count
    const shouldCompleteLocally = shouldCompleteByPosition || nextAnsweredCount >= session.question_count

    setAttempt({
      attempt_id: `local:${sessionId}:${question.id}:${Date.now()}`,
      is_correct: isCorrect,
      correct_option_id: correctOptionId,
      explanation: question.explanation ?? "Resposta registrada.",
      explanation_image_url: question.explanation_image_url ?? null,
    })
    setAnsweredCount((current) => Math.min(session.question_count, current + 1))
    setSession((current) => (current ? { ...current, status: shouldCompleteLocally ? "completed" : "active" } : current))
    playAnswerFeedbackSound(isCorrect ? "correct" : "wrong")

    if (isCorrect) {
      setCorrectCount((value) => value + 1)
    } else {
      setWrongCount((value) => value + 1)
    }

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
      question_id: question.id,
      chosen_option_id: selectedOptionId,
      time_spent_sec: 0,
    })
  }

  const handleNext = async () => {
    if (isQuestionsAccessBlocked) return
    if (!session) return
    const sessionId = session.id

    if (questionQueueRef.current.length > 0) {
      if (activeSessionIdRef.current !== sessionId) return
      const [nextItem, ...remainingQueue] = questionQueueRef.current
      updateQuestionQueue(remainingQueue)
      shouldScrollToStatementRef.current = true
      setPosition(nextItem.position)
      setQuestion(nextItem.question)
      setSelectedOptionId(null)
      setAttempt(null)
      confirmedQuestionIdRef.current = null
      if (remainingQueue.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
        void maybeRefillQuestionQueue(sessionId, nextItem.position)
      }
      return
    }

    if (isPreloadedSession) {
      setSession((current) => (current ? { ...current, status: "completed" } : current))
      return
    }

    setIsBusy(true)
    clearErrors()
    try {
      const response = await apiFetch<SessionNextResponse>(
        buildSessionNextPath(sessionId, {
          limit: SESSION_BUFFER_TARGET_SIZE,
          afterPosition: position,
        }),
        { method: "GET" },
      )
      if (activeSessionIdRef.current !== sessionId) return
      if (response.buffer) {
        queueRefillExhaustedRef.current = response.buffer.exhausted
      }

      const incomingItems = getBufferedItemsFromResponse(response)
      if (incomingItems.length === 0) {
        setSession((current) => (current ? { ...current, status: "completed" } : current))
        updateQuestionQueue([])
        queueRefillExhaustedRef.current = true
        return
      }
      const [nextItem, ...remainingQueue] = incomingItems
      shouldScrollToStatementRef.current = true
      setPosition(nextItem.position)
      setQuestion(nextItem.question)
      updateQuestionQueue(remainingQueue)
      setSelectedOptionId(null)
      setAttempt(null)
      confirmedQuestionIdRef.current = null
      if (remainingQueue.length <= SESSION_BUFFER_REFILL_THRESHOLD) {
        void maybeRefillQuestionQueue(sessionId, nextItem.position)
      }
    } catch (error) {
      setErrorKind("generic")
      setErrorMessage(error instanceof Error ? error.message : "Falha ao carregar próxima questão.")
    } finally {
      setIsBusy(false)
    }
  }

  const renderError = () => {
    if (!errorMessage || !errorKind) return null

    if (errorKind === "no_questions") {
      return renderPortal(
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={clearErrors}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-brand-gradient" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(79,107,255,0.12)] flex items-center justify-center shrink-0">
                  <Frown className="w-6 h-6 text-brand-blue" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Poxa... não achamos nenhuma questão</div>
                  <div className="mt-1 text-small text-muted">
                    Nossa equipe está trabalhando arduamente para atender a essa demanda.
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Button type="button" onClick={clearErrors}>
                      Fechar
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )
    }

    if (errorKind === "not_enough") {
      const available = errorMeta?.available
      const requested = errorMeta?.requested
      const pretty =
        typeof available === "number" && typeof requested === "number"
          ? `Temos ${available} Questões para esse filtro, mas você pediu ${requested}.`
          : errorMessage

      return renderPortal(
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={clearErrors}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(245,158,11,1),rgba(249,115,22,1))]" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(245,158,11,0.14)] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[rgba(180,83,9,1)]" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Quase lá... faltou um pouco</div>
                  <div className="mt-1 text-small text-muted">{pretty}</div>
                  <div className="mt-4 flex flex-wrap gap-3 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="text-muted hover:text-text"
                      onClick={() => {
                        const section = document.getElementById("session-setup")
                        section?.scrollIntoView({ behavior: "smooth", block: "center" })
                        clearErrors()
                      }}
                      disabled={isSessionRunning}
                    >
                      Diminuir quantidade
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="text-muted hover:text-text"
                      onClick={() => handleFiltersChange(defaultFilters)}
                    >
                      Limpar filtros
                    </Button>
                    <Button type="button" onClick={clearErrors}>
                      Fechar
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )
    }

    return (
      <div className="rounded-xl border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] p-4 text-small text-[rgba(185,28,28,1)]">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          {errorMessage}
        </div>
      </div>
    )
  }

  const quotaLimitModal = isQuotaLimitModalOpen ? (
    <div className="fixed inset-0 z-[2050] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" aria-hidden="true" />
      <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
        <div className="h-1 bg-[linear-gradient(90deg,rgba(79,107,255,1),rgba(122,77,255,1))]" />
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[rgba(79,107,255,0.14)] flex items-center justify-center shrink-0">
              {quotaLimitModalContext === "entry" ? (
                <Lock className="w-6 h-6 text-brand-blue" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-brand-blue" />
              )}
            </div>
            <div className="flex-1">
              <div className="font-display text-h6 text-text">
                {quotaLimitModalContext === "entry"
                  ? "Limite do ciclo atingido"
                  : quotaLimitModalContext === "session_success"
                    ? "Sessão encerrada por limite do ciclo"
                    : "Limite atingido"}
              </div>
              {quotaLimitModalContext === "entry" ? (
                <div className="mt-1 text-small text-muted">
                  Você atingiu o limite de 200 questões neste ciclo semanal de trial. Aguarde a renovação automática do ciclo ou faça upgrade para continuar sem limite.
                </div>
              ) : quotaLimitModalContext === "session_success" ? (
                <div className="mt-1 text-small text-muted">
                  Você atingiu o limite ao confirmar resposta. A sessão foi encerrada e as não respondidas foram contabilizadas como erradas.
                </div>
              ) : (
                <div className="mt-1 text-small text-[rgba(185,28,28,1)]">
                  {quotaLimitModalError ??
                    "Você atingiu o limite de 200 questões deste ciclo e não conseguimos encerrar sua sessão automaticamente."}
                </div>
              )}
              {quotaLimitModalContext === "session_success" && quotaLimitModalSummary ? (
                <div className="mt-2 text-small text-muted">
                  {`Acertos: ${quotaLimitModalSummary.total_correct}. Erros: ${quotaLimitModalSummary.total_wrong}.`}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-3 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="text-muted hover:text-text"
                  onClick={handleGoToHome}
                >
                  Agora não
                </Button>
                <Button type="button" onClick={handleGoToRenewal}>
                  Ver planos
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  ) : null

  const favoriteQuestionDetailPreview = favoriteQuestionDetailTarget
    ? {
        id: favoriteQuestionDetail?.id ?? favoriteQuestionDetailTarget.id,
        text: favoriteQuestionDetail?.text ?? favoriteQuestionDetailTarget.text,
        image_url: favoriteQuestionDetail?.image_url ?? null,
        contest_title: favoriteQuestionDetail?.contest_title ?? favoriteQuestionDetailTarget.contest_title,
        subject_name: favoriteQuestionDetail?.subject_name ?? favoriteQuestionDetailTarget.subject_name,
        exam_board_name: favoriteQuestionDetail?.exam_board_name ?? null,
        difficulty: favoriteQuestionDetail?.difficulty ?? null,
        type: favoriteQuestionDetail?.type ?? null,
        options: favoriteQuestionDetail?.options ?? [],
      }
    : null

  const favoriteQuestionDetailModal = favoriteQuestionDetailTarget && favoriteQuestionDetailPreview ? (
    <div className="fixed inset-0 z-[2150] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Fechar detalhes da questão favorita"
        className="absolute inset-0 bg-black/35 backdrop-blur-sm"
        onClick={closeFavoriteQuestionDetailModal}
      />
      <Card className="relative flex w-full max-h-[90vh] max-w-4xl flex-col overflow-hidden border-0 bg-surface-modal shadow-xl">
        <div className="h-1 bg-brand-gradient" />
        <CardContent className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-h6 text-text">Questão favoritada</h2>
              <p className="text-small text-muted">Detalhes relevantes antes de voltar para os estudos.</p>
              {isFavoriteQuestionDetailLoading ? (
                <p className="mt-1 inline-flex items-center gap-2 text-small text-brand-blue">
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-blue/35 border-t-brand-blue" />
                  Carregando detalhes da questão...
                </p>
              ) : null}
            </div>
            <Button type="button" variant="outline" onClick={closeFavoriteQuestionDetailModal}>
              Fechar
            </Button>
          </div>

          {isFavoriteQuestionDetailLoading ? (
            <div className="space-y-3">
              <div className="h-4 w-1/3 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
              <div className="h-4 w-full animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
              <div className="h-4 w-11/12 animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
              <div className="h-20 w-full animate-pulse rounded-xl bg-[color:var(--ds-surface-3)]" />
            </div>
          ) : null}

          {favoriteQuestionDetailError ? (
            <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-small text-[rgba(185,28,28,1)]">
              <p>{favoriteQuestionDetailError}</p>
              <div className="mt-3 flex justify-end">
                <Button type="button" variant="outline" onClick={handleRetryFavoriteQuestionDetail}>
                  Tentar novamente
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {favoriteQuestionDetailPreview.contest_title ? (
              <span className="inline-flex rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-ui text-muted">
                Concurso: {favoriteQuestionDetailPreview.contest_title}
              </span>
            ) : null}
            {favoriteQuestionDetailPreview.subject_name ? (
              <span className="inline-flex rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-ui text-muted">
                Matéria: {favoriteQuestionDetailPreview.subject_name}
              </span>
            ) : null}
            {favoriteQuestionDetailPreview.exam_board_name ? (
              <span className="inline-flex rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-ui text-muted">
                Banca: {favoriteQuestionDetailPreview.exam_board_name}
              </span>
            ) : null}
            {resolveDifficultyLabel(favoriteQuestionDetailPreview.difficulty) ? (
              <span className="inline-flex rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-ui text-muted">
                Dificuldade: {resolveDifficultyLabel(favoriteQuestionDetailPreview.difficulty)}
              </span>
            ) : null}
            {resolveQuestionTypeLabel(favoriteQuestionDetailPreview.type) ? (
              <span className="inline-flex rounded-full border border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-ui text-muted">
                Tipo: {resolveQuestionTypeLabel(favoriteQuestionDetailPreview.type)}
              </span>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
            <div className="text-label font-semibold uppercase tracking-wide text-muted">Enunciado</div>
            <p className="text-body leading-relaxed text-text whitespace-pre-line">
              {favoriteQuestionDetailPreview.text || "Sem enunciado disponível."}
            </p>
            {favoriteQuestionDetailPreview.image_url ? (
              <img
                src={favoriteQuestionDetailPreview.image_url}
                alt={`Imagem da questão ${favoriteQuestionDetailPreview.id}`}
                loading="lazy"
                className="mt-2 block max-h-[24rem] w-auto max-w-full rounded-lg border border-border object-contain"
              />
            ) : null}
          </div>

          {favoriteQuestionDetailPreview.options.length ? (
            <div className="space-y-2">
              <div className="text-label font-semibold uppercase tracking-wide text-muted">Alternativas</div>
              <div className="space-y-2">
                {favoriteQuestionDetailPreview.options.map((option) => (
                  <div
                    key={option.id}
                    className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3"
                  >
                    <div className="text-small font-semibold text-text">{option.label}</div>
                    {option.text ? <p className="mt-1 text-small text-text whitespace-pre-line">{option.text}</p> : null}
                    {option.image_url ? (
                      <img
                        src={option.image_url}
                        alt={`Imagem da alternativa ${option.label}`}
                        loading="lazy"
                        className="mt-2 block max-h-48 w-auto max-w-full rounded-lg border border-border object-contain"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  ) : null

  const isSessionPrimaryActionDisabled =
    isBusy || !session || !question || (!attempt && !selectedOptionId) || isQuestionsAccessBlocked

  const triggerSessionPrimaryAction = useCallback(() => {
    if (!attempt) {
      void handleConfirm()
      return
    }
    if (shouldAdvanceToNextQuestion) {
      void handleNext()
      return
    }
    void finishSession()
  }, [attempt, finishSession, handleConfirm, handleNext, shouldAdvanceToNextQuestion])

  useEffect(() => {
    if (!isSessionWorkspaceMode) return

    const handleEnterSessionAction = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return
      if (event.defaultPrevented) return
      if (event.repeat) return
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      if (isTextEntryTarget(event.target)) return
      if (isSessionPrimaryActionDisabled) return

      event.preventDefault()
      triggerSessionPrimaryAction()
    }

    window.addEventListener("keydown", handleEnterSessionAction)
    return () => {
      window.removeEventListener("keydown", handleEnterSessionAction)
    }
  }, [isSessionPrimaryActionDisabled, isSessionWorkspaceMode, triggerSessionPrimaryAction])

  if (entryMode === "select") {
    return (
      <QuestionsBankWorkspace
        onEnterQuestionsMode={() => {
          void handleEnterQuestoesMode()
        }}
        onEnterSimulationMode={() => {
          void handleEnterSimuladoMode()
        }}
      />
    )
  }

  if (false && entryMode === "select") {
    return (
      <div className="min-h-[calc(100vh-80px)]">
        <main className="page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-wrap items-start justify-end gap-3">
            
          </div>
      
          <div className="relative -mx-4 md:mx-0">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[color:var(--ds-bg)] to-transparent md:hidden" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[color:var(--ds-bg)] to-transparent md:hidden" />
          <div
            ref={entryModeCarouselRef}
            className="scrollbar-hidden flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 md:grid md:gap-6 md:overflow-visible md:px-0 md:pb-0 md:snap-none md:grid-cols-2"
          >
            <button
              type="button"
              onClick={handleEnterQuestoesMode}
              disabled={isQuestionsEntryLocked}
              className={cn(
                "group w-full shrink-0 snap-center text-left md:shrink md:snap-none",
                isQuestionsEntryLocked ? "cursor-not-allowed opacity-60" : "",
              )}
            >
              <Card className="h-full overflow-hidden border-border bg-secondary transition hover:-translate-y-1 hover:shadow-lg">
                <div className="h-1 bg-brand-blue" />
                <CardContent className="flex min-h-[360px] flex-col gap-6 p-8">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-blue/15">
                      <BookOpen className="h-7 w-7 text-brand-blue" />
                    </span>
                    <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-label font-semibold text-muted">
                      Banco de Questões
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="font-display text-h3 text-text">Questões por Concurso</div>
                    <p className="text-body text-muted">
                      Encontre os concursos cadastrados e resolva questões organizadas por banca, disciplina e assunto.
                    </p>
                  </div>
                  <div className="mt-auto space-y-5">
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-ui text-muted">
                        <Briefcase className="h-4 w-4 text-brand-blue" />
                        120 concursos
                      </span>
                      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-ui text-muted">
                        <ListChecks className="h-4 w-4 text-brand-blue" />
                        + de 5 mil questões cadastradas
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-2 text-ui font-semibold text-brand-blue transition-transform group-hover:translate-x-1">
                      Explorar concursos
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </button>

            <button
              type="button"
              onClick={handleEnterSimuladoMode}
              disabled={isQuestionsEntryLocked}
              className={cn(
                "group w-full shrink-0 snap-center text-left md:shrink md:snap-none",
                isQuestionsEntryLocked ? "cursor-not-allowed opacity-60" : "",
              )}
            >
              <Card className="h-full overflow-hidden border-border bg-secondary transition hover:-translate-y-1 hover:shadow-lg">
                <div className="h-1 bg-brand-purple" />
                <CardContent className="flex min-h-[360px] flex-col gap-6 p-8">
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-purple/15">
                      <Sparkles className="h-7 w-7 text-brand-purple" />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-label font-semibold text-muted">
                      <Sparkles className="h-3.5 w-3.5 text-brand-purple" />
                      Gerado por IA
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="font-display text-h3 text-text">Simulado Inteligente</div>
                    <p className="text-body text-muted">
                      Provas completas geradas por IA com base nos concursos que você estuda. Simule o dia da prova real.
                    </p>
                  </div>
                  <div className="mt-auto space-y-5">
                    <span className="inline-flex items-center gap-2 text-ui font-semibold text-brand-purple transition-transform group-hover:translate-x-1">
                      Iniciar simulado
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </button>
          </div>
          </div>
          <div className="flex items-center justify-center gap-1.5 md:hidden">
            {[0, 1].map((index) => (
              <span
                key={`entry-mode-dot-${index}`}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300",
                  entryModeCarouselIndex === index ? "w-6 bg-brand-blue" : "w-1.5 bg-border",
                )}
              />
            ))}
          </div>

          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-border" />
              <button
                type="button"
                onClick={() => {
                  const nextCollapsed = !isFavoriteQuestionsSectionCollapsed
                  setIsFavoriteQuestionsSectionCollapsed(nextCollapsed)
                  if (!nextCollapsed) {
                    const hasAnyLoadedFavorites =
                      favoriteQuestionsTotalCount > 0 || favoriteQuestionsFeed.length > 0
                    void loadFavoriteQuestionsFeed(!hasAnyLoadedFavorites)
                  }
                }}
                aria-expanded={!isFavoriteQuestionsSectionCollapsed}
                aria-controls="favorite-questions-collapse"
                className="inline-flex items-center gap-2 rounded-full border border-brand-purple/35 bg-brand-purple/10 px-4 py-1 font-display text-h6 text-brand-purple transition hover:bg-brand-purple/15"
              >
                <span>Questões favoritadas</span>
                {isFavoriteQuestionsSectionCollapsed ? (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Minus className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <span className="h-px flex-1 bg-border" />
            </div>

            {!isFavoriteQuestionsSectionCollapsed ? (
            <Card id="favorite-questions-collapse" className="overflow-hidden border-border bg-secondary">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-center gap-2 md:justify-end">
                    {favoriteQuestionsTotalCount > 0 || visibleFavoriteQuestionsList.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleFavoriteQuestionsPageChange(favoriteQuestionsPage - 1)}
                          disabled={favoriteQuestionsPage <= 1 || isFavoriteQuestionsFeedLoading}
                        >
                          Voltar
                        </Button>
                        <span className="min-w-[132px] text-center text-small text-muted">
                          Página {favoriteQuestionsPage} de {totalFavoriteQuestionsPages}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleFavoriteQuestionsPageChange(favoriteQuestionsPage + 1)}
                          disabled={favoriteQuestionsPage >= totalFavoriteQuestionsPages || isFavoriteQuestionsFeedLoading}
                        >
                          Próxima
                        </Button>
                      </div>
                    ) : null}

                    <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-ui text-muted">
                      {favoriteQuestionsTotalCount} {favoriteQuestionsTotalCount === 1 ? "favorita" : "favoritas"}
                    </span>
                  </div>

                  <div className="relative mx-auto w-full md:mx-0 md:max-w-lg">
                    <Input
                      type="search"
                      value={favoriteQuestionsSearch}
                      onChange={(event) => setFavoriteQuestionsSearch(event.target.value)}
                      placeholder="Buscar questão favorita por enunciado ou concurso"
                      aria-label="Buscar questão favorita"
                      className="bg-surface pr-10"
                    />
                    {isFavoriteSearchLoading ? (
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-blue/35 border-t-brand-blue" />
                      </span>
                    ) : null}
                  </div>
                </div>

                {isFavoriteQuestionsFeedLoading && !visibleFavoriteQuestionsList.length ? (
                  <div className="space-y-3" aria-live="polite" aria-busy="true">
                    {Array.from({ length: FAVORITE_QUESTIONS_PAGE_SIZE }).map((_, index) => (
                      <div
                        key={`favorite-loading-skeleton-${index}`}
                        className="rounded-xl border border-border bg-[color:var(--ds-surface)] p-4"
                      >
                        <div className="h-4 w-[82%] animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
                        <div className="mt-2 h-3 w-[38%] animate-pulse rounded-full bg-[color:var(--ds-surface-3)]" />
                      </div>
                    ))}
                  </div>
                ) : favoriteQuestionsFeedError && !visibleFavoriteQuestionsList.length ? (
                  <div className="rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-4 text-small text-[rgba(185,28,28,1)]">
                    <p>{favoriteQuestionsFeedError}</p>
                    <div className="mt-3 flex justify-end">
                      <Button type="button" variant="outline" onClick={() => void loadFavoriteQuestionsFeed(true)}>
                        Tentar novamente
                      </Button>
                    </div>
                  </div>
                ) : visibleFavoriteQuestionsList.length ? (
                  <div className="relative">
                    <div
                      className={cn(
                        "space-y-3 transition-opacity duration-150",
                        isFavoriteQuestionsFeedLoading && "pointer-events-none opacity-45",
                      )}
                    >
                      {visibleFavoriteQuestionsList.map((item) => {
                        const isOpeningCurrent = openingFavoriteQuestionId === item.id && isFavoriteQuestionDetailLoading
                        const isOpeningAnother =
                          Boolean(openingFavoriteQuestionId) &&
                          openingFavoriteQuestionId !== item.id &&
                          isFavoriteQuestionDetailLoading
                        return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            void openFavoriteQuestionDetail(item)
                          }}
                          disabled={isOpeningCurrent || isOpeningAnother}
                          aria-busy={isOpeningCurrent}
                          className={cn(
                            "group w-full rounded-xl border border-border bg-[color:var(--ds-surface)] p-4 text-left transition hover:border-brand-blue/35 hover:bg-[color:var(--ds-surface-2)]",
                            (isOpeningCurrent || isOpeningAnother) && "cursor-wait opacity-80",
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-body text-text">
                                {item.text || "Sem enunciado registrado."}
                              </p>
                              <p className="mt-1 truncate text-small text-muted">
                                {item.contest_title || "Concurso não informado"}
                              </p>
                            </div>
                            {isOpeningCurrent ? (
                              <span className="inline-flex items-center gap-2 text-small text-brand-blue">
                                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-blue/35 border-t-brand-blue" />
                                Carregando...
                              </span>
                            ) : (
                              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-brand-blue transition-transform group-hover:translate-x-0.5" />
                            )}
                          </div>
                        </button>
                        )
                      })}
                    </div>

                    {isFavoriteQuestionsFeedLoading ? (
                      <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[color:var(--ds-surface)]/65 backdrop-blur-[1px]">
                        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-small text-muted shadow-sm">
                          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand-blue/35 border-t-brand-blue" />
                          Atualizando lista...
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                    {favoriteQuestionsSearch.trim()
                      ? "Nenhuma questão favorita encontrada para essa busca."
                      : "Você ainda não favoritou questões."}
                  </div>
                )}
              </CardContent>
            </Card>
            ) : null}
          </section>
        </main>
        {quotaLimitModal}
        {favoriteQuestionDetailModal}
      </div>
    )
  }

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main
        className={cn(
          "page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8",
          isSessionWorkspaceMode &&
            "pt-24 pb-[calc(150px+env(safe-area-inset-bottom))] sm:pt-20 sm:pb-32",
        )}
      >
        {isSessionWorkspaceMode ? null : (
          <div
            className={cn(
              "flex flex-wrap items-start gap-3",
              showTopBackButton ? "justify-between" : "justify-end",
            )}
          >
            {showTopBackButton ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTopBackClick}
                className={BACK_BUTTON_CLASSNAME}
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </Button>
            ) : null}
            
          </div>
        )}
        {!isSessionWorkspaceMode ? (
          <TrialAdsSlot page="questoes" mode="immediate" />
        ) : null}


        <div>
          {isFinalizingView ? (
            finalizeStatus === "loading" ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3">
                <span
                  aria-label="Finalizando sessão"
                  className="inline-block h-10 w-10 animate-spin rounded-full border-[3px] border-slate-300 border-t-brand-blue"
                />
                <div className="text-small text-muted">Finalizando sessão...</div>
              </div>
            ) : (
              <div className="flex min-h-[420px] items-center justify-center">
                {finalizeStatus === "error" ? (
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
                          <Button type="button" onClick={() => void finishSession()}>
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
                          <h2 className="font-display text-[28px] leading-none text-text">Resultado da sessão</h2>
                          <p className="text-small text-muted">
                            Você respondeu {finalizeSummary?.total_questions ?? 0} questões nesta sessão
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

                        <Button
                          type="button"
                          onClick={handleOpenReviewFromFinalView}
                          className="h-11 w-full gap-2 !bg-none !bg-black text-base font-semibold !text-white hover:!bg-none hover:!bg-black/90"
                        >
                          <ListChecks className="h-4 w-4" />
                          Revisar erros
                        </Button>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={handleRetrySessionFromFinalView}
                            className="h-10 flex-1 gap-2 text-small text-muted hover:text-text"
                          >
                            <RefreshCcw className="mr-2 h-4 w-4" />
                            Refazer
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={handleGenerateReportFromFinalView}
                            className="h-10 flex-1 gap-2 text-small text-muted hover:text-text"
                          >
                            <BarChart3 className="mr-2 h-4 w-4" />
                            Gerar relatório
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )
          ) : (
            <div className="space-y-6">
              {!session ? (
                <div className="space-y-6">
                <div
                  className={cn(
                    "rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-4",
                    comboLoading && "relative overflow-hidden",
                  )}
                >
                  <div className="relative flex items-center justify-center gap-3">
                    <div className="text-xs font-semibold uppercase tracking-[0.28em] text-muted text-center">
                      MESA DE ESTUDOS
                    </div>
                    {comboLoading ? (
                      <span
                        aria-label="Carregando preferencias"
                        className="absolute right-0 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600"
                      />
                    ) : null}
                  </div>
                  {comboLoading ? (
                    <div className="mt-3 flex items-center gap-3 overflow-x-auto pb-2">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <div key={`combo-skeleton-${index}`} className="flex items-center gap-3">
                          <div className="flex flex-col items-center gap-2">
                            <div className="h-2 w-16 rounded-full bg-slate-200/80 animate-pulse" />
                            <div className="w-[120px] sm:w-[140px] aspect-[2/3] rounded-2xl border border-white/30 bg-slate-200/80 animate-pulse" />
                          </div>
                          {index < 2 ? (
                            <span className="text-sm font-semibold text-muted/40">+</span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : summaryItems.length ? (
                    <>
                      <div className="mt-3 flex items-center gap-3 overflow-x-auto pb-2">
                        {summaryItems.map((item, index) => (
                          <div key={item.id} className="flex items-center gap-3">
                            <div
                              className="combo-card flex flex-col items-center gap-2"
                              style={{ animationDelay: `${index * 80}ms` }}
                            >
                              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
                                {item.label}
                              </span>
                                <NetflixCard
                                  title={item.title}
                                  imageUrl={item.imageUrl ?? undefined}
                                  centerTitle={!item.imageUrl}
                                  muted={index < summaryItems.length - 1}
                                  size="sm"
                                  aspect="poster"
                                  onClick={() => goToStep(item.step)}
                                  backgroundClassName="bg-[linear-gradient(135deg,rgba(2,6,23,0.90),rgba(30,41,59,0.85))]"
                                  titleClassName="text-xs"
                                />
                            </div>
                            {index < summaryItems.length - 1 ? (
                              <span className="text-sm font-semibold text-muted/70">+</span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      <style jsx>{`
                        .combo-card {
                          animation: combo-in 320ms ease-out both;
                        }
                        @keyframes combo-in {
                          from {
                            opacity: 0;
                            transform: translateX(24px);
                          }
                          to {
                            opacity: 1;
                            transform: translateX(0);
                          }
                        }
                        @media (prefers-reduced-motion: reduce) {
                          .combo-card {
                            animation: none;
                          }
                        }
                      `}</style>
                    </>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-border bg-[color:var(--ds-surface)] px-4 py-10">
                      <div className="mx-auto flex max-w-md flex-col items-center text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[rgba(79,107,255,0.12)]">
                          <BookOpen className="h-5 w-5 text-brand-blue" />
                        </span>
                        <p className="mt-4 text-body text-muted">
                          Selecione uma profissão ou concurso para começar.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {currentStep !== sessionStep ? (
                  <div className="space-y-3">
                  <div className="text-label font-semibold uppercase tracking-[0.22em] text-muted">
                    Modo de busca
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => handleSearchModeChange("career")}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition",
                        searchMode === "career"
                          ? "border-brand-purple bg-[rgba(122,77,255,0.16)] shadow-[0_0_0_1px_rgba(122,77,255,0.4)]"
                          : "border-border bg-[color:var(--ds-surface-2)] hover:border-brand-purple/40",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                          searchMode === "career"
                            ? "bg-[rgba(122,77,255,0.28)] text-brand-purple"
                            : "bg-[rgba(79,107,255,0.14)] text-brand-blue",
                        )}
                      >
                        <Briefcase className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-body font-semibold text-text">Por profissão</span>
                        <span className="block text-small text-muted">Escolha a área primeiro</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSearchModeChange("contest")}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition",
                        searchMode === "contest"
                          ? "border-brand-purple bg-[rgba(122,77,255,0.16)] shadow-[0_0_0_1px_rgba(122,77,255,0.4)]"
                          : "border-border bg-[color:var(--ds-surface-2)] hover:border-brand-purple/40",
                      )}
                    >
                      {searchMode === "contest" ? (
                        <span className="absolute -top-2 right-3 rounded-full bg-brand-purple px-2 py-0.5 text-tiny font-semibold uppercase tracking-[0.12em] text-white">
                          Ativo
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                          searchMode === "contest"
                            ? "bg-[rgba(122,77,255,0.28)] text-brand-purple"
                            : "bg-[rgba(79,107,255,0.14)] text-brand-blue",
                        )}
                      >
                        <Landmark className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-body font-semibold text-text">Direto ao concurso</span>
                        <span className="block text-small text-muted">Pule para os concursos</span>
                      </span>
                    </button>
                  </div>
                  </div>
                ) : null}

                <div
                  className={cn(
                    "space-y-10 transition-opacity duration-300 ease-out",
                    isStepVisible ? "opacity-100" : "opacity-0 pointer-events-none",
                  )}
                >
                {searchMode === "career" && currentStep === 1 ? (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                          {`Etapa 1 de ${totalSteps}`}
                        </div>
                        <h2 className="mt-2 font-display text-2xl text-text">Escolha sua profissão</h2>
                        <p className="mt-1 text-sm text-muted">
                          {isSimulationMode
                            ? "Selecione a área para liberar concursos e matérias."
                            : "Selecione a área para liberar os concursos disponíveis."}
                        </p>
                      </div>
                      {selectedCareerName ? (
                        <div className="text-xs text-muted">
                          Selecionado: <span className="text-text font-semibold uppercase">{selectedCareerName}</span>
                        </div>
                      ) : null}
                    </div>

                    {careersError ? (
                      <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                        {careersError}
                      </div>
                    ) : null}

                    <div className="rounded-2xl border border-border bg-white/80 px-4 py-3 shadow-sm">
                      <input
                        value={careerSearch}
                        onChange={(event) => setCareerSearch(event.target.value)}
                        placeholder="Busque uma profissão"
                        className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                      />
                    </div>

                    {careersLoading ? (
                      <>
                        <div className="max-h-[840px] overflow-y-auto pr-1 md:hidden">
                          <div className="space-y-2">
                            {Array.from({ length: GRID_SKELETON_COUNT }).map((_, index) => (
                              <MobileSelectionRowSkeleton key={`career-row-skeleton-${index}`} />
                            ))}
                          </div>
                        </div>
                        <div className="hidden max-h-[840px] overflow-y-auto pr-2 md:block">
                          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-11">
                            {Array.from({ length: GRID_SKELETON_COUNT }).map((_, index) => (
                              <NetflixCardSkeleton key={`career-skeleton-${index}`} aspect="poster" stretch />
                            ))}
                          </div>
                        </div>
                      </>
                    ) : visibleCareers.length ? (
                      <>
                        <div className="max-h-[840px] overflow-y-auto pr-1 md:hidden">
                          <div className="space-y-2">
                            {visibleCareers.map((career) => (
                              <MobileSelectionRow
                                key={`career-row-${career.id}`}
                                title={career.name}
                                subtitle={career.isBlocked ? "Em breve" : "Profissão"}
                                imageUrl={resolveImageThumbUrl(career.imageUrl) || undefined}
                                selected={selectedCareerId === career.id}
                                locked={career.isBlocked}
                                lockedLabel="Em breve"
                                disabled={career.isBlocked}
                                onClick={() => handleSelectCareer(career.id)}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="hidden max-h-[840px] overflow-y-auto pr-2 md:block">
                          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-11">
                            {visibleCareers.map((career) => (
                              <NetflixCard
                                key={career.id}
                                title={career.name}
                                imageUrl={resolveImageThumbUrl(career.imageUrl) || undefined}
                                aspect="poster"
                                variant="onboarding"
                                selected={selectedCareerId === career.id}
                                locked={career.isBlocked}
                                lockedLabel="Em breve"
                                disabled={career.isBlocked}
                                onClick={() => handleSelectCareer(career.id)}
                                stretch
                              />
                            ))}
                          </div>
                        </div>
                        {hasCareerSearch && filteredCareers.length > visibleCareers.length ? (
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-xs text-muted">
                            Mostrando {visibleCareers.length} de {filteredCareers.length} profissões. Refine a busca para ver mais resultados.
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                        {hasCareerSearch ? "Nenhuma profissão encontrada para a busca." : "Nenhuma profissão encontrada."}
                      </div>
                    )}
                  </section>
                ) : null}

                {currentStep === contestStep ? (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                            {`Etapa ${contestStep} de ${totalSteps}`}
                          </div>
                          <h2 className="mt-2 font-display text-2xl text-text">Escolha o concurso</h2>
                          <p className="mt-1 text-sm text-muted">
                            {isSimulationMode
                              ? "Selecione o concurso para liberar as matérias."
                              : "Selecione o concurso e avance para configurar a sessão."}
                          </p>
                        </div>
                      </div>
                      {selectedContestName ? (
                        <div className="text-xs text-muted">
                          Selecionado: <span className="text-text font-semibold uppercase">{selectedContestName}</span>
                        </div>
                      ) : null}
                    </div>

                    {searchMode === "career" && !hasCareerSelection ? (
                      <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                        Escolha uma profissão para ver concursos.
                      </div>
                    ) : (
                      <>
                        {contestsError ? (
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                            {contestsError}
                          </div>
                        ) : null}
                        <div className="rounded-2xl border border-border bg-white/80 px-4 py-3 shadow-sm">
                          <input
                            value={contestSearch}
                            onChange={(event) => setContestSearch(event.target.value)}
                            placeholder="Busque um concurso"
                            className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                          />
                        </div>
                        {contestsError ? null : contestsLoading ? (
                          <>
                            <div className="max-h-[840px] overflow-y-auto pr-1 md:hidden">
                              <div className="space-y-2">
                                {Array.from({ length: GRID_SKELETON_COUNT }).map((_, index) => (
                                  <MobileSelectionRowSkeleton key={`contest-row-skeleton-${index}`} />
                                ))}
                              </div>
                            </div>
                            <div className="hidden max-h-[840px] overflow-y-auto pr-2 md:block">
                              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-11">
                                {Array.from({ length: GRID_SKELETON_COUNT }).map((_, index) => (
                                  <NetflixCardSkeleton key={`contest-skeleton-${index}`} aspect="poster" stretch />
                                ))}
                              </div>
                            </div>
                          </>
                        ) : contests.length ? (
                          <>
                            <div className="max-h-[840px] overflow-y-auto pr-1 md:hidden">
                              <div className="space-y-2">
                                {contests.map((contest) => (
                                  <MobileSelectionRow
                                    key={`contest-row-${contest.id}`}
                                    title={contest.name}
                                    subtitle="Concurso"
                                    imageUrl={resolveImageThumbUrl(contest.imageUrl) || undefined}
                                    selected={selectedContestId === contest.id}
                                    onClick={() => handleSelectContest(contest.id)}
                                  />
                                ))}
                              </div>
                            </div>
                            <div className="hidden max-h-[840px] overflow-y-auto pr-2 md:block">
                              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-11">
                                {contests.map((contest) => (
                                  <NetflixCard
                                    key={contest.id}
                                    title={contest.name}
                                    imageUrl={resolveImageThumbUrl(contest.imageUrl) || undefined}
                                    aspect="poster"
                                    variant="onboarding"
                                    selected={selectedContestId === contest.id}
                                    onClick={() => handleSelectContest(contest.id)}
                                    stretch
                                  />
                                ))}
                              </div>
                            </div>
                            {hasContestSearch && typeof contestsTotal === "number" && contestsTotal > contests.length ? (
                              <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-xs text-muted">
                                Mostrando {contests.length} de {contestsTotal} concursos. Refine a busca para ver mais resultados.
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                            {hasContestSearch
                              ? "Nenhum concurso encontrado para a busca."
                              : searchMode === "career"
                                ? "Nenhum concurso encontrado para esta profissão."
                                : "Nenhum concurso encontrado no momento."}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                ) : null}

                {isSimulationMode && currentStep === subjectStep ? (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-2">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                            {`Etapa ${subjectStep} de ${totalSteps}`}
                          </div>
                          <h2 className="mt-2 font-display text-2xl text-text">Escolha a matéria</h2>
                          <p className="mt-1 text-sm text-muted">
                            Escolha uma matéria para deixar o foco ainda mais preciso.
                          </p>
                        </div>
                      </div>
                      {selectedSubjectName ? (
                        <div className="text-xs text-muted">
                          Selecionado: <span className="text-text font-semibold uppercase">{selectedSubjectName}</span>
                        </div>
                      ) : null}
                    </div>

                    {!hasContestSelection ? (
                      <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                        Selecione um concurso para ver matérias.
                      </div>
                    ) : (
                      <>
                        {subjectsError ? (
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                            {subjectsError}
                          </div>
                        ) : null}
                        <div className="rounded-2xl border border-border bg-white/80 px-4 py-3 shadow-sm">
                          <input
                            value={subjectSearch}
                            onChange={(event) => setSubjectSearch(event.target.value)}
                            placeholder="Busque uma matéria"
                            className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                          />
                        </div>
                        {subjectsError ? null : subjectsLoading ? (
                          <div className="max-h-[840px] overflow-y-auto pr-1">
                            <div className="space-y-2">
                              {Array.from({ length: GRID_SKELETON_COUNT }).map((_, index) => (
                                <MobileSelectionRowSkeleton key={`subject-row-skeleton-${index}`} />
                              ))}
                            </div>
                          </div>
                        ) : subjectOptions.length ? (
                          <>
                            <div className="max-h-[840px] overflow-y-auto pr-1">
                              <div className="space-y-2">
                                <MobileSelectionRow
                                  key="subject-row-all"
                                  title="Todas as matérias"
                                  subtitle="Sem filtro"
                                  selected={subjectTouched && !selectedSubjectId}
                                  onClick={() => handleSelectSubject("all")}
                                />
                                {filteredSubjects.map((subject) => (
                                  <MobileSelectionRow
                                    key={subject.id}
                                    title={subject.name}
                                    subtitle="Matéria"
                                    selected={selectedSubjectId === subject.id}
                                    onClick={() => handleSelectSubject(subject.id)}
                                  />
                                ))}
                              </div>
                            </div>
                            {filteredSubjects.length === 0 && debouncedSubjectSearch.trim().length > 0 ? (
                              <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-center text-small text-muted">
                                Nenhuma matéria encontrada para a busca.
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                            Nenhuma matéria encontrada para este concurso.
                          </div>
                        )}
                      </>
                    )}
                  </section>
                ) : null}

                {currentStep === sessionStep ? (
                  <section id="session-setup" className="space-y-6">
                    <div className="space-y-2">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                          {`Etapa ${sessionStep} de ${totalSteps}`}
                        </div>
                        <h2 className="mt-2 font-display text-2xl text-text">Defina a sessão</h2>
                        <p className="mt-1 text-sm text-muted">
                          {isSimulationMode
                            ? "Escolha o tempo e a quantidade de questões antes de dar play."
                            : "Escolha o tempo. A quantidade usa automaticamente o total disponível do concurso."}
                        </p>
                      </div>
                    </div>

                    {!hasContestSelection ? (
                      <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small text-muted">
                        Selecione um concurso para configurar a sessão.
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-2xl border border-border bg-[color:var(--ds-surface)] shadow-sm">
                        {!isSimulationMode ? (
                          <div className="border-b border-border px-6 py-5">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                              <ListChecks className="h-4 w-4 text-muted" />
                              Modo Questão
                            </div>
                            <p className="mt-2 text-sm text-muted">
                              A sessão vai carregar automaticamente todas as questões do concurso selecionado.
                            </p>
                          </div>
                        ) : (
                          <div className="border-b border-border px-6 py-5">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-muted">
                              <Trophy className="h-4 w-4 text-muted" />
                              Simulado
                            </div>
                          </div>
                        )}

                        <div className="grid items-stretch gap-4 px-4 py-5 md:px-6 md:py-6 lg:grid-cols-2">
                          <div className="flex h-full flex-col rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4 shadow-sm sm:p-5">
                            <div className="flex items-center justify-center gap-2 text-label font-semibold uppercase tracking-[0.22em] text-muted text-center">
                              <Clock className="h-4 w-4" />
                              Tempo
                            </div>
                            <div className="mt-3 text-center text-h4 font-semibold text-text">
                              {configuredDurationMin ? `${configuredDurationMin} min` : "-- min"}
                            </div>
                            <p className="mt-1 text-center text-small text-muted">
                              Escolha o tempo total da sessão.
                            </p>

                            <div className="mt-auto pt-4 flex items-center justify-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!configuredDurationMin) return
                                  const index = timeOptions.indexOf(configuredDurationMin)
                                  if (index <= 0) return
                                  handleSelectTime(timeOptions[index - 1])
                                }}
                                disabled={!configuredDurationMin || timeOptions.indexOf(configuredDurationMin) <= 0}
                                className={cn(
                                  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-[color:var(--ds-surface)] text-text shadow-sm transition hover:bg-[color:var(--ds-surface-2)]",
                                  "disabled:cursor-not-allowed disabled:opacity-40",
                                )}
                                aria-label="Diminuir tempo"
                              >
                                <Minus className="h-4 w-4" />
                              </button>

                              <span className="text-small font-semibold uppercase tracking-[0.18em] text-muted">
                                Ajustar
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  const index = configuredDurationMin ? timeOptions.indexOf(configuredDurationMin) : -1
                                  const defaultValue = timeOptions.includes(20) ? 20 : timeOptions[0]
                                  if (index === -1) {
                                    handleSelectTime(defaultValue)
                                    return
                                  }
                                  if (index >= timeOptions.length - 1) return
                                  handleSelectTime(timeOptions[index + 1])
                                }}
                                disabled={
                                  configuredDurationMin
                                    ? timeOptions.indexOf(configuredDurationMin) >= timeOptions.length - 1
                                    : false
                                }
                                className={cn(
                                  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-[color:var(--ds-surface)] text-text shadow-sm transition hover:bg-[color:var(--ds-surface-2)]",
                                  "disabled:cursor-not-allowed disabled:opacity-40",
                                )}
                                aria-label="Aumentar tempo"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="flex h-full flex-col rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4 shadow-sm sm:p-5">
                            <div className="flex items-center justify-center gap-2 text-label font-semibold uppercase tracking-[0.22em] text-muted text-center">
                              <ListChecks className="h-4 w-4" />
                              Quantidade de questões
                            </div>
                            <div className="mt-3 text-center text-h4 font-semibold text-text">
                              {isSimulationMode
                                ? simulationQuestionTotalLoading
                                  ? "Calculando..."
                                  : simulationQuestionTotalError
                                    ? "Falha ao calcular"
                                    : `${effectiveQuestionCount} questões`
                                : contestQuestionTotalLoading
                                  ? "Calculando..."
                                  : contestQuestionTotalError
                                    ? "Falha ao calcular"
                                    : `${effectiveQuestionCount} questões`}
                            </div>
                            {isSimulationMode ? (
                              <p className="mt-1 text-center text-small text-muted">
                                {simulationQuestionTotalError
                                  ? "Não foi possível carregar o total de questões. Tente trocar os filtros."
                                  : simulationQuestionTotalLoading
                                    ? "Carregando a quantidade disponível para este simulado."
                                    : "Escolha quantas questões responder nesta sessão."}
                              </p>
                            ) : contestQuestionTotalError ? (
                              <p className="mt-1 text-center text-small text-muted">
                                Não foi possível carregar o total de questões. Tente trocar o concurso.
                              </p>
                            ) : (
                              <div className="mt-1 h-5" aria-hidden="true" />
                            )}

                            {isSimulationMode ? (
                              <div className="mt-auto pt-4 flex items-center justify-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!configuredQuestionCount) return
                                    handleSelectQuestionCount(configuredQuestionCount - QUESTION_COUNT_STEP)
                                  }}
                                  disabled={
                                    !configuredQuestionCount || configuredQuestionCount <= simulationQuestionCountLowerBound
                                  }
                                  className={cn(
                                    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-[color:var(--ds-surface)] text-text shadow-sm transition hover:bg-[color:var(--ds-surface-2)]",
                                    "disabled:cursor-not-allowed disabled:opacity-40",
                                  )}
                                  aria-label="Diminuir quantidade de questões"
                                >
                                  <Minus className="h-4 w-4" />
                                </button>

                                <span className="text-small font-semibold uppercase tracking-[0.18em] text-muted">
                                  Ajustar
                                </span>

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!configuredQuestionCount) {
                                      handleSelectQuestionCount(simulationQuestionCountLowerBound)
                                      return
                                    }
                                    handleSelectQuestionCount(configuredQuestionCount + QUESTION_COUNT_STEP)
                                  }}
                                  disabled={
                                    configuredQuestionCount ? configuredQuestionCount >= simulationQuestionCountMax : false
                                  }
                                  className={cn(
                                    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-[color:var(--ds-surface)] text-text shadow-sm transition hover:bg-[color:var(--ds-surface-2)]",
                                    "disabled:cursor-not-allowed disabled:opacity-40",
                                  )}
                                  aria-label="Aumentar quantidade de questões"
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="mt-auto pt-4" aria-hidden="true">
                                <div className="h-11" />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {hasContestSelection ? (
                      <div className="relative z-[1] rounded-2xl border border-border bg-white/80 px-5 py-4 shadow-sm">
                        <Button
                          onClick={() => void startSession()}
                          disabled={!canPlay}
                          className="relative z-[1] h-11 w-full pointer-events-auto bg-[linear-gradient(135deg,#079E6E_0%,#24D19B_100%)] text-white shadow-md"
                        >
                          <Play className="h-4 w-4" />
                          Iniciar sessão
                        </Button>
                      </div>
                    ) : null}
                  </section>
                ) : null}
                </div>
                </div>
              ) : (
                <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 pt-1 md:min-h-[calc(100dvh-310px)] md:justify-center">
                  {(activeContestImage || activeContestTitle) ? (
                    <div className="flex w-full justify-center">
                      <div className="mx-auto inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-[color:var(--ds-surface)]/80 px-2.5 py-2">
                        {activeContestImage ? (
                          <img
                            src={activeContestImage}
                            alt={
                              question?.contest?.title
                                ? `Imagem do concurso ${question.contest.title}`
                                : selectedContestName
                                  ? `Imagem do concurso ${selectedContestName}`
                                  : "Imagem do concurso"
                            }
                            loading="lazy"
                            className="h-12 w-9 rounded-md border border-border object-cover"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Concurso</p>
                          <p
                            className="max-w-[210px] truncate text-small font-semibold text-text sm:max-w-[280px]"
                            title={activeContestTitle ?? "Concurso selecionado"}
                          >
                            {activeContestTitle ?? "Concurso selecionado"}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <SessionQuestionCard
                    questionNumber={position ?? 1}
                    totalQuestions={session.question_count}
                    question={
                      question
                        ? {
                            id: question.id,
                            text: question.text,
                            image_url: question.image_url ?? null,
                            type: question.type,
                            answer_format: question.answer_format ?? null,
                            sequence_length: question.sequence_length ?? null,
                            options: question.options,
                            subject: question.subject ?? null,
                            contest: question.contest ?? null,
                            is_ai_generated: question.is_ai_generated ?? null,
                          }
                        : null
                    }
                    selectedOptionId={selectedOptionId}
                    onSelectOption={setSelectedOptionId}
                    attempt={attempt}
                    timeLeftLabel={toSecondsLabel(timeLeftSec)}
                    showSubject={isSimulationMode}
                    onCreateNote={handleCreateNoteFromQuestion}
                    onToggleFavorite={handleToggleFavoriteQuestion}
                    isFavorited={isCurrentQuestionFavorite}
                  />

                  <div className="w-full pt-1">
                    <div className="relative inline-flex" ref={bugPopoverRef}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 px-0 text-xs text-muted hover:text-text"
                        onClick={handleToggleBugPopover}
                        disabled={!question || isSubmittingBugReport}
                      >
                        <Bug className="h-3.5 w-3.5" />
                        Relatar bug da questão
                      </Button>
                      {isBugPopoverOpen ? (
                        <div
                          className={cn(
                            "absolute left-0 z-[1300] w-[min(92vw,380px)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4 shadow-[0_20px_40px_rgba(15,23,42,0.2)] backdrop-blur-sm dark:bg-[#1e1248] dark:backdrop-blur-none",
                            bugPopoverPlacement === "top" ? "bottom-[calc(100%+10px)]" : "top-[calc(100%+10px)]",
                          )}
                          style={{ maxHeight: `${bugPopoverMaxHeight}px` }}
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-[linear-gradient(145deg,rgba(148,163,184,0.18),rgba(148,163,184,0.08),transparent_72%)] dark:hidden"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,rgba(148,163,184,0.9),rgba(148,163,184,0.2))]"
                          />
                          <div className="relative z-[1]">
                          {bugReportStep === 1 ? (
                            <>
                              <div className="text-small font-semibold text-text">Relatar bug da questão</div>
                              <p className="mt-1 text-xs text-muted">
                                Passo 1 de 2: selecione o tipo de problema.
                              </p>
                              <div className="mt-3 space-y-2">
                                {QUESTION_BUG_CATEGORIES.map((option) => {
                                  const isSelected = selectedBugCategoryId === option.id
                                  const visual = getBugCategoryVisual(option.id)
                                  const OptionIcon = visual.Icon
                                  return (
                                    <button
                                      key={`bug-option-${option.id}`}
                                      type="button"
                                      onClick={() => {
                                        if (isSubmittingBugReport) return
                                        setSelectedBugCategoryId(option.id)
                                        setBugReportError(null)
                                        setBugReportStep(2)
                                      }}
                                      className={cn(
                                        "w-full rounded-xl border px-3 py-2 text-left transition",
                                        isSelected
                                          ? visual.selectedClassName
                                          : "border-border bg-[color:var(--ds-surface)] hover:border-slate-400/55 hover:bg-[color:var(--ds-surface-2)]",
                                      )}
                                    >
                                      <div className="flex items-start gap-3">
                                        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface)]">
                                          <OptionIcon className={cn("h-4 w-4", visual.iconClassName)} />
                                        </span>
                                        <div>
                                          <div className="text-small font-semibold text-text">{option.label}</div>
                                          <div className="mt-1 text-xs text-muted">{option.hint}</div>
                                        </div>
                                      </div>
                                    </button>
                                  )
                                })}
                              </div>
                              {bugReportError ? (
                                <div className="mt-3 rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-xs text-[color:var(--danger-color)]">
                                  {bugReportError}
                                </div>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <div className="text-small font-semibold text-text">Descreva o problema</div>
                              <p className="mt-1 text-xs text-muted">
                                Passo 2 de 2: explique o que esta errado para a equipe corrigir.
                              </p>
                              <div className="mt-3 inline-flex rounded-full border border-brand-blue/30 bg-brand-blue/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-blue">
                                {selectedBugCategory?.label ?? "Categoria"}
                              </div>
                              <Textarea
                                value={bugDescription}
                                onChange={(event) => setBugDescription(event.target.value)}
                                placeholder="Descreva o bug em detalhes (ex: alternativa correta, ponto do enunciado, comportamento esperado)."
                                rows={5}
                                maxLength={1500}
                                className="mt-3 resize-none border-brand-blue/25 bg-[color:var(--ds-surface-2)]"
                              />
                              <div className="mt-1 text-[11px] text-muted">Minimo de 10 caracteres.</div>
                              {bugReportError ? (
                                <div className="mt-3 rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-xs text-[color:var(--danger-color)]">
                                  {bugReportError}
                                </div>
                              ) : null}
                              <div className="mt-4 flex justify-between gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  className="h-9 px-3"
                                  onClick={() => {
                                    if (isSubmittingBugReport) return
                                    setBugReportStep(1)
                                    setBugReportError(null)
                                  }}
                                  disabled={isSubmittingBugReport}
                                >
                                  Voltar
                                </Button>
                                <Button
                                  type="button"
                                  className="h-9 px-3"
                                  onClick={() => void handleSubmitBugReport()}
                                  disabled={isSubmittingBugReport}
                                >
                                  {isSubmittingBugReport ? "Enviando..." : "Enviar chamado"}
                                </Button>
                              </div>
                            </>
                          )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {!session ? (
                <>
                  {renderError()}
                  {lastSummary ? (
                    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                      {lastSummary}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          )}
        </div>
        {!isSessionWorkspaceMode ? (
          <TrialAdsSlot page="questoes" mode="engagement" />
        ) : null}
      </main>

      {isSessionWorkspaceMode ? (
        <div
          data-qs-stop-pill="true"
          className="pointer-events-none fixed left-4 top-[calc(var(--app-header-height)+10px)] z-[1250] sm:left-6"
        >
          <div className="pointer-events-auto flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void stopSession("STOP")}
              aria-label="Parar sessão"
              title="Parar sessão"
              disabled={isBusy || session?.status !== "active" || isQuestionsAccessBlocked}
              className={cn(
                "h-11 w-11 rounded-full border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)] shadow-sm backdrop-blur-sm",
                "hover:border-[color:var(--color-danger-text)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55",
              )}
            >
              {isBusy ? (
                <Loader2 className="h-5 w-5 animate-spin text-[color:var(--color-danger-text)]" />
              ) : (
                <StopCircle className="h-5 w-5 stroke-[2.25] text-[color:var(--color-danger-text)]" />
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleToggleAnswerSound}
              aria-label={isAnswerSoundEnabled ? "Silenciar som de resposta" : "Ativar som de resposta"}
              title={isAnswerSoundEnabled ? "Som ligado" : "Som mudo"}
              className={cn(
                "h-11 w-11 rounded-full border-border bg-[color:var(--ds-surface)] text-muted shadow-sm backdrop-blur-sm",
                "hover:border-brand-blue/35 hover:text-text",
                isAnswerSoundEnabled &&
                  "border-brand-blue/40 bg-[rgba(79,107,255,0.12)] text-[color:var(--brand-blue)]",
              )}
            >
              {isAnswerSoundEnabled ? (
                <Volume2 className="h-5 w-5 stroke-[2.25]" />
              ) : (
                <VolumeX className="h-5 w-5 stroke-[2.25]" />
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {isSessionWorkspaceMode ? (
        <footer
          data-qs-action-bar="true"
          className="fixed inset-x-0 bottom-0 z-[1250] border-t border-border bg-[color:var(--ds-surface)]/95 px-4 pt-3 pb-[max(10px,env(safe-area-inset-bottom))] backdrop-blur-sm"
        >
          <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-2">
            {pendingAnswerSyncError ? (
              <div className="text-center text-[11px] text-[color:var(--color-danger-text)]">
                {pendingAnswerSyncError}
                {answerRetryCount > 0 ? ` (${answerRetryCount} tentativas)` : ""}
              </div>
            ) : null}
            <Button
              type="button"
              onClick={triggerSessionPrimaryAction}
              disabled={isSessionPrimaryActionDisabled}
              className="h-10 gap-2 !bg-black px-8 !text-white hover:!bg-black/90"
            >
              {!attempt ? <CheckCircle2 className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              {!attempt
                ? isBusy
                  ? "Confirmando..."
                  : "Confirmar"
                : shouldAdvanceToNextQuestion
                  ? isBusy
                    ? "Carregando..."
                    : "Próxima"
                  : isBusy
                    ? "Finalizando..."
                    : "Finalizar"}
            </Button>
          </div>
        </footer>
      ) : null}

      <QuestionNoteDialog
        open={isQuestionNoteDialogOpen}
        onClose={handleCloseQuestionNoteDialog}
        onCreate={(draft) => {
          void handleCreateQuestionNote(draft)
        }}
        creating={isCreatingQuestionNote}
        error={questionNoteError}
        titlePrefill={noteTitlePrefill}
        description={noteDescription}
      />


      {isStartLoaderOpen ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" aria-hidden="true" />
          <Card className="relative w-full max-w-md border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-brand-gradient" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(79,107,255,0.12)] flex items-center justify-center shrink-0">
                  <BookOpen className="w-6 h-6 text-brand-blue" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Carregando</div>
                  <div className="mt-1 text-small text-muted">Preparando sua sessão de questões.</div>
                  <div className="mt-4">
                    <Progress value={startLoaderProgress} />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {isStopLoaderOpen ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={handleCloseStopLoader}
          />
          <Card className="relative w-full max-w-md border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div
              className={`h-1 ${
                stopLoaderStatus === "success"
                  ? "bg-[linear-gradient(90deg,rgba(16,185,129,1),rgba(34,197,94,1))]"
                  : "bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))]"
              }`}
            />
            <CardContent className="p-6">
              {stopLoaderStatus === "loading" ? (
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[rgba(239,68,68,0.12)] flex items-center justify-center shrink-0">
                    <Frown className="w-6 h-6 text-[rgba(185,28,28,1)]" />
                  </div>
                  <div className="flex-1">
                    <div className="font-display text-h6 text-text">Finalizando...</div>
                    <div className="mt-1 text-small text-muted">Lançando métricas e encerrando sua sessão.</div>
                    <div className="mt-4">
                      <Progress value={stopLoaderProgress} />
                    </div>
                  </div>
                </div>
              ) : stopLoaderStatus === "success" ? (
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                  </div>
                  <div className="flex-1">
                    <div className="font-display text-h6 text-text">Métricas lançadas</div>
                    <div className="mt-1 text-small text-muted">
                      {stopLoaderSession
                        ? `Respondidas: ${stopLoaderSession.answered}/${stopLoaderSession.total}.`
                        : "Sessão finalizada com sucesso."}
                    </div>
                    <div className="mt-4">
                      <Progress value={100} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[rgba(239,68,68,0.12)] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6 text-[rgba(185,28,28,1)]" />
                  </div>
                  <div className="flex-1">
                    <div className="font-display text-h6 text-text">Falha ao finalizar</div>
                    <div className="mt-1 text-small text-muted">{stopLoaderError ?? "Não foi possível finalizar sua sessão."}</div>
                    <div className="mt-4 flex flex-wrap gap-3 justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        className="text-muted hover:text-text"
                        onClick={handleCloseStopLoader}
                      >
                        Fechar
                      </Button>
                      <Button type="button" onClick={() => void handleConfirmLeave()}>
                        Tentar novamente
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {quotaLimitModal}

      {isLeaveModalOpen ? (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={handleCancelLeave}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))]" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(239,68,68,0.12)] flex items-center justify-center shrink-0">
                  <Frown className="w-6 h-6 text-[rgba(185,28,28,1)]" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Sair agora?</div>
                  <div className="mt-1 text-small text-muted">
                    Se você sair da sessão atual, as questões não respondidas serão contabilizadas como erradas.
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="text-muted hover:text-text"
                      onClick={handleCancelLeave}
                      disabled={isBusy}
                    >
                      Continuar
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void handleConfirmLeave()}
                      disabled={isBusy}
                      className="!bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))] text-white shadow-md"
                    >
                      Sair e finalizar
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {isFinishModalOpen ? (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => {
              setIsFinishModalOpen(false)
              setFinishModalSummary(null)
            }}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(16,185,129,1),rgba(34,197,94,1))]" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Sessão finalizada</div>
                  <div className="mt-1 text-small text-muted">
                    {finishModalSummary
                      ? `Acertos: ${finishModalSummary.total_correct}. Erros: ${finishModalSummary.total_wrong}.`
                      : "Sua sessão foi finalizada com sucesso."}
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Button
                      type="button"
                      onClick={() => {
                        setIsFinishModalOpen(false)
                        setFinishModalSummary(null)
                      }}
                    >
                      Fechar
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {isTimeoutModalOpen ? (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={handleCloseTimeoutModal}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(245,158,11,1),rgba(249,115,22,1))]" />
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(245,158,11,0.14)] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[rgba(180,83,9,1)]" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Tempo acabou</div>
                  {timeoutStatus === "loading" ? (
                    <div className="mt-1 text-small text-muted">
                      Tempo acabou. Estamos contabilizando suas estatísticas.
                    </div>
                  ) : timeoutStatus === "error" ? (
                    <div className="mt-1 text-small text-[rgba(185,28,28,1)]">
                      {timeoutError ?? "Falha ao finalizar sessão."}
                    </div>
                  ) : (
                    <div className="mt-1 text-small text-muted">
                      {timeoutInfo
                        ? `Você respondeu ${timeoutInfo.answered}/${timeoutInfo.total}. As ${timeoutInfo.unanswered} restantes foram contabilizadas como erradas.`
                        : "Sua sessão foi encerrada por tempo."}
                    </div>
                  )}
                  {timeoutStatus === "success" && timeoutSummary ? (
                    <div className="mt-2 text-small text-muted">
                      {`Acertos: ${timeoutSummary.total_correct}. Erros: ${timeoutSummary.total_wrong}.`}
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-3 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="text-muted hover:text-text"
                      onClick={handleCloseTimeoutModal}
                      disabled={timeoutStatus === "loading"}
                    >
                      Fechar
                    </Button>
                    {timeoutStatus === "error" ? (
                      <Button type="button" onClick={() => void finalizeTimeout()}>
                        Tentar novamente
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => window.location.assign("/progresso")}
                        disabled={timeoutStatus === "loading"}
                      >
                        Ver progresso
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
