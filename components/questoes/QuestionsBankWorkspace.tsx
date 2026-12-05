"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/cn"
import { SPLIT_QUESTION_BANKS } from "@/lib/features"
import { QuestionOriginBadge } from "@/components/questoes/QuestionOriginBadge"
import { ApiError, apiFetch } from "@/lib/http"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Filter,
  Lightbulb,
  Loader2,
  MessageCircle,
  Search,
  Zap,
  Trophy,
  X,
  XCircle,
} from "lucide-react"

type QuestionsBankWorkspaceProps = {
  onEnterQuestionsMode?: () => void
  onEnterSimulationMode?: () => void
}

type ContestPickerResponse = {
  data?: Array<{
    id: string
    name?: string | null
    image_url?: string | null
    imageUrl?: string | null
  }>
  pagination?: {
    total?: number
  }
}

type ExamBoardsResponse = {
  exam_boards?: Array<{ id: string; name: string }>
  data?: Array<{ id: string; name: string }>
  has_more?: boolean
  total?: number
  page?: number
  page_size?: number
}

type SubjectsResponse = {
  subjects?: Array<{ id: string; name: string }>
  data?: Array<{ id: string; name: string }>
  has_more?: boolean
  total?: number
  page?: number
  page_size?: number
}

type UserQuestionStatus = "not_answered" | "answered" | "correct" | "incorrect"

type QuestionOption = {
  id: string
  label: string
  text?: string | null
  image_url?: string | null
}

type QuestionListItem = {
  id: string
  text: string
  image_url?: string | null
  explanation?: string | null
  explanation_image_url?: string | null
  correct_option_id?: string | null
  difficulty?: string | null
  is_ai_generated?: boolean | null
  exam_board?: { id: string; name: string } | null
  contest?: { id: string; title?: string | null; name?: string | null; image_url?: string | null } | null
  contest_title?: string | null
  contest_name?: string | null
  subject?: { id: string; name: string } | null
  options?: QuestionOption[]
  reference_year?: number | null
  user_status?: UserQuestionStatus
  is_favorite?: boolean
  stats?: {
    correct_count?: number
    incorrect_count?: number
    total_count?: number
  }
}

type QuestionsListResponse = {
  data?: QuestionListItem[]
  pagination?: {
    page?: number
    total?: number
    total_pages?: number
  }
}

type BankAttemptResponse = {
  attempt_id?: string
  is_correct?: boolean
  correct_option_id?: string | null
  explanation?: string | null
  explanation_image_url?: string | null
}

type DifficultyFilter = "easy" | "medium" | "hard"
type FilterSectionKey = "exam_board" | "subject" | "difficulty"
type QuestionsQuickFilter = "all" | "recent" | "oldest" | "answered" | "not_answered" | "favorite"

type ExpandedState = {
  selectedOptionId: string | null
  attempt: BankAttemptResponse | null
  revealAnswer: boolean
  submitting: boolean
  error: string | null
}

const CONTESTS_PAGE_SIZE = 24
const QUESTIONS_PAGE_SIZE = 8
const FILTER_OPTIONS_PAGE_SIZE = 10
const FILTERS_SCROLL_THRESHOLD_PX = 24
const FILTER_OPEN_STATE_STORAGE_KEY = "questions_bank_filters_open_state_v1"
const DEFAULT_FILTER_OPEN_STATE: Record<FilterSectionKey, boolean> = {
  exam_board: true,
  subject: false,
  difficulty: false,
}

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyFilter; label: string }> = [
  { value: "easy", label: "Fácil" },
  { value: "medium", label: "Médio" },
  { value: "hard", label: "Difícil" },
]

const QUESTIONS_QUICK_FILTER_OPTIONS: Array<{ value: QuestionsQuickFilter; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "recent", label: "Mais recentes" },
  { value: "oldest", label: "Mais antigas" },
  { value: "answered", label: "Respondidas" },
  { value: "not_answered", label: "Não respondidas" },
  { value: "favorite", label: "Favoritas" },
]

const useDebouncedValue = (value: string, delayMs = 350) => {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebounced(value)
    }, delayMs)

    return () => window.clearTimeout(timeout)
  }, [value, delayMs])

  return debounced
}

const toInt = (value: unknown): number => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.floor(parsed))
}

const defaultExpandedState = (): ExpandedState => ({
  selectedOptionId: null,
  attempt: null,
  revealAnswer: false,
  submitting: false,
  error: null,
})

const isUserStatus = (value: unknown): value is UserQuestionStatus =>
  value === "answered" || value === "not_answered" || value === "correct" || value === "incorrect"

const difficultyMeta = (value?: string | null) => {
  const normalized = (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_")

  if (normalized === "easy" || normalized === "facil") {
    return {
      label: "Fácil",
      className: "border-emerald-300 bg-emerald-50 text-emerald-700",
    }
  }
  if (normalized === "medium" || normalized === "medio") {
    return {
      label: "Médio",
      className: "border-amber-300 bg-amber-50 text-amber-700",
    }
  }
  if (
    normalized === "hard" ||
    normalized === "dificil" ||
    normalized === "very_hard" ||
    normalized === "muito_dificil"
  ) {
    return {
      label: normalized === "very_hard" || normalized === "muito_dificil" ? "Muito difícil" : "Difícil",
      className: "border-rose-300 bg-rose-50 text-rose-700",
    }
  }

  return {
    label: "Nível não informado",
    className: "border-border bg-[color:var(--ds-surface-2)] text-muted",
  }
}

const statusBadge = (status?: UserQuestionStatus) => {
  if (status === "correct") {
    return {
      label: "Acertada",
      icon: "check" as const,
      className: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300",
    }
  }
  if (status === "incorrect") {
    return {
      label: "Errada",
      icon: "x" as const,
      className: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-300",
    }
  }
  if (status === "answered") {
    return {
      label: "Respondida",
      icon: "check" as const,
      className: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/60 dark:bg-sky-500/15 dark:text-sky-300",
    }
  }
  return { label: "Não respondida", icon: null, className: "border-border bg-[color:var(--ds-surface-2)] text-muted" }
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

const resolveContestNameFromQuestion = (question: QuestionListItem) =>
  normalizeContestName(
    question.contest?.title ?? question.contest?.name ?? question.contest_title ?? question.contest_name ?? null,
  )

const normalizeQuestionOptions = (value: unknown): QuestionOption[] => {
  if (!Array.isArray(value)) return []
  return value
    .map((option) => ({
      id: typeof option?.id === "string" ? option.id : "",
      label: typeof option?.label === "string" ? option.label : "",
      text: typeof option?.text === "string" ? option.text : null,
      image_url: typeof option?.image_url === "string" ? option.image_url : null,
    }))
    .filter((option) => option.id.length > 0 && option.label.length > 0)
}

const toggleFromList = <T extends string>(list: T[], value: T) => {
  if (list.includes(value)) {
    return list.filter((item) => item !== value)
  }
  return [...list, value]
}

const normalizeAlphabeticalKey = (value: string): string => {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
  const withoutLeadingNoise = normalized.replace(/^[^A-Z]+/, "")
  return withoutLeadingNoise.length > 0 ? withoutLeadingNoise : normalized
}

const sortByNameAsc = <T extends { name: string }>(items: T[]): T[] =>
  [...items].sort((a, b) => {
    const keyA = normalizeAlphabeticalKey(a.name)
    const keyB = normalizeAlphabeticalKey(b.name)
    const byKey = keyA.localeCompare(keyB, "pt-BR", { sensitivity: "base", numeric: true })
    if (byKey !== 0) return byKey
    return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true })
  })

export function QuestionsBankWorkspace({ onEnterQuestionsMode, onEnterSimulationMode }: QuestionsBankWorkspaceProps) {
  const [contestSearch, setContestSearch] = useState("")
  const debouncedContestSearch = useDebouncedValue(contestSearch, 350)
  const [contests, setContests] = useState<Array<{ id: string; name: string; imageUrl: string | null }>>([])
  const [contestsLoading, setContestsLoading] = useState(false)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [contestsTotal, setContestsTotal] = useState(0)
  const [brokenContestImages, setBrokenContestImages] = useState<Record<string, boolean>>({})
  const [brokenQuestionContestImages, setBrokenQuestionContestImages] = useState<Record<string, boolean>>({})
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null)
  const [hasLoadedContestsOnce, setHasLoadedContestsOnce] = useState(false)
  const contestCarouselRef = useRef<HTMLDivElement | null>(null)
  const allContestsButtonRef = useRef<HTMLButtonElement | null>(null)
  const contestButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const skipContestAutoTargetRef = useRef(false)
  const examBoardsLoadMoreLockRef = useRef(false)
  const subjectsLoadMoreLockRef = useRef(false)
  const questionsBankSectionRef = useRef<HTMLElement | null>(null)
  const [contestCanScrollLeft, setContestCanScrollLeft] = useState(false)
  const [contestCanScrollRight, setContestCanScrollRight] = useState(false)

  const [questionSearch, setQuestionSearch] = useState("")
  const debouncedQuestionSearch = useDebouncedValue(questionSearch, 320)
  const [selectedDifficulties, setSelectedDifficulties] = useState<DifficultyFilter[]>([])
  const [selectedExamBoardIds, setSelectedExamBoardIds] = useState<string[]>([])
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  const [questionsQuickFilter, setQuestionsQuickFilter] = useState<QuestionsQuickFilter>("all")
  const [questionPage, setQuestionPage] = useState(1)
  const [questions, setQuestions] = useState<QuestionListItem[]>([])
  const [questionsLoading, setQuestionsLoading] = useState(false)
  const [questionsError, setQuestionsError] = useState<string | null>(null)
  const [questionsTotal, setQuestionsTotal] = useState(0)
  const [questionsTotalPages, setQuestionsTotalPages] = useState(0)

  const [examBoards, setExamBoards] = useState<Array<{ id: string; name: string }>>([])
  const [examBoardSearch, setExamBoardSearch] = useState("")
  const debouncedExamBoardSearch = useDebouncedValue(examBoardSearch, 350)
  const [examBoardsLoading, setExamBoardsLoading] = useState(true)
  const [examBoardsLoadingMore, setExamBoardsLoadingMore] = useState(false)
  const [examBoardsError, setExamBoardsError] = useState<string | null>(null)
  const [examBoardsPage, setExamBoardsPage] = useState(1)
  const [examBoardsHasMore, setExamBoardsHasMore] = useState(true)

  const [subjects, setSubjects] = useState<Array<{ id: string; name: string }>>([])
  const [subjectSearch, setSubjectSearch] = useState("")
  const debouncedSubjectSearch = useDebouncedValue(subjectSearch, 350)
  const [subjectsLoading, setSubjectsLoading] = useState(false)
  const [subjectsLoadingMore, setSubjectsLoadingMore] = useState(false)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [subjectsPage, setSubjectsPage] = useState(1)
  const [subjectsHasMore, setSubjectsHasMore] = useState(true)
  const [isFilterOpen, setIsFilterOpen] = useState<Record<FilterSectionKey, boolean>>(DEFAULT_FILTER_OPEN_STATE)
  const [isFilterOpenHydrated, setIsFilterOpenHydrated] = useState(false)

  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null)
  const [expandedStateByQuestionId, setExpandedStateByQuestionId] = useState<Record<string, ExpandedState>>({})
  const [favoriteUpdatingByQuestionId, setFavoriteUpdatingByQuestionId] = useState<Record<string, boolean>>({})
  const hasActiveQuestionFilters =
    selectedExamBoardIds.length > 0 ||
    selectedSubjectIds.length > 0 ||
    selectedDifficulties.length > 0

  const examBoardFilterKey = useMemo(() => [...selectedExamBoardIds].sort().join(","), [selectedExamBoardIds])
  const subjectFilterKey = useMemo(() => [...selectedSubjectIds].sort().join(","), [selectedSubjectIds])
  const difficultyFilterKey = useMemo(() => [...selectedDifficulties].sort().join(","), [selectedDifficulties])
  const orderedContests = useMemo(() => {
    if (!selectedContestId) return contests
    const selectedIndex = contests.findIndex((contest) => contest.id === selectedContestId)
    if (selectedIndex <= 0) return contests
    const selectedContest = contests[selectedIndex]
    return [selectedContest, ...contests.slice(0, selectedIndex), ...contests.slice(selectedIndex + 1)]
  }, [contests, selectedContestId])
  const isInitialContestsLoading = contestsLoading && !hasLoadedContestsOnce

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

  const handleContestCarouselScroll = () => {
    updateContestCarouselState()
  }

  const scrollContestsBy = (direction: "left" | "right") => {
    const element = contestCarouselRef.current
    if (!element) return
    const amount = Math.max(240, Math.floor(element.clientWidth * 0.72))
    element.scrollBy({
      left: direction === "right" ? amount : -amount,
      behavior: "smooth",
    })
  }

  const handleStartQuestionBank = () => {
    onEnterQuestionsMode?.()
  }

  const toggleFilterSection = (section: FilterSectionKey) => {
    setIsFilterOpen((current) => ({ ...current, [section]: !current[section] }))
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FILTER_OPEN_STATE_STORAGE_KEY)
      if (!raw) {
        setIsFilterOpenHydrated(true)
        return
      }

      const parsed = JSON.parse(raw) as Partial<Record<FilterSectionKey, unknown>>
      setIsFilterOpen({
        exam_board: typeof parsed.exam_board === "boolean" ? parsed.exam_board : DEFAULT_FILTER_OPEN_STATE.exam_board,
        subject: typeof parsed.subject === "boolean" ? parsed.subject : DEFAULT_FILTER_OPEN_STATE.subject,
        difficulty: typeof parsed.difficulty === "boolean" ? parsed.difficulty : DEFAULT_FILTER_OPEN_STATE.difficulty,
      })
    } catch {
      setIsFilterOpen(DEFAULT_FILTER_OPEN_STATE)
    } finally {
      setIsFilterOpenHydrated(true)
    }
  }, [])

  useEffect(() => {
    if (!isFilterOpenHydrated) return
    try {
      window.localStorage.setItem(FILTER_OPEN_STATE_STORAGE_KEY, JSON.stringify(isFilterOpen))
    } catch {
      // Ignore localStorage write errors.
    }
  }, [isFilterOpen, isFilterOpenHydrated])

  useEffect(() => {
    if (!examBoardsLoadingMore) examBoardsLoadMoreLockRef.current = false
  }, [examBoardsLoadingMore])

  useEffect(() => {
    if (!subjectsLoadingMore) subjectsLoadMoreLockRef.current = false
  }, [subjectsLoadingMore])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      updateContestCarouselState()
    })
    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [updateContestCarouselState, orderedContests.length, selectedContestId, contestsLoading])

  useEffect(() => {
    const handleResize = () => {
      updateContestCarouselState()
    }
    window.addEventListener("resize", handleResize)
    return () => {
      window.removeEventListener("resize", handleResize)
    }
  }, [updateContestCarouselState])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (skipContestAutoTargetRef.current) {
        skipContestAutoTargetRef.current = false
        return
      }

      const carousel = contestCarouselRef.current
      if (!carousel) return

      const targetElement = selectedContestId
        ? contestButtonRefs.current[selectedContestId] ?? null
        : allContestsButtonRef.current

      if (targetElement) {
        const targetLeft = targetElement.offsetLeft
        const targetWidth = targetElement.offsetWidth
        const targetCenter = targetLeft + targetWidth / 2
        const maxScrollLeft = Math.max(0, carousel.scrollWidth - carousel.clientWidth)
        const desiredScrollLeft = Math.min(
          maxScrollLeft,
          Math.max(0, targetCenter - carousel.clientWidth / 2),
        )

        carousel.scrollTo({
          left: desiredScrollLeft,
          behavior: "smooth",
        })
        return
      }

      if (selectedContestId) return
      carousel.scrollTo({ left: 0, behavior: "smooth" })
    })

    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [selectedContestId, orderedContests.length])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    setContestsLoading(true)
    setContestsError(null)

    const params = new URLSearchParams({
      mode: "questoes",
      page: "1",
      page_size: String(CONTESTS_PAGE_SIZE),
    })
    if (SPLIT_QUESTION_BANKS) {
      params.set("is_ai_generated", "false")
      params.set("is_generated_ia", "false")
    }
    if (debouncedContestSearch.trim().length > 0) params.set("q", debouncedContestSearch.trim())

    apiFetch<ContestPickerResponse>(`/public/contests/picker?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const items = (response.data ?? []).map((contest) => ({
          id: contest.id,
          name: contest.name?.trim() || "Concurso",
          imageUrl: resolveImageUrl(contest.image_url ?? contest.imageUrl),
        }))
        setContests(items)
        setContestsTotal(toInt(response.pagination?.total ?? items.length))
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        setContests([])
        setContestsTotal(0)
        setContestsError(error instanceof Error ? error.message : "Falha ao carregar concursos.")
      })
      .finally(() => {
        if (cancelled) return
        setHasLoadedContestsOnce(true)
        setContestsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [debouncedContestSearch])
  useEffect(() => {
    setSubjects([])
    setSubjectsPage(1)
    setSubjectsHasMore(true)
    setSubjectsLoadingMore(false)
    setSubjectsError(null)
  }, [selectedContestId, debouncedSubjectSearch])

  useEffect(() => {
    setExamBoards([])
    setExamBoardsPage(1)
    setExamBoardsHasMore(true)
    setExamBoardsLoadingMore(false)
    setExamBoardsError(null)
  }, [debouncedExamBoardSearch, selectedContestId])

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
      mode: "questoes",
    })
    if (SPLIT_QUESTION_BANKS) {
      params.set("is_ai_generated", "false")
      params.set("is_generated_ia", "false")
    }
    if (selectedContestId) {
      params.set("contest_id", selectedContestId)
    }
    if (debouncedSubjectSearch.trim().length > 0) {
      params.set("q", debouncedSubjectSearch.trim())
    }

    apiFetch<SubjectsResponse>(`/filters/subjects?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const source = Array.isArray(response.subjects) ? response.subjects : Array.isArray(response.data) ? response.data : []
        const normalized = source.map((subject) => ({ id: subject.id, name: subject.name }))

        setSubjects((current) => {
          if (!isLoadingMore) return sortByNameAsc(normalized)
          const merged = [...current]
          for (const item of normalized) {
            if (!merged.some((currentItem) => currentItem.id === item.id)) {
              merged.push(item)
            }
          }
          return sortByNameAsc(merged)
        })

        const hasMore = typeof response.has_more === "boolean" ? response.has_more : normalized.length === FILTER_OPTIONS_PAGE_SIZE
        setSubjectsHasMore(hasMore)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        if (!isLoadingMore) setSubjects([])
        setSubjectsHasMore(false)
        setSubjectsError(error instanceof Error ? error.message : "Falha ao carregar disciplinas.")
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
  }, [selectedContestId, subjectsPage, debouncedSubjectSearch])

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
      mode: "questoes",
    })
    if (SPLIT_QUESTION_BANKS) {
      params.set("is_ai_generated", "false")
      params.set("is_generated_ia", "false")
    }
    if (selectedContestId) {
      params.set("contest_id", selectedContestId)
    }
    if (debouncedExamBoardSearch.trim().length > 0) {
      params.set("q", debouncedExamBoardSearch.trim())
    }

    apiFetch<ExamBoardsResponse>(`/filters/exam-boards?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const source = Array.isArray(response.exam_boards) ? response.exam_boards : Array.isArray(response.data) ? response.data : []
        const normalized = source.map((board) => ({ id: board.id, name: board.name }))

        setExamBoards((current) => {
          if (!isLoadingMore) return sortByNameAsc(normalized)
          const merged = [...current]
          for (const item of normalized) {
            if (!merged.some((currentItem) => currentItem.id === item.id)) {
              merged.push(item)
            }
          }
          return sortByNameAsc(merged)
        })

        const hasMore = typeof response.has_more === "boolean" ? response.has_more : normalized.length === FILTER_OPTIONS_PAGE_SIZE
        setExamBoardsHasMore(hasMore)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        if (!isLoadingMore) setExamBoards([])
        setExamBoardsHasMore(false)
        setExamBoardsError(error instanceof Error ? error.message : "Falha ao carregar bancas.")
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
  }, [examBoardsPage, debouncedExamBoardSearch, selectedContestId])

  useEffect(() => {
    setQuestionPage(1)
    setQuestions([])
  }, [debouncedQuestionSearch, difficultyFilterKey, examBoardFilterKey, questionsQuickFilter, selectedContestId, subjectFilterKey])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    setQuestionsError(null)
    setQuestionsLoading(true)

    const params = new URLSearchParams({
      page: String(questionPage),
      page_size: String(QUESTIONS_PAGE_SIZE),
    })
    if (SPLIT_QUESTION_BANKS) {
      params.set("is_ai_generated", "false")
      params.set("is_generated_ia", "false")
    }

    if (selectedContestId) params.set("contest_id", selectedContestId)
    if (debouncedQuestionSearch.trim().length > 0) params.set("q", debouncedQuestionSearch.trim())
    if (selectedDifficulties.length > 0) params.set("difficulty", selectedDifficulties.join(","))
    if (selectedExamBoardIds.length > 0) params.set("exam_board_ids", selectedExamBoardIds.join(","))
    if (selectedSubjectIds.length > 0) params.set("subject_ids", selectedSubjectIds.join(","))
    if (questionsQuickFilter === "oldest" || questionsQuickFilter === "recent") {
      params.set("sort", questionsQuickFilter)
    } else if (questionsQuickFilter === "answered" || questionsQuickFilter === "not_answered") {
      params.set("status", questionsQuickFilter)
      params.set("sort", "recent")
    } else if (questionsQuickFilter === "favorite") {
      params.set("is_favorite", "true")
      params.set("sort", "recent")
    } else {
      // "Todos": deixa backend no comportamento default (recent, sem filtros extras).
    }

    apiFetch<QuestionsListResponse>(`/questions?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => {
        if (cancelled) return
        const items = Array.isArray(response.data)
          ? response.data.map((item) => ({
              ...item,
              contest_name: resolveContestNameFromQuestion(item),
              text: typeof item.text === "string" ? item.text : "",
              image_url: typeof item.image_url === "string" ? item.image_url : null,
              explanation: typeof item.explanation === "string" ? item.explanation : null,
              explanation_image_url: typeof item.explanation_image_url === "string" ? item.explanation_image_url : null,
              correct_option_id: typeof item.correct_option_id === "string" ? item.correct_option_id : null,
              options: normalizeQuestionOptions(item.options),
              user_status: isUserStatus(item.user_status) ? item.user_status : "not_answered",
              is_favorite: item.is_favorite === true,
              stats: {
                correct_count: toInt(item.stats?.correct_count),
                incorrect_count: toInt(item.stats?.incorrect_count),
                total_count: toInt(item.stats?.total_count),
              },
            }))
          : []

        setQuestions(items)
        setQuestionsTotal(toInt(response.pagination?.total))
        setQuestionsTotalPages(toInt(response.pagination?.total_pages))

        setExpandedQuestionId((current) => (current && !items.some((item) => item.id === current) ? null : current))
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        setQuestions([])
        setQuestionsTotal(0)
        setQuestionsTotalPages(0)
        setQuestionsError(error instanceof Error ? error.message : "Falha ao carregar questões.")
      })
      .finally(() => {
        if (cancelled) return
        setQuestionsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    debouncedQuestionSearch,
    difficultyFilterKey,
    examBoardFilterKey,
    questionsQuickFilter,
    questionPage,
    selectedContestId,
    subjectFilterKey,
  ])

  const getExpandedState = (questionId: string) => expandedStateByQuestionId[questionId] ?? defaultExpandedState()

  const handleSelectContest = (contestId: string | null) => {
    setSelectedContestId(contestId)
    setSelectedExamBoardIds([])
    setSelectedSubjectIds([])
    setQuestionPage(1)
  }

  const handleSelectContestFromClick = (contestId: string | null, event: { currentTarget: HTMLButtonElement }) => {
    skipContestAutoTargetRef.current = true
    event.currentTarget.blur()
    handleSelectContest(contestId)
  }

  const handleToggleExamBoard = (examBoardId: string) => {
    setSelectedExamBoardIds((current) => toggleFromList(current, examBoardId))
  }

  const handleToggleSubject = (subjectId: string) => {
    setSelectedSubjectIds((current) => toggleFromList(current, subjectId))
  }

  const handleToggleDifficulty = (difficulty: DifficultyFilter) => {
    setSelectedDifficulties((current) => toggleFromList(current, difficulty))
  }

  const clearQuestionFilters = () => {
    setSelectedExamBoardIds([])
    setSelectedSubjectIds([])
    setSelectedDifficulties([])
  }

  const handleExamBoardsScroll = (event: { currentTarget: HTMLDivElement }) => {
    if (examBoardsLoading || examBoardsLoadingMore || !examBoardsHasMore || examBoardsLoadMoreLockRef.current) return
    const target = event.currentTarget
    if (target.scrollHeight - target.scrollTop - target.clientHeight <= FILTERS_SCROLL_THRESHOLD_PX) {
      examBoardsLoadMoreLockRef.current = true
      setExamBoardsPage((current) => current + 1)
    }
  }

  const handleSubjectsScroll = (event: { currentTarget: HTMLDivElement }) => {
    if (subjectsLoading || subjectsLoadingMore || !subjectsHasMore || subjectsLoadMoreLockRef.current) return
    const target = event.currentTarget
    if (target.scrollHeight - target.scrollTop - target.clientHeight <= FILTERS_SCROLL_THRESHOLD_PX) {
      subjectsLoadMoreLockRef.current = true
      setSubjectsPage((current) => current + 1)
    }
  }

  const handleToggleQuestion = (questionId: string) => {
    setExpandedQuestionId((current) => (current === questionId ? null : questionId))
    setExpandedStateByQuestionId((current) => {
      if (current[questionId]) return current
      return { ...current, [questionId]: defaultExpandedState() }
    })
  }

  const handleSelectOption = (questionId: string, optionId: string) => {
    setExpandedStateByQuestionId((current) => {
      const existing = current[questionId] ?? defaultExpandedState()
      if (existing.attempt) return current
      return {
        ...current,
        [questionId]: {
          ...existing,
          selectedOptionId: optionId,
          error: null,
        },
      }
    })
  }

  const handleTryAgain = (questionId: string) => {
    setExpandedStateByQuestionId((current) => ({
      ...current,
      [questionId]: defaultExpandedState(),
    }))
  }

  const handleToggleRevealAnswer = (questionId: string) => {
    setExpandedQuestionId((current) => (current === questionId ? current : questionId))
    setExpandedStateByQuestionId((current) => {
      const existing = current[questionId] ?? defaultExpandedState()
      return {
        ...current,
        [questionId]: {
          ...existing,
          revealAnswer: !existing.revealAnswer,
          error: null,
        },
      }
    })
  }

  const handleToggleFavoriteQuestion = async (questionId: string) => {
    if (favoriteUpdatingByQuestionId[questionId]) return
    const target = questions.find((item) => item.id === questionId)
    if (!target) return

    const wasFavorite = target.is_favorite === true

    setFavoriteUpdatingByQuestionId((current) => ({ ...current, [questionId]: true }))
    setQuestions((current) =>
      current.map((item) => (item.id === questionId ? { ...item, is_favorite: !wasFavorite } : item)),
    )

    try {
      await apiFetch(`/questions/${questionId}/favorite`, {
        method: wasFavorite ? "DELETE" : "POST",
      })
    } catch (error) {
      setQuestions((current) =>
        current.map((item) => (item.id === questionId ? { ...item, is_favorite: wasFavorite } : item)),
      )

      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Falha ao atualizar favorito."

      setExpandedStateByQuestionId((current) => ({
        ...current,
        [questionId]: {
          ...(current[questionId] ?? defaultExpandedState()),
          error: message,
        },
      }))
    } finally {
      setFavoriteUpdatingByQuestionId((current) => {
        const next = { ...current }
        delete next[questionId]
        return next
      })
    }
  }

  const handleSubmitAttempt = async (questionId: string) => {
    const state = getExpandedState(questionId)
    if (!state.selectedOptionId || state.submitting) return

    setExpandedStateByQuestionId((current) => ({
      ...current,
      [questionId]: {
        ...(current[questionId] ?? defaultExpandedState()),
        submitting: true,
        error: null,
      },
    }))

    try {
      const response = await apiFetch<BankAttemptResponse>("/attempts", {
        method: "POST",
        body: JSON.stringify({
          question_id: questionId,
          chosen_option_id: state.selectedOptionId,
          time_spent_sec: 0,
          mode: "BANK",
        }),
      })

      setExpandedStateByQuestionId((current) => ({
        ...current,
        [questionId]: {
          ...(current[questionId] ?? defaultExpandedState()),
          submitting: false,
          attempt: response,
          error: null,
        },
      }))

      const wasCorrect = response.is_correct === true
      setQuestions((current) =>
        current.map((item) => {
          if (item.id !== questionId) return item
          return {
            ...item,
            user_status: wasCorrect ? "correct" : "incorrect",
            stats: {
              correct_count: toInt(item.stats?.correct_count) + (wasCorrect ? 1 : 0),
              incorrect_count: toInt(item.stats?.incorrect_count) + (wasCorrect ? 0 : 1),
              total_count: toInt(item.stats?.total_count) + 1,
            },
          }
        }),
      )
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Falha ao enviar resposta."

      setExpandedStateByQuestionId((current) => ({
        ...current,
        [questionId]: {
          ...(current[questionId] ?? defaultExpandedState()),
          submitting: false,
          error: message,
        },
      }))
    }
  }

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="space-y-1">
          <h1 className="font-display text-h3 text-text">O que você quer fazer agora?</h1>
          <p className="text-body text-muted">Escolha como deseja estudar.</p>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <button
            type="button"
            onClick={handleStartQuestionBank}
            className="group relative overflow-hidden rounded-lg border border-border bg-[color:var(--ds-surface)] p-8 text-left transition-all duration-300 hover:border-brand-blue hover:shadow-[0_18px_36px_rgba(79,107,255,0.14)]"
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[rgba(79,107,255,0.08)] to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

            <div className="relative z-10">
              <div className="mb-4 inline-flex rounded-lg bg-brand-blue/15 p-3 transition-colors group-hover:bg-brand-blue/20">
                <BookOpen className="h-6 w-6 text-brand-blue" />
              </div>
              <h2 className="mb-2 text-xl font-bold text-text">Resolver Questões</h2>
              <p className="mb-6 text-small text-muted">Pratique com questões de concursos reais. Estude por banca, disciplina ou dificuldade.</p>
              <div className="flex items-center gap-2 font-semibold text-brand-blue transition-all group-hover:gap-3">
                <span>Começar</span>
                <span className="text-lg">→</span>
              </div>
            </div>

            <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-transparent transition-colors duration-300 group-hover:border-brand-blue/25" />
          </button>

          <button
            type="button"
            onClick={onEnterSimulationMode}
            disabled={!onEnterSimulationMode}
            className="group relative overflow-hidden rounded-lg border border-border bg-[color:var(--ds-surface)] p-8 text-left transition-all duration-300 hover:border-violet-500 hover:shadow-[0_18px_36px_rgba(139,92,246,0.14)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[rgba(139,92,246,0.10)] to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

            <div className="relative z-10">
              <div className="mb-4 inline-flex rounded-lg bg-violet-500/15 p-3 transition-colors group-hover:bg-violet-500/20">
                <Zap className="h-6 w-6 text-violet-600" />
              </div>
              <h2 className="mb-2 text-xl font-bold text-text">Fazer Simulados</h2>
              <p className="mb-6 text-small text-muted">Simule provas reais com IA. Teste seus conhecimentos em ambiente de prova.</p>
              <div className="flex items-center gap-2 font-semibold text-violet-600 transition-all group-hover:gap-3">
                <span>Começar</span>
                <span className="text-lg">→</span>
              </div>
            </div>

            <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-transparent transition-colors duration-300 group-hover:border-violet-500/25" />
          </button>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-h4 text-text">Banco de questões</h2>
          <p className="text-small text-muted">Selecione um concurso e refine pelos filtros para chegar nas questões certas.</p>
        </div>

        <section ref={questionsBankSectionRef} className="space-y-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            {contestsLoading && hasLoadedContestsOnce ? (
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Buscando concursos" />
              </span>
            ) : null}
            <Input
              value={contestSearch}
              onChange={(event) => setContestSearch(event.target.value)}
              placeholder="Buscar concurso..."
              className="pl-9 pr-10"
            />
          </div>

          {isInitialContestsLoading ? (
            <div className="flex min-h-[164px] items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface)]">
              <Loader2 className="h-7 w-7 animate-spin text-muted" aria-label="Carregando concursos" />
            </div>
          ) : (
            <div className="relative">
              {contestCanScrollLeft ? (
                <div
                  className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12"
                  style={{ background: "linear-gradient(to right, var(--ds-bg), transparent)" }}
                />
              ) : null}
              {contestCanScrollRight ? (
                <div
                  className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12"
                  style={{ background: "linear-gradient(to left, var(--ds-bg), transparent)" }}
                />
              ) : null}
              {contestCanScrollLeft ? (
                <button
                  type="button"
                  className="absolute left-1 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface)] text-muted shadow-sm transition hover:text-text"
                  onClick={() => scrollContestsBy("left")}
                  aria-label="Rolar concursos para a esquerda"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              ) : null}
              {contestCanScrollRight ? (
                <button
                  type="button"
                  className="absolute right-1 top-1/2 z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-[color:var(--ds-surface)] text-muted shadow-sm transition hover:text-text"
                  onClick={() => scrollContestsBy("right")}
                  aria-label="Rolar concursos para a direita"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : null}
              <div ref={contestCarouselRef} onScroll={handleContestCarouselScroll} className="scrollbar-hidden overflow-x-auto scroll-smooth pb-1">
                <div className="flex min-w-max gap-3 pr-2">
                  <button
                    type="button"
                    ref={allContestsButtonRef}
                    onClick={(event) => handleSelectContestFromClick(null, event)}
                    className={cn(
                      "h-[150px] w-[220px] rounded-2xl border p-4 text-left transition",
                      !selectedContestId
                        ? "border-brand-blue bg-[color:var(--ds-surface)]"
                        : "border-border bg-[color:var(--ds-surface)] hover:border-brand-blue/40",
                    )}
                  >
                    <div className="flex h-full flex-col justify-between">
                      <span
                        className={cn(
                          "inline-flex h-10 w-10 items-center justify-center rounded-xl",
                          "bg-brand-blue/15 text-brand-blue",
                        )}
                      >
                        <Trophy className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="text-body font-semibold text-text">Todos</div>
                        {questionsLoading ? (
                          <div className="inline-flex items-center gap-2 text-small text-muted">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Atualizando questões" />
                            Carregando...
                          </div>
                        ) : (
                          <div className="text-small text-muted">{questionsTotal.toLocaleString("pt-BR")} questões</div>
                        )}
                      </div>
                    </div>
                  </button>

                  {orderedContests.map((contest) => {
                    const imageUrl = contest.imageUrl ? resolveImageThumbUrl(contest.imageUrl) || contest.imageUrl : null
                    const isFallback = !imageUrl || brokenContestImages[contest.id]
                    const isSelected = contest.id === selectedContestId

                    return (
                      <button
                        key={contest.id}
                        type="button"
                        ref={(element) => {
                          contestButtonRefs.current[contest.id] = element
                        }}
                        onClick={(event) => handleSelectContestFromClick(contest.id, event)}
                        className={cn(
                          "relative h-[150px] w-[220px] overflow-hidden rounded-2xl border p-4 text-left transition",
                          isSelected
                            ? "border-brand-blue"
                            : "border-border bg-[color:var(--ds-surface)] hover:border-brand-blue/40",
                        )}
                      >
                        {isFallback ? null : (
                          <img
                            src={imageUrl}
                            alt={contest.name}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={() => setBrokenContestImages((current) => ({ ...current, [contest.id]: true }))}
                          />
                        )}
                        <div className={cn("absolute inset-0", isFallback ? "bg-[color:var(--ds-surface)]" : "bg-black/45")} />
                        {isSelected ? (
                          <span
                            className="pointer-events-none absolute right-3 top-3 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-300/90 bg-emerald-500 text-white shadow-[0_2px_8px_rgba(16,185,129,0.45)]"
                            aria-hidden="true"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </span>
                        ) : null}
                        <div className="relative flex h-full flex-col justify-between">
                          <span
                            className={cn(
                              "inline-flex h-10 w-10 items-center justify-center rounded-xl",
                              isFallback ? "bg-brand-blue/15 text-brand-blue" : "bg-white/20 text-white",
                            )}
                          >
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
          {!contestsLoading && !contestsError && contests.length === 0 ? <div className="text-small text-muted">Nenhum concurso encontrado para o filtro informado.</div> : null}
        </section>

        <section className="grid gap-5 lg:grid-cols-[320px,1fr] lg:items-start">
          <aside className="min-w-0 self-start space-y-4 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4">
            <div>
              <Input
                value={questionSearch}
                onChange={(event) => {
                  setQuestionSearch(event.target.value)
                  setQuestionPage(1)
                }}
                placeholder="Buscar questões..."
                className="h-10 rounded-xl bg-[color:var(--ds-surface)] text-small shadow-none focus:border-brand-blue/60 focus:ring-1 focus:ring-brand-blue/30"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-ui text-muted">Filtros</span>
              <Button
                type="button"
                variant="ghost"
                className="h-7 px-2 text-ui text-brand-blue hover:text-brand-blue"
                onClick={clearQuestionFilters}
                disabled={
                  selectedExamBoardIds.length === 0 &&
                  selectedSubjectIds.length === 0 &&
                  selectedDifficulties.length === 0
                }
              >
                Limpar
              </Button>
            </div>

            <div className="space-y-4">
              <div className="border-t border-border pt-4 first:border-t-0 first:pt-0">
                <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => toggleFilterSection("exam_board")}>
                  <span className="text-body font-semibold text-text">Banca</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.exam_board ? "rotate-180" : "rotate-0")} />
                </button>
                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out",
                    isFilterOpen.exam_board ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="space-y-2">
                      <Input
                        value={examBoardSearch}
                        onChange={(event) => setExamBoardSearch(event.target.value)}
                        placeholder="Buscar banca..."
                        className="h-10 rounded-xl bg-[color:var(--ds-surface)] text-small shadow-none focus:border-brand-blue/60 focus:ring-1 focus:ring-brand-blue/30"
                      />
                      <div
                        className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2"
                        onScroll={handleExamBoardsScroll}
                      >
                        {examBoardsLoading ? (
                          <div className="flex min-h-[120px] items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Carregando bancas" />
                          </div>
                        ) : examBoards.map((board) => (
                          <label key={board.id} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                            <input
                              type="checkbox"
                              className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue"
                              checked={selectedExamBoardIds.includes(board.id)}
                              onChange={() => handleToggleExamBoard(board.id)}
                            />
                            <span className="min-w-0 break-words uppercase leading-5">{board.name}</span>
                          </label>
                        ))}
                        {examBoardsLoadingMore && !examBoardsLoading && examBoards.length > 0 ? (
                          <div className="flex items-center gap-2 py-1 text-small text-muted">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Carregando mais...
                          </div>
                        ) : null}
                        {examBoardsError ? <p className="text-small text-[color:var(--danger-color)]">{examBoardsError}</p> : null}
                        {!examBoardsLoading && examBoards.length === 0 ? <p className="text-small text-muted">Nenhuma banca disponível.</p> : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => toggleFilterSection("subject")}>
                  <span className="text-body font-semibold text-text">Disciplina</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.subject ? "rotate-180" : "rotate-0")} />
                </button>
                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out",
                    isFilterOpen.subject ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="space-y-2">
                      <Input
                        value={subjectSearch}
                        onChange={(event) => setSubjectSearch(event.target.value)}
                        placeholder="Buscar disciplina..."
                        className="h-10 rounded-xl bg-[color:var(--ds-surface)] text-small shadow-none focus:border-brand-blue/60 focus:ring-1 focus:ring-brand-blue/30"
                      />
                      <div
                        className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2"
                        onScroll={handleSubjectsScroll}
                      >
                        {subjectsLoading ? (
                          <div className="flex min-h-[120px] items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Carregando disciplinas" />
                          </div>
                        ) : subjects.map((subject) => (
                          <label key={subject.id} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                            <input
                              type="checkbox"
                              className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue"
                              checked={selectedSubjectIds.includes(subject.id)}
                              onChange={() => handleToggleSubject(subject.id)}
                            />
                            <span className="min-w-0 break-words uppercase leading-5">{subject.name}</span>
                          </label>
                        ))}
                        {subjectsLoadingMore && !subjectsLoading && subjects.length > 0 ? (
                          <div className="flex items-center gap-2 py-1 text-small text-muted">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Carregando mais...
                          </div>
                        ) : null}
                        {subjectsError ? <p className="text-small text-[color:var(--danger-color)]">{subjectsError}</p> : null}
                        {!subjectsLoading && subjects.length === 0 ? <p className="text-small text-muted">Nenhuma disciplina encontrada.</p> : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => toggleFilterSection("difficulty")}>
                  <span className="text-body font-semibold text-text">Dificuldade</span>
                  <ChevronDown className={cn("h-4 w-4 text-muted transition-transform duration-300", isFilterOpen.difficulty ? "rotate-180" : "rotate-0")} />
                </button>
                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out",
                    isFilterOpen.difficulty ? "mt-3 pointer-events-auto grid-rows-[1fr] opacity-100" : "mt-0 pointer-events-none grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="scrollbar-soft max-h-44 space-y-2 overflow-x-hidden overflow-y-auto pr-2">
                      {DIFFICULTY_OPTIONS.map((option) => (
                        <label key={option.value} className="flex min-w-0 cursor-pointer items-start gap-2 text-body text-text">
                          <input
                            type="checkbox"
                            className="mt-[2px] h-4 w-4 shrink-0 rounded border-border text-brand-blue focus:ring-brand-blue"
                            checked={selectedDifficulties.includes(option.value)}
                            onChange={() => handleToggleDifficulty(option.value)}
                          />
                          <span className="min-w-0 break-words leading-5">{option.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-h4 text-text">Questões por Concurso</h2>
                {questionsLoading ? (
                  <p className="inline-flex items-center gap-2 text-small text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Atualizando resumo de questões" />
                    Atualizando quantidade de questões...
                  </p>
                ) : (
                  <p className="text-small text-muted">Mostrando {questions.length} de {questionsTotal.toLocaleString("pt-BR")} questões</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-[color:var(--ds-surface)]",
                    hasActiveQuestionFilters
                      ? "border-brand-blue/45 text-brand-blue shadow-[0_0_0_1px_rgba(37,99,235,0.12)]"
                      : "border-border text-muted",
                  )}
                  aria-hidden="true"
                  title={hasActiveQuestionFilters ? "Filtros ativos" : "Filtros inativos"}
                >
                  <Filter className="h-4 w-4" />
                </span>
                <select
                  value={questionsQuickFilter}
                  onChange={(event) => {
                    setQuestionsQuickFilter(event.target.value as QuestionsQuickFilter)
                    setQuestionPage(1)
                  }}
                  className="h-10 min-w-[210px] rounded-lg border border-border bg-[color:var(--ds-surface)] px-3 text-small text-text"
                >
                  {QUESTIONS_QUICK_FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {questionsError ? <div className="rounded-xl border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10 p-4 text-small text-[color:var(--danger-color)]">{questionsError}</div> : null}
            {questionsLoading ? (
              <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface)]">
                <Loader2 className="h-6 w-6 animate-spin text-muted" aria-label="Carregando questões" />
              </div>
            ) : null}
            {!questionsLoading && !questionsError && questions.length === 0 ? <div className="rounded-2xl border border-dashed border-border bg-[color:var(--ds-surface)] p-6 text-center text-small text-muted">Nenhuma questão encontrada com os filtros atuais.</div> : null}

            {!questionsLoading && !questionsError && questions.length > 0
                ? questions.map((question) => {
                    const isExpanded = expandedQuestionId === question.id
                    const options = question.options ?? []
                    const badge = statusBadge(question.user_status)
                    const difficulty = difficultyMeta(question.difficulty)
                    const expandedState = getExpandedState(question.id)
                    const isFavorite = question.is_favorite === true
                    const isFavoriteUpdating = favoriteUpdatingByQuestionId[question.id] === true
                    const isAnswerVisible = Boolean(expandedState.attempt) || expandedState.revealAnswer
                    const resolvedCorrectOptionId = expandedState.attempt?.correct_option_id ?? question.correct_option_id ?? null
                    const resolvedExplanation =
                      expandedState.attempt?.explanation ?? (expandedState.revealAnswer ? question.explanation ?? null : null)
                    const resolvedExplanationImageUrl =
                      expandedState.attempt?.explanation_image_url ??
                      (expandedState.revealAnswer ? question.explanation_image_url ?? null : null)
                    const questionContestName = resolveContestNameFromQuestion(question)
                    const questionContestImageUrl = question.contest?.image_url
                      ? resolveImageThumbUrl(question.contest.image_url) || question.contest.image_url
                      : null
                    const hasQuestionContestImage = Boolean(questionContestImageUrl) && !brokenQuestionContestImages[question.id]

                  return (
                    <div key={question.id} className="overflow-hidden rounded-2xl border border-border bg-[color:var(--ds-surface)]">
                      <div className="flex items-start gap-3 px-4 py-4 transition hover:bg-[color:var(--ds-surface-2)]">
                        <button type="button" onClick={() => handleToggleQuestion(question.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                          <div className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-[color:var(--ds-surface-2)]">
                            {hasQuestionContestImage ? (
                              <img
                                src={questionContestImageUrl ?? undefined}
                                alt={questionContestName ? `Concurso ${questionContestName}` : "Imagem do concurso"}
                                loading="lazy"
                                className="h-full w-full object-cover"
                                onError={() => setBrokenQuestionContestImages((current) => ({ ...current, [question.id]: true }))}
                              />
                            ) : (
                              <span className="inline-flex h-full w-full items-center justify-center text-small font-semibold text-muted">
                                {questionContestName ? contestInitial(questionContestName) : <Building2 className="h-4 w-4" />}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className={cn(
                                "text-body font-semibold text-text whitespace-pre-line transition-all",
                                isExpanded ? "line-clamp-none" : "line-clamp-2",
                              )}
                            >
                              {question.text}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-ui text-muted">
                              {question.contest_name ? <span>{question.contest_name}</span> : null}
                              {question.exam_board?.name ? (
                                <span>{question.contest_name ? `• ${question.exam_board.name}` : question.exam_board.name}</span>
                              ) : null}
                              {question.subject?.name ? <span>• {question.subject.name}</span> : null}
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2 py-0.5 text-ui font-medium",
                                  difficulty.className,
                                )}
                              >
                                {difficulty.label}
                              </span>
                              <QuestionOriginBadge isAiGenerated={question.is_ai_generated} />
                              {question.reference_year ? <span>• {question.reference_year}</span> : null}
                              {badge.icon ? (
                                <span
                                  className={cn(
                                    "inline-flex h-7 w-7 items-center justify-center rounded-full border",
                                    badge.className,
                                  )}
                                  aria-label={badge.label}
                                  title={badge.label}
                                >
                                  {badge.icon === "check" ? <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.8]" aria-hidden="true" /> : null}
                                  {badge.icon === "x" ? <X className="h-3.5 w-3.5 shrink-0 stroke-[2.8]" aria-hidden="true" /> : null}
                                </span>
                              ) : (
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-full border px-2 py-0.5 text-ui font-medium",
                                    badge.className,
                                  )}
                                  aria-label={badge.label}
                                  title={badge.label}
                                >
                                  {badge.label}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                        <div className="mt-0.5 flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-9 w-9 rounded-sm border p-0",
                              isFavorite ? "border-amber-300 bg-amber-50 text-amber-600 hover:bg-amber-100" : "border-border text-muted",
                            )}
                            onClick={() => void handleToggleFavoriteQuestion(question.id)}
                            disabled={isFavoriteUpdating}
                            aria-label={isFavorite ? "Desfavoritar questão" : "Favoritar questão"}
                            title={isFavorite ? "Desfavoritar" : "Favoritar"}
                          >
                            {isFavoriteUpdating ? <Loader2 className="h-4 w-4 animate-spin" /> : isFavorite ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleToggleQuestion(question.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-transparent text-muted transition-all duration-300 hover:border-border hover:bg-[color:var(--ds-surface-2)]"
                            aria-label={isExpanded ? "Recolher questão" : "Expandir questão"}
                          >
                            <ChevronDown className={cn("h-5 w-5 transition-transform duration-300", isExpanded ? "rotate-180" : "rotate-0")} />
                          </button>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
                          isExpanded ? "pointer-events-auto grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] opacity-0",
                        )}
                        aria-hidden={!isExpanded}
                      >
                        <div className={cn("min-h-0 overflow-hidden border-t transition-colors duration-300", isExpanded ? "border-border" : "border-transparent")}>
                          <div className="space-y-4 px-4 py-4">
                            {question.image_url ? <img src={question.image_url} alt="Imagem da questão" loading="lazy" className="max-h-[360px] w-auto max-w-full rounded-xl border border-border object-contain" /> : null}

                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-body font-semibold text-text">Opções de resposta</div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className={cn(
                                    "h-9 w-9 rounded-sm border p-0 transition-all duration-300",
                                    isAnswerVisible ? "border-brand-blue bg-brand-blue/10 text-brand-blue hover:bg-brand-blue/15" : "border-border text-muted",
                                  )}
                                  onClick={() => handleToggleRevealAnswer(question.id)}
                                  disabled={Boolean(expandedState.attempt)}
                                  aria-label={isAnswerVisible ? "Ocultar resposta correta" : "Mostrar resposta correta"}
                                  title={isAnswerVisible ? "Ocultar resposta" : "Mostrar resposta"}
                                >
                                  <span className="relative inline-flex h-4 w-4 items-center justify-center">
                                    <Eye className={cn("absolute h-4 w-4 transition-all duration-200", isAnswerVisible ? "scale-75 opacity-0" : "scale-100 opacity-100")} />
                                    <EyeOff className={cn("absolute h-4 w-4 transition-all duration-200", isAnswerVisible ? "scale-100 opacity-100" : "scale-75 opacity-0")} />
                                  </span>
                                </Button>
                              </div>
                              {options.map((option) => {
                                const isSelected = expandedState.selectedOptionId === option.id
                                const isCorrect = resolvedCorrectOptionId === option.id
                                const shouldShowCorrect = isAnswerVisible && isCorrect
                                const isWrongSelected = Boolean(expandedState.attempt) && isSelected && !isCorrect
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
                                const optionTextClass = shouldShowCorrect
                                  ? "text-[color:var(--color-success-text)]"
                                  : isWrongSelected
                                    ? "text-[color:var(--color-danger-text)]"
                                    : "text-text"

                                return (
                                  <button key={option.id} type="button" onClick={() => handleSelectOption(question.id, option.id)} disabled={Boolean(expandedState.attempt)} className={cn("w-full rounded-xl border px-3 py-3 text-left transition-colors duration-300 disabled:cursor-default", optionClass)}>
                                    <div className="flex items-start gap-3">
                                      <span className={cn("mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-ui font-semibold transition-colors duration-300", shouldShowCorrect ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-border)] text-white" : isWrongSelected ? "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-border)] text-white" : isSelected ? "border-brand-blue bg-brand-blue text-white" : "border-border bg-[color:var(--ds-surface-2)] text-muted")}>
                                        {shouldShowCorrect ? <CheckCircle2 className="h-4 w-4" /> : isWrongSelected ? <XCircle className="h-4 w-4" /> : option.label.toUpperCase()}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        {option.text ? <div className={cn("text-small", optionTextClass)}>{option.text}</div> : null}
                                        {option.image_url ? <img src={option.image_url} alt={`Imagem da alternativa ${option.label}`} loading="lazy" className="mt-2 max-h-56 w-auto max-w-full rounded-lg border border-border object-contain" /> : null}
                                      </div>
                                    </div>
                                  </button>
                                )
                              })}
                            </div>

                            {expandedState.attempt ? (
                              <div className={cn("rounded-xl border px-4 py-3 text-small", expandedState.attempt.is_correct ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)]" : "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]")}>
                                <div className="font-semibold">{expandedState.attempt.is_correct ? "Resposta correta" : "Resposta incorreta"}</div>
                                {!expandedState.attempt.is_correct && expandedState.attempt.correct_option_id ? (
                                  <div className="mt-1">A resposta correta e a alternativa <strong>{options.find((option) => option.id === expandedState.attempt?.correct_option_id)?.label ?? "?"}</strong>.</div>
                                ) : null}
                              </div>
                            ) : null}

                            {resolvedExplanation ? (
                              <div className="rounded-xl border border-[#60a5fa] bg-[color:var(--ds-surface)] px-4 py-3 text-small text-text">
                                <div className="flex items-center gap-2 font-semibold">
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#dbeafe] text-[#2563eb]">
                                    <Lightbulb className="h-4 w-4" />
                                  </span>
                                  <span>Explicação</span>
                                </div>
                                <p className="mt-1 whitespace-pre-line">{resolvedExplanation}</p>
                                {resolvedExplanationImageUrl ? <img src={resolvedExplanationImageUrl} alt="Imagem da explicação" loading="lazy" className="mt-2 max-h-[320px] w-auto max-w-full rounded-lg border border-[#93c5fd] object-contain" /> : null}
                              </div>
                            ) : null}

                            {expandedState.error ? <div className="rounded-lg border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/10 p-3 text-small text-[color:var(--danger-color)]">{expandedState.error}</div> : null}

                            {/*
                              <div className="grid gap-2 sm:grid-cols-2">
                                {expandedState.attempt ? (
                                  <Button type="button" variant="outline" onClick={() => handleTryAgain(question.id)}>Tentar novamente</Button>
                                ) : (
                                  <Button type="button" onClick={() => void handleSubmitAttempt(question.id)} disabled={!expandedState.selectedOptionId || expandedState.submitting}>
                                    {expandedState.submitting ? "Confirmando..." : "Confirmar resposta"}
                                  </Button>
                                )}
                                <Button type="button" variant="outline" disabled>
                                  <MessageCircle className="h-4 w-4" />
                                  Comentarios
                                </Button>
                              </div>
                            */}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              : null}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setQuestionPage((current) => Math.max(1, current - 1))} disabled={questionPage <= 1 || questionsLoading}>Anterior</Button>
              <div className="text-small text-muted">Página {questionPage} de {Math.max(questionsTotalPages, 1)}</div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setQuestionPage((current) => (questionsTotalPages > 0 ? Math.min(questionsTotalPages, current + 1) : current + 1))}
                disabled={questionsLoading || (questionsTotalPages > 0 ? questionPage >= questionsTotalPages : questions.length === 0)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

