"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  fetchCareers,
  fetchPublicContests,
  fetchSubjects,
  previewStudyPlan,
  saveStudyPlan,
} from "../../../api/cronograma/client"
import { resolveImageUrl } from "@/lib/images"
import { clampNumber, sanitizeAutoSubjectName } from "../utils/cronograma-helpers"
import { assignDistinctSubjectColors, normalizeHexColor } from "../utils/cronograma-colors"
import { getErrorMessage } from "../utils/cronograma-errors"
import {
  formatDateLabel,
  formatHoursInput,
  formatMinutesToTime,
  parseDateOnly,
  parsePositiveNumber,
  parseTimeToMinutes,
} from "../utils/cronograma-formatters"
import { buildContestOptionFromListItem, isAiGeneratedContest } from "../utils/cronograma-contest"
import {
  createEmptyStudyGoal,
  normalizeStudyPlanSubjectPalette,
} from "../utils/cronograma-study-plan"
import { startOfDay } from "../utils/cronograma-dates"
import { createClientId, normalizeOptionalId, normalizeSearchText } from "../utils/cronograma-misc"
import {
  AUTO_DEFAULT_DAILY_HOURS,
  AUTO_DEFAULT_STUDY_DAYS,
  AUTO_DEFAULT_WEEKLY_HOURS,
  AVAILABILITY_DAY_TO_WEEKDAY,
  DEFAULT_WIZARD_PLAN_MODE,
  STUDY_WIZARD_STEPS_DIRECT_CONTEST,
  WEEKDAY_TO_AVAILABILITY_DAY,
  WIZARD_GRID_PAGE_SIZE,
} from "../cronograma-constants"
import type {
  StudyPlan,
  StudyPlanAutoConfig,
  StudyPlanAutoSubject,
  StudyPlanBuildMode,
  StudyPlanGoal,
  StudyPlanSubject,
} from "../types/domain"
import type { StudyPlanAutomaticPreviewRequest } from "../../../api/cronograma/contracts"
import type {
  CareerOption,
  ContestOption,
  StudyPlanView,
  StudyPlanWizardSearchMode,
  StudyPlanWizardStep,
  SubjectOption,
  WizardAutoSubjectConfig,
} from "../types/ui"
import type { AvailabilityDayKey, AvailabilityPreferredWindow } from "@/components/availability-picker"
import type { SubjectPriority } from "@/components/subject-priority-picker"

interface UseStudyWizardParams {
  isStudyPlanModalOpen: boolean
  studyPlans: StudyPlan[]
  careers: CareerOption[]
  onSaved: (savedPlan: StudyPlan) => void
}

const buildAvailabilityDayHoursMap = (
  days: AvailabilityDayKey[],
  hours: number,
): Partial<Record<AvailabilityDayKey, number>> =>
  days.reduce((acc, day) => {
    acc[day] = clampNumber(hours, 1, 12)
    return acc
  }, {} as Partial<Record<AvailabilityDayKey, number>>)

const DEFAULT_AVAILABILITY_PREFERRED_WINDOW: AvailabilityPreferredWindow = "noite"
const DEFAULT_AVAILABILITY_BLOCK_DURATION = 50

const clampAvailabilityBlockDuration = (value: number) =>
  clampNumber(Math.round(value / 5) * 5, 25, 90)

const inferPreferredWindowFromSessions = (
  sessions: StudyPlan["sessions"] | undefined,
): AvailabilityPreferredWindow => {
  if (!Array.isArray(sessions) || !sessions.length) return DEFAULT_AVAILABILITY_PREFERRED_WINDOW

  const counts: Record<Exclude<AvailabilityPreferredWindow, "flexivel">, number> = {
    manha: 0,
    tarde: 0,
    noite: 0,
  }

  for (const session of sessions) {
    const startMinutes = parseTimeToMinutes(session.start_time)
    if (startMinutes < 12 * 60) {
      counts.manha += 1
      continue
    }
    if (startMinutes < 18 * 60) {
      counts.tarde += 1
      continue
    }
    counts.noite += 1
  }

  const entries = Object.entries(counts) as Array<
    [Exclude<AvailabilityPreferredWindow, "flexivel">, number]
  >
  const [topWindow, topCount] = entries.sort((left, right) => right[1] - left[1])[0] ?? [
    DEFAULT_AVAILABILITY_PREFERRED_WINDOW,
    0,
  ]
  const total = entries.reduce((sum, [, count]) => sum + count, 0)
  if (!total) return DEFAULT_AVAILABILITY_PREFERRED_WINDOW
  if (topCount / total < 0.55) return "flexivel"
  return topWindow
}

const inferBlockDurationFromPlan = (plan: StudyPlan) => {
  const sessionMinutes = (plan.sessions ?? [])
    .map((session) => Number(session.minutes))
    .filter((minutes) => Number.isFinite(minutes) && minutes > 0)

  if (sessionMinutes.length) {
    const average = sessionMinutes.reduce((sum, minutes) => sum + minutes, 0) / sessionMinutes.length
    return clampAvailabilityBlockDuration(average)
  }

  const subjectMinutes = plan.subjects
    .map((subject) => Number(subject.minutes_per_session))
    .filter((minutes) => Number.isFinite(minutes) && minutes > 0)

  if (subjectMinutes.length) {
    const average = subjectMinutes.reduce((sum, minutes) => sum + minutes, 0) / subjectMinutes.length
    return clampAvailabilityBlockDuration(average)
  }

  return DEFAULT_AVAILABILITY_BLOCK_DURATION
}

export function useStudyWizard({
  isStudyPlanModalOpen,
  studyPlans,
  careers,
  onSaved,
}: UseStudyWizardParams) {
  const [studyPlanView, setStudyPlanView] = useState<StudyPlanView>("list")
  const [editingStudyPlanId, setEditingStudyPlanId] = useState<string | null>(null)

  const [wizardSearchMode, setWizardSearchMode] = useState<StudyPlanWizardSearchMode>("contest")
  const [wizardModeSelectionDone, setWizardModeSelectionDone] = useState(true)
  const [wizardSearchModeCarouselIndex, setWizardSearchModeCarouselIndex] = useState(1)
  const [wizardStep, setWizardStep] = useState<StudyPlanWizardStep>(2)
  const [wizardVisitedSteps, setWizardVisitedSteps] = useState<StudyPlanWizardStep[]>([2])
  const [wizardCareerSearch, setWizardCareerSearch] = useState("")
  const [wizardContestSearch, setWizardContestSearch] = useState("")
  const [wizardSubjectSearch, setWizardSubjectSearch] = useState("")
  const [wizardCareerVisibleCount, setWizardCareerVisibleCount] = useState(WIZARD_GRID_PAGE_SIZE)
  const [wizardContestVisibleCount, setWizardContestVisibleCount] = useState(WIZARD_GRID_PAGE_SIZE)
  const [wizardSubjectVisibleCount, setWizardSubjectVisibleCount] = useState(WIZARD_GRID_PAGE_SIZE)
  const [wizardSelectedCareerId, setWizardSelectedCareerId] = useState<string | null>(null)
  const [wizardSelectedContestId, setWizardSelectedContestId] = useState<string | null>(null)
  const [wizardSelectedSubjectIds, setWizardSelectedSubjectIds] = useState<string[]>([])
  const [wizardSelectAllSubjects, setWizardSelectAllSubjects] = useState(false)
  const [wizardSelectAllSubjectsLoading, setWizardSelectAllSubjectsLoading] = useState(false)
  const [wizardCareers, setWizardCareers] = useState<CareerOption[]>([])
  const [wizardContests, setWizardContests] = useState<ContestOption[]>([])
  const [wizardSubjects, setWizardSubjects] = useState<SubjectOption[]>([])
  const [wizardCareersLoading, setWizardCareersLoading] = useState(false)
  const [wizardContestsLoading, setWizardContestsLoading] = useState(false)
  const [wizardSubjectsLoading, setWizardSubjectsLoading] = useState(false)
  const [wizardSubjectPlans, setWizardSubjectPlans] = useState<StudyPlanSubject[]>([])
  const [wizardPlanMode, setWizardPlanMode] = useState<StudyPlanBuildMode | null>(
    DEFAULT_WIZARD_PLAN_MODE,
  )
  const [wizardStrategyCarouselIndex, setWizardStrategyCarouselIndex] = useState(0)
  const [wizardAutoDailyHours, setWizardAutoDailyHours] = useState(
    String(AUTO_DEFAULT_DAILY_HOURS),
  )
  const [wizardAutoWeeklyHours, setWizardAutoWeeklyHours] = useState(
    String(AUTO_DEFAULT_WEEKLY_HOURS),
  )
  const [wizardAutoStudyDays, setWizardAutoStudyDays] = useState<number[]>([
    ...AUTO_DEFAULT_STUDY_DAYS,
  ])
  const [wizardAutoDayHoursByDay, setWizardAutoDayHoursByDay] = useState<
    Partial<Record<AvailabilityDayKey, number>>
  >(() =>
    buildAvailabilityDayHoursMap(
      AUTO_DEFAULT_STUDY_DAYS.map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day]).filter(
        (day): day is AvailabilityDayKey => Boolean(day),
      ),
      AUTO_DEFAULT_DAILY_HOURS,
    ),
  )
  const [wizardAutoPreferredWindow, setWizardAutoPreferredWindow] =
    useState<AvailabilityPreferredWindow>(DEFAULT_AVAILABILITY_PREFERRED_WINDOW)
  const [wizardAutoBlockDuration, setWizardAutoBlockDuration] = useState(
    DEFAULT_AVAILABILITY_BLOCK_DURATION,
  )
  const [wizardAutoSpacedReviewsEnabled, setWizardAutoSpacedReviewsEnabled] = useState(true)
  const [wizardAutoBiweeklyMockExamsEnabled, setWizardAutoBiweeklyMockExamsEnabled] =
    useState(false)
  const [wizardAutoSubjectConfig, setWizardAutoSubjectConfig] = useState<
    Record<string, WizardAutoSubjectConfig>
  >({})
  const [expandedSubjectPlanIds, setExpandedSubjectPlanIds] = useState<string[]>([])
  const [wizardSaving, setWizardSaving] = useState(false)
  const [automaticPreviewPlan, setAutomaticPreviewPlan] = useState<StudyPlan | null>(null)
  const [automaticPreviewLoading, setAutomaticPreviewLoading] = useState(false)
  const [automaticPreviewError, setAutomaticPreviewError] = useState<string | null>(null)

  const wizardSearchModeCarouselRef = useRef<HTMLDivElement | null>(null)
  const wizardStrategyCarouselRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setWizardVisitedSteps((previous) => {
      if (previous.includes(wizardStep)) return previous
      const merged = [...previous, wizardStep]
      merged.sort((left, right) => left - right)
      return merged
    })
  }, [wizardStep])

  // ── Body scroll lock when modal is open ─────────────────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen) return
    const body = document.body
    const html = document.documentElement
    const scrollY = window.scrollY

    const prevBodyOverflow = body.style.overflow
    const prevBodyPosition = body.style.position
    const prevBodyTop = body.style.top
    const prevBodyWidth = body.style.width
    const prevHtmlOverflow = html.style.overflow
    const prevHtmlOverscroll = html.style.overscrollBehaviorY

    body.style.overflow = "hidden"
    body.style.position = "fixed"
    body.style.top = `-${scrollY}px`
    body.style.width = "100%"
    html.style.overflow = "hidden"
    html.style.overscrollBehaviorY = "none"

    return () => {
      body.style.overflow = prevBodyOverflow
      body.style.position = prevBodyPosition
      body.style.top = prevBodyTop
      body.style.width = prevBodyWidth
      html.style.overflow = prevHtmlOverflow
      html.style.overscrollBehaviorY = prevHtmlOverscroll
      window.scrollTo(0, scrollY)
    }
  }, [isStudyPlanModalOpen])

  // ── Reset loading states when modal closes ───────────────────────────────────
  useEffect(() => {
    if (isStudyPlanModalOpen && studyPlanView === "create") return
    setWizardCareersLoading(false)
    setWizardContestsLoading(false)
    setWizardSubjectsLoading(false)
    setWizardSelectAllSubjectsLoading(false)
  }, [isStudyPlanModalOpen, studyPlanView])

  // ── Search mode carousel index sync ─────────────────────────────────────────
  useEffect(() => {
    setWizardSearchModeCarouselIndex(wizardSearchMode === "contest" ? 1 : 0)
  }, [wizardSearchMode])

  // ── Search mode carousel scroll tracking ────────────────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardStep !== 1 && wizardStep !== 2) return
    const carousel = wizardSearchModeCarouselRef.current
    if (!carousel) return

    const updateActiveSlide = () => {
      const cards = Array.from(carousel.children).filter(
        (child): child is HTMLElement => child instanceof HTMLElement,
      )
      if (!cards.length) {
        setWizardSearchModeCarouselIndex(0)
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
      setWizardSearchModeCarouselIndex(closestIndex)
    }

    updateActiveSlide()
    carousel.addEventListener("scroll", updateActiveSlide, { passive: true })
    window.addEventListener("resize", updateActiveSlide)
    return () => {
      carousel.removeEventListener("scroll", updateActiveSlide)
      window.removeEventListener("resize", updateActiveSlide)
    }
  }, [isStudyPlanModalOpen, studyPlanView, wizardStep])

  // ── Strategy carousel index from plan mode ───────────────────────────────────
  useEffect(() => {
    if (wizardPlanMode === "manual") {
      setWizardStrategyCarouselIndex(0)
      return
    }
    if (wizardPlanMode === "automatic") {
      setWizardStrategyCarouselIndex(1)
      return
    }
    if (wizardStep === 4) {
      setWizardStrategyCarouselIndex(1)
    }
  }, [wizardPlanMode, wizardStep])

  // ── Auto-scroll strategy carousel to automatic card ─────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardStep !== 4) return
    if (wizardPlanMode !== "automatic") return
    const carousel = wizardStrategyCarouselRef.current
    if (!carousel) return
    const cards = Array.from(carousel.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    )
    if (cards.length < 2) return
    const targetCard = cards[1]
    const centeredLeft = Math.max(
      0,
      targetCard.offsetLeft - (carousel.clientWidth - targetCard.offsetWidth) / 2,
    )
    carousel.scrollTo({ left: centeredLeft, behavior: "auto" })
    setWizardStrategyCarouselIndex(1)
  }, [isStudyPlanModalOpen, studyPlanView, wizardStep, wizardPlanMode])

  // ── Strategy carousel scroll tracking ───────────────────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardStep !== 4) return
    const carousel = wizardStrategyCarouselRef.current
    if (!carousel) return

    const updateActiveSlide = () => {
      const cards = Array.from(carousel.children).filter(
        (child): child is HTMLElement => child instanceof HTMLElement,
      )
      if (!cards.length) {
        setWizardStrategyCarouselIndex(0)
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
      setWizardStrategyCarouselIndex(closestIndex)
    }

    updateActiveSlide()
    carousel.addEventListener("scroll", updateActiveSlide, { passive: true })
    window.addEventListener("resize", updateActiveSlide)
    return () => {
      carousel.removeEventListener("scroll", updateActiveSlide)
      window.removeEventListener("resize", updateActiveSlide)
    }
  }, [isStudyPlanModalOpen, studyPlanView, wizardStep])

  // ── Fetch wizard careers ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardSearchMode !== "career" || wizardStep !== 1) return
    if (!wizardModeSelectionDone) return
    let cancelled = false
    const normalizedQuery = wizardCareerSearch.trim()
    const normalizedQueryLower = normalizeSearchText(normalizedQuery)
    setWizardCareersLoading(true)
    fetchCareers(normalizedQuery ? { q: normalizedQuery } : undefined, { cache: "no-store" })
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data.careers) ? data.careers : []
        const normalized = list.map((career) => ({
          id: career.id,
          name: career.name,
          imageUrl: resolveImageUrl(career.image_url ?? career.imageUrl),
        }))
        const remotelyFiltered = normalizedQueryLower
          ? normalized.filter((career) =>
              normalizeSearchText(career.name).includes(normalizedQueryLower),
            )
          : normalized
        setWizardCareers(remotelyFiltered)
      })
      .catch((error) => {
        if (cancelled) return
        toast.error(getErrorMessage(error, "Falha ao carregar profissões."))
      })
      .finally(() => {
        if (cancelled) return
        setWizardCareersLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    wizardCareerSearch,
    isStudyPlanModalOpen,
    studyPlanView,
    wizardSearchMode,
    wizardStep,
    wizardModeSelectionDone,
  ])

  // ── Fetch wizard contests ────────────────────────────────────────────────────
  const wizardContestCareerFilterId =
    wizardSearchMode === "career" ? wizardSelectedCareerId : null
  const wizardContestIncludeId = useMemo(
    () =>
      editingStudyPlanId
        ? normalizeOptionalId(
            wizardSelectedContestId ??
              studyPlans.find((planEntry) => planEntry.id === editingStudyPlanId)?.contest_id,
          )
        : null,
    [editingStudyPlanId, studyPlans, wizardSelectedContestId],
  )

  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardStep !== 2) return
    if (wizardSearchMode === "career" && !wizardContestCareerFilterId) {
      setWizardContests([])
      setWizardSelectedContestId(null)
      setWizardContestsLoading(false)
      return
    }
    let cancelled = false
    setWizardContestsLoading(true)
    const normalizedQuery = wizardContestSearch.trim()
    const normalizedQueryLower = normalizeSearchText(normalizedQuery)
    fetchPublicContests(
      {
        career_id: wizardContestCareerFilterId ?? undefined,
        is_ai_generated: "false",
        exclude_study_plan_for_me: "true",
        include_contest_id: wizardContestIncludeId ?? undefined,
        q: normalizedQuery || undefined,
        page_size: normalizedQuery ? 60 : undefined,
      },
      { picker: Boolean(normalizedQuery) },
    )
      .then((response) => {
        if (cancelled) return
        const list = response.data ?? response.contests ?? []
        const visibleContests = list.filter((contest) => !isAiGeneratedContest(contest))
        const normalized = visibleContests.map((contest) => buildContestOptionFromListItem(contest))
        const remotelyFiltered = normalizedQueryLower
          ? normalized.filter((contest) =>
              normalizeSearchText(contest.name).includes(normalizedQueryLower),
            )
          : normalized
        setWizardContests(remotelyFiltered)
      })
      .catch((error) => {
        if (cancelled) return
        toast.error(getErrorMessage(error, "Falha ao carregar concursos."))
      })
      .finally(() => {
        if (cancelled) return
        setWizardContestsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    wizardContestSearch,
    wizardContestCareerFilterId,
    wizardContestIncludeId,
    isStudyPlanModalOpen,
    studyPlanView,
    wizardStep,
    wizardSearchMode,
  ])

  // ── Fetch wizard subjects ────────────────────────────────────────────────────
  useEffect(() => {
    if (!isStudyPlanModalOpen || studyPlanView !== "create") return
    if (wizardStep !== 3) return
    if (!wizardSelectedContestId) {
      setWizardSubjects([])
      setWizardSubjectsLoading(false)
      return
    }
    let cancelled = false
    setWizardSubjectsLoading(true)
    setWizardSubjects([])
    fetchSubjects(
      { contest_id: wizardSelectedContestId, all_subjects: "1" },
      { cache: "no-store" },
    )
      .then((response) => {
        if (cancelled) return
        const list = Array.isArray(response.subjects) ? response.subjects : []
        const normalized = list.map((subject) => ({
          id: subject.id,
          name: subject.name,
          color: normalizeHexColor(subject.color) ?? undefined,
        }))
        setWizardSubjects(normalized)
      })
      .catch((error) => {
        if (cancelled) return
        toast.error(getErrorMessage(error, "Falha ao carregar matérias."))
      })
      .finally(() => {
        if (cancelled) return
        setWizardSubjectsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    wizardSelectedContestId,
    wizardSelectedCareerId,
    isStudyPlanModalOpen,
    studyPlanView,
    wizardStep,
  ])

  // ── Visible count resets ─────────────────────────────────────────────────────
  useEffect(() => {
    setWizardCareerVisibleCount(WIZARD_GRID_PAGE_SIZE)
  }, [wizardCareerSearch, wizardCareers.length])

  useEffect(() => {
    setWizardContestVisibleCount(WIZARD_GRID_PAGE_SIZE)
  }, [wizardContestSearch, wizardContests.length, wizardContestCareerFilterId])

  useEffect(() => {
    setWizardSubjectVisibleCount(WIZARD_GRID_PAGE_SIZE)
  }, [wizardSubjectSearch, wizardSubjects.length, wizardSelectedContestId])

  // ── Sync selected subjects → subject plans ───────────────────────────────────
  useEffect(() => {
    if (!wizardSelectedSubjectIds.length) {
      setWizardSubjectPlans([])
      return
    }
    setWizardSubjectPlans((prev) => {
      const existingMap = new Map(prev.map((plan) => [plan.id, plan]))
      const selectedSubjects = wizardSelectedSubjectIds
        .map((subjectId) => {
          const existing = existingMap.get(subjectId)
          const subject = wizardSubjects.find((entry) => entry.id === subjectId)
          if (subject) return { subject, existing }
          if (existing) {
            return {
              subject: {
                id: existing.id,
                name: existing.name,
                color: normalizeHexColor(existing.color) ?? existing.color,
              } satisfies SubjectOption,
              existing,
            }
          }
          return null
        })
        .filter(
          (entry): entry is { subject: SubjectOption; existing: StudyPlanSubject | undefined } =>
            Boolean(entry),
        )

      if (!selectedSubjects.length) {
        return prev.filter((plan) => wizardSelectedSubjectIds.includes(plan.id))
      }

      const resolvedColors = assignDistinctSubjectColors(
        selectedSubjects.map(({ subject, existing }) => ({
          id: subject.id,
          color: existing?.color ?? subject.color,
        })),
      )

      return selectedSubjects.map(({ subject, existing }) => {
        const color = resolvedColors.get(subject.id) ?? subject.color ?? "#6366f1"
        if (existing) {
          return { ...existing, color: normalizeHexColor(color) ?? color }
        }
        return {
          id: subject.id,
          name: subject.name,
          color: normalizeHexColor(color) ?? color,
          difficulty: undefined,
          weight: undefined,
          goals: [createEmptyStudyGoal()],
        } satisfies StudyPlanSubject
      })
    })
  }, [wizardSelectedSubjectIds, wizardSubjects])

  // ── Sync expandedSubjectPlanIds when plans change ────────────────────────────
  useEffect(() => {
    setExpandedSubjectPlanIds((prev) => {
      const valid = prev.filter((id) => wizardSubjectPlans.some((plan) => plan.id === id))
      if (!wizardSubjectPlans.length) return []
      if (valid.length) return valid
      return [wizardSubjectPlans[0].id]
    })
  }, [wizardSubjectPlans])

  // ── Sync auto subject config when selection changes ──────────────────────────
  useEffect(() => {
    setWizardAutoSubjectConfig((prev) => {
      if (!wizardSelectedSubjectIds.length) return {}
      const next: Record<string, WizardAutoSubjectConfig> = {}
      wizardSelectedSubjectIds.forEach((subjectId) => {
        next[subjectId] = prev[subjectId] ?? { difficulty: 3, weight: 3 }
      })
      return next
    })
  }, [wizardSelectedSubjectIds])

  // ── Cap weekly hours to real achievable hours ────────────────────────────────
  const automaticRealWeekHours = useMemo(() => {
    const selectedDayKeys = wizardAutoStudyDays
      .map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day])
      .filter((day): day is AvailabilityDayKey => Boolean(day))
    if (!selectedDayKeys.length) return 0

    const mappedTotal = selectedDayKeys.reduce(
      (sum, day) => sum + Number(wizardAutoDayHoursByDay[day] ?? 0),
      0,
    )
    if (mappedTotal > 0) {
      return Math.round(mappedTotal * 10) / 10
    }

    const dailyHours = parsePositiveNumber(wizardAutoDailyHours)
    if (!dailyHours) return 0
    return Math.round(dailyHours * selectedDayKeys.length * 10) / 10
  }, [wizardAutoDailyHours, wizardAutoDayHoursByDay, wizardAutoStudyDays])

  useEffect(() => {
    if (wizardPlanMode !== "automatic" || !automaticRealWeekHours) return
    setWizardAutoWeeklyHours((previous) => {
      const current = parsePositiveNumber(previous)
      if (!current || current > automaticRealWeekHours) {
        return formatHoursInput(automaticRealWeekHours)
      }
      return previous
    })
  }, [wizardPlanMode, automaticRealWeekHours])

  // ── Automatic preview effect ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    if (wizardPlanMode !== "automatic") {
      setAutomaticPreviewPlan(null)
      setAutomaticPreviewError(null)
      setAutomaticPreviewLoading(false)
      return
    }

    if (wizardStep < 6) return

    const subjectsPayload = buildAutomaticPreviewSubjectsPayload()
    const dailyHours = parsePositiveNumber(wizardAutoDailyHours)
    const weeklyHours = parsePositiveNumber(wizardAutoWeeklyHours)
    const studyDays = wizardAutoStudyDays.slice().sort((a, b) => a - b)

    if (!subjectsPayload.length || !dailyHours || !weeklyHours || !studyDays.length) {
      setAutomaticPreviewPlan(null)
      setAutomaticPreviewError(null)
      setAutomaticPreviewLoading(false)
      return
    }

    const previewPayload: StudyPlanAutomaticPreviewRequest = {
      id: editingStudyPlanId ?? undefined,
      name: "Plano de estudos",
      career_id: wizardSelectedCareerId ?? undefined,
      contest_id: wizardSelectedContestId ?? undefined,
      auto_config: {
        daily_hours: dailyHours,
        weekly_hours: weeklyHours,
        study_days: studyDays,
        preferred_window: wizardAutoPreferredWindow,
        block_duration_minutes: clampAvailabilityBlockDuration(wizardAutoBlockDuration),
        spaced_reviews_enabled: wizardAutoSpacedReviewsEnabled,
        biweekly_mock_exams_enabled: wizardAutoBiweeklyMockExamsEnabled,
      },
      auto_subjects: subjectsPayload,
    }

    const timer = window.setTimeout(async () => {
      setAutomaticPreviewLoading(true)
      setAutomaticPreviewError(null)
      try {
        const response = await previewStudyPlan(previewPayload)
        if (cancelled) return
        setAutomaticPreviewPlan(
          response?.data ? normalizeStudyPlanSubjectPalette(response.data) : null,
        )
      } catch (error) {
        if (cancelled) return
        setAutomaticPreviewPlan(null)
        setAutomaticPreviewError(
          getErrorMessage(error, "Não foi possível gerar o planejamento automático."),
        )
      } finally {
        if (!cancelled) {
          setAutomaticPreviewLoading(false)
        }
      }
    }, 220)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    wizardPlanMode,
    wizardStep,
    wizardSelectedSubjectIds,
    wizardSubjects,
    wizardAutoSubjectConfig,
    wizardAutoDailyHours,
    wizardAutoWeeklyHours,
    wizardAutoStudyDays,
    wizardAutoPreferredWindow,
    wizardAutoBlockDuration,
    wizardAutoSpacedReviewsEnabled,
    wizardAutoBiweeklyMockExamsEnabled,
    wizardSelectedCareerId,
    wizardSelectedContestId,
    editingStudyPlanId,
  ])

  // ── Derived values ───────────────────────────────────────────────────────────

  const wizardFilteredCareers = useMemo(() => wizardCareers, [wizardCareers])
  const wizardFilteredContests = useMemo(() => wizardContests, [wizardContests])
  const wizardFilteredSubjects = useMemo(() => {
    const query = wizardSubjectSearch.trim().toLowerCase()
    if (!query) return wizardSubjects
    return wizardSubjects.filter((subject) => subject.name.toLowerCase().includes(query))
  }, [wizardSubjects, wizardSubjectSearch])

  const wizardVisibleCareers = useMemo(
    () => wizardFilteredCareers.slice(0, wizardCareerVisibleCount),
    [wizardFilteredCareers, wizardCareerVisibleCount],
  )
  const wizardVisibleContests = useMemo(
    () => wizardFilteredContests.slice(0, wizardContestVisibleCount),
    [wizardFilteredContests, wizardContestVisibleCount],
  )
  const wizardVisibleSubjects = useMemo(
    () => wizardFilteredSubjects.slice(0, wizardSubjectVisibleCount),
    [wizardFilteredSubjects, wizardSubjectVisibleCount],
  )
  const wizardHasMoreCareers = wizardCareerVisibleCount < wizardFilteredCareers.length
  const wizardHasMoreContests = wizardContestVisibleCount < wizardFilteredContests.length
  const wizardHasMoreSubjects = wizardSubjectVisibleCount < wizardFilteredSubjects.length

  const wizardSelectedSubjectsPreview = useMemo(() => {
    const visible = wizardSubjectPlans.slice(0, 5)
    const remaining = Math.max(0, wizardSubjectPlans.length - visible.length)
    return { visible, remaining }
  }, [wizardSubjectPlans])

  const wizardSelectedCareerName = useMemo(() => {
    if (!wizardSelectedCareerId) return null
    return (
      wizardCareers.find((career) => career.id === wizardSelectedCareerId)?.name ??
      careers.find((career) => career.id === wizardSelectedCareerId)?.name ??
      null
    )
  }, [careers, wizardCareers, wizardSelectedCareerId])

  const wizardSelectedContestName = useMemo(() => {
    if (!wizardSelectedContestId) return null
    return wizardContests.find((contest) => contest.id === wizardSelectedContestId)?.name ?? null
  }, [wizardContests, wizardSelectedContestId])

  const wizardVisibleSteps = STUDY_WIZARD_STEPS_DIRECT_CONTEST
  const wizardVisibleStepLabel =
    wizardVisibleSteps.find((step) => step.step === wizardStep)?.label ?? "Planejamento"

  const wizardContestExamDate = useMemo(() => {
    if (!wizardSelectedContestId) return null
    return (
      wizardContests.find((contest) => contest.id === wizardSelectedContestId)?.examDate ?? null
    )
  }, [wizardContests, wizardSelectedContestId])

  const wizardContestExamDay = useMemo(
    () => parseDateOnly(wizardContestExamDate),
    [wizardContestExamDate],
  )
  const wizardContestExamLabel = useMemo(
    () => formatDateLabel(wizardContestExamDate),
    [wizardContestExamDate],
  )
  const wizardIsExamDatePast = useMemo(() => {
    if (!wizardContestExamDay) return false
    return startOfDay(wizardContestExamDay) < startOfDay(new Date())
  }, [wizardContestExamDay])
  const wizardCanLimitToExamDate = Boolean(wizardContestExamDay) && !wizardIsExamDatePast
  const wizardExamDateHint = useMemo(() => {
    if (!wizardSelectedContestId) return "Selecione um concurso para habilitar."
    if (!wizardContestExamLabel) return "Concurso sem data de prova definida."
    if (wizardIsExamDatePast) return "A data da prova já passou."
    return `Prova em ${wizardContestExamLabel}.`
  }, [wizardContestExamLabel, wizardIsExamDatePast, wizardSelectedContestId])

  const wizardShowSearchModeSelector = false
  const wizardStepLoadingLabel = useMemo(() => {
    if (wizardSaving) return "Salvando planejamento..."
    if (wizardSelectAllSubjectsLoading) return "Carregando matérias..."
    if (wizardStep === 3 && wizardSubjectsLoading) return "Buscando matérias..."
    return null
  }, [
    wizardSaving,
    wizardSelectAllSubjectsLoading,
    wizardStep,
    wizardSubjectsLoading,
  ])
  const wizardNavigationLocked = Boolean(wizardStepLoadingLabel)

  const wizardAvailabilityReady = useMemo(() => {
    if (wizardPlanMode !== "automatic") return true
    const dailyHours = parsePositiveNumber(wizardAutoDailyHours)
    const weeklyHours = parsePositiveNumber(wizardAutoWeeklyHours)
    return Boolean(
      dailyHours && weeklyHours && wizardAutoStudyDays.length > 0 && automaticRealWeekHours > 0,
    )
  }, [
    wizardPlanMode,
    wizardAutoDailyHours,
    wizardAutoWeeklyHours,
    wizardAutoStudyDays,
    automaticRealWeekHours,
  ])

  const wizardSaveDisabled = useMemo(() => {
    if (wizardSaving || !wizardPlanMode) return true
    if (!wizardSelectedContestId) return true
    if (!wizardSelectedSubjectIds.length) return true
    if (wizardPlanMode === "automatic" && !wizardAutoStudyDays.length) return true
    return false
  }, [
    wizardSaving,
    wizardPlanMode,
    wizardSelectedContestId,
    wizardSelectedSubjectIds.length,
    wizardAutoStudyDays.length,
  ])

  const wizardAvailabilityHoursPerDay = useMemo(() => {
    const parsed = parsePositiveNumber(wizardAutoDailyHours)
    if (!parsed) return AUTO_DEFAULT_DAILY_HOURS
    return clampNumber(Math.round(parsed * 10) / 10, 1, 12)
  }, [wizardAutoDailyHours])

  const wizardSelectedAvailabilityDays = useMemo<AvailabilityDayKey[]>(
    () =>
      wizardAutoStudyDays
        .map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day])
        .filter((day): day is AvailabilityDayKey => Boolean(day)),
    [wizardAutoStudyDays],
  )
  const wizardAvailabilityDayHours = useMemo(
    () =>
      wizardSelectedAvailabilityDays.reduce((acc, day) => {
        acc[day] = clampNumber(
          Number(wizardAutoDayHoursByDay[day] ?? wizardAvailabilityHoursPerDay),
          1,
          12,
        )
        return acc
      }, {} as Partial<Record<AvailabilityDayKey, number>>),
    [wizardAutoDayHoursByDay, wizardAvailabilityHoursPerDay, wizardSelectedAvailabilityDays],
  )
  const wizardAvailabilityPreferredWindow = useMemo<AvailabilityPreferredWindow>(
    () => wizardAutoPreferredWindow,
    [wizardAutoPreferredWindow],
  )
  const wizardAvailabilityBlockDuration = useMemo(
    () => clampAvailabilityBlockDuration(wizardAutoBlockDuration),
    [wizardAutoBlockDuration],
  )

  const wizardPrioritySubjects = useMemo(
    () =>
      wizardSelectedSubjectIds
        .map((subjectId) => wizardSubjects.find((subject) => subject.id === subjectId))
        .filter((subject): subject is SubjectOption => Boolean(subject)),
    [wizardSelectedSubjectIds, wizardSubjects],
  )

  const wizardSubjectPriorityDefaults = useMemo<SubjectPriority[]>(
    () =>
      wizardPrioritySubjects.map((subject) => {
        const cfg = wizardAutoSubjectConfig[subject.id] ?? { difficulty: 3, weight: 3 }
        return {
          id: subject.id,
          name: subject.name,
          difficulty: clampNumber(Math.round(cfg.difficulty), 1, 5),
          weight: clampNumber(Math.round(cfg.weight), 1, 5),
        }
      }),
    [wizardPrioritySubjects, wizardAutoSubjectConfig],
  )

  const wizardFooterBackLabel = useMemo(() => {
    if (wizardStep === 2) return null
    if (wizardStep === 3) return "Voltar"
    if (wizardStep === 4) return "Voltar"
    if (wizardStep === 5) return "Voltar"
    if (wizardStep === 6) return "Voltar"
    return null
  }, [wizardStep])

  const wizardFooterPrimaryLabel = useMemo(() => {
    if (wizardStep === 2) return "Continuar"
    if (wizardStep === 3) return wizardSelectAllSubjectsLoading ? "Carregando..." : "Continuar"
    if (wizardStep === 4) return "Continuar"
    if (wizardStep === 5) return "Continuar"
    if (wizardStep === 6) return wizardSaving ? "Salvando..." : "Salvar"
    return null
  }, [wizardStep, wizardSelectAllSubjectsLoading, wizardSaving])

  const wizardFooterPrimaryDisabled = useMemo(() => {
    if (wizardNavigationLocked) return true
    if (wizardStep === 2) return !wizardSelectedContestId
    if (wizardStep === 3) return !wizardSelectedSubjectIds.length || wizardSelectAllSubjectsLoading
    if (wizardStep === 4) return !wizardPlanMode
    if (wizardStep === 5) return !wizardAvailabilityReady
    if (wizardStep === 6) return wizardSaveDisabled
    return true
  }, [
    wizardStep,
    wizardNavigationLocked,
    wizardSelectedContestId,
    wizardSelectedSubjectIds.length,
    wizardSelectAllSubjectsLoading,
    wizardPlanMode,
    wizardAvailabilityReady,
    wizardSaveDisabled,
  ])

  // ── Internal helpers ─────────────────────────────────────────────────────────

  function buildAutomaticPreviewSubjectsPayload(): StudyPlanAutoSubject[] {
    return wizardSelectedSubjectIds
      .map((subjectId) => wizardSubjects.find((subject) => subject.id === subjectId))
      .filter((subject): subject is SubjectOption => Boolean(subject))
      .map((subject) => {
        const config = wizardAutoSubjectConfig[subject.id] ?? { difficulty: 3, weight: 3 }
        return {
          id: subject.id,
          name: sanitizeAutoSubjectName(subject.name),
          color: normalizeHexColor(subject.color) ?? null,
          difficulty: clampNumber(Math.round(config.difficulty), 1, 5),
          weight: clampNumber(Math.round(config.weight), 1, 5),
        }
      })
  }

  // ── Handlers ─────────────────────────────────────────────────────────────────

  const resetStudyPlanWizard = () => {
    setWizardSearchMode("contest")
    setWizardModeSelectionDone(true)
    setWizardSearchModeCarouselIndex(1)
    setWizardStrategyCarouselIndex(0)
    setWizardStep(2)
    setWizardVisitedSteps([2])
    setWizardPlanMode(DEFAULT_WIZARD_PLAN_MODE)
    setWizardAutoDailyHours(String(AUTO_DEFAULT_DAILY_HOURS))
    setWizardAutoWeeklyHours(String(AUTO_DEFAULT_WEEKLY_HOURS))
    setWizardAutoStudyDays([...AUTO_DEFAULT_STUDY_DAYS])
    setWizardAutoDayHoursByDay(
      buildAvailabilityDayHoursMap(
        AUTO_DEFAULT_STUDY_DAYS.map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day]).filter(
          (day): day is AvailabilityDayKey => Boolean(day),
        ),
        AUTO_DEFAULT_DAILY_HOURS,
      ),
    )
    setWizardAutoPreferredWindow(DEFAULT_AVAILABILITY_PREFERRED_WINDOW)
    setWizardAutoBlockDuration(DEFAULT_AVAILABILITY_BLOCK_DURATION)
    setWizardAutoSpacedReviewsEnabled(true)
    setWizardAutoBiweeklyMockExamsEnabled(false)
    setWizardAutoSubjectConfig({})
    setWizardCareerSearch("")
    setWizardContestSearch("")
    setWizardSubjectSearch("")
    setWizardSelectedCareerId(null)
    setWizardSelectedContestId(null)
    setWizardSelectedSubjectIds([])
    setWizardSelectAllSubjects(false)
    setWizardSelectAllSubjectsLoading(false)
    setWizardCareers([])
    setWizardContests([])
    setWizardSubjects([])
    setWizardCareersLoading(false)
    setWizardContestsLoading(false)
    setWizardSubjectsLoading(false)
    setWizardSubjectPlans([])
    setAutomaticPreviewPlan(null)
    setAutomaticPreviewError(null)
    setAutomaticPreviewLoading(false)
  }

  const handleStartStudyPlanCreation = () => {
    resetStudyPlanWizard()
    setEditingStudyPlanId(null)
    setStudyPlanView("create")
  }

  const handleWizardSearchModeChange = (_nextMode: StudyPlanWizardSearchMode) => {
    setWizardModeSelectionDone(true)
    setWizardSearchMode("contest")
    setWizardSearchModeCarouselIndex(1)
    setWizardVisitedSteps([2])
    setWizardCareersLoading(false)
    setWizardContestsLoading(true)
    if (wizardStep < 2) setWizardStep(2)
  }

  const handleWizardFooterBack = () => {
    if (wizardStep === 2) {
      setWizardContestsLoading(false)
      setStudyPlanView("list")
      return
    }
    if (wizardStep === 3) {
      setWizardSubjectsLoading(false)
      setWizardStep(2)
      return
    }
    if (wizardStep === 4) {
      setWizardStep(3)
      return
    }
    if (wizardStep === 5) {
      setWizardStep(4)
      return
    }
    if (wizardStep === 6) {
      setWizardStep(wizardPlanMode === "automatic" ? 5 : 4)
    }
  }

  const handleWizardFooterPrimary = () => {
    if (wizardStep === 2) {
      setWizardSubjectsLoading(true)
      setWizardStep(3)
      return
    }
    if (wizardStep === 3) {
      setWizardPlanMode(DEFAULT_WIZARD_PLAN_MODE)
      setWizardStrategyCarouselIndex(1)
      setWizardStep(4)
      return
    }
    if (wizardStep === 4) {
      setWizardStep(wizardPlanMode === "automatic" ? 5 : 6)
      return
    }
    if (wizardStep === 5) {
      setWizardStep(6)
      return
    }
    if (wizardStep === 6) {
      void handleSaveStudyPlan()
    }
  }

  const handleWizardCareerSelect = (careerId: string) => {
    setWizardSelectedCareerId(careerId)
    setWizardSelectedContestId(null)
    setWizardSelectedSubjectIds([])
    setWizardSelectAllSubjects(false)
    setWizardSelectAllSubjectsLoading(false)
    setWizardContests([])
    setWizardSubjects([])
    setWizardSubjectPlans([])
    setAutomaticPreviewPlan(null)
    setAutomaticPreviewError(null)
    setWizardPlanMode(DEFAULT_WIZARD_PLAN_MODE)
    setWizardAutoStudyDays([...AUTO_DEFAULT_STUDY_DAYS])
    setWizardAutoDayHoursByDay(
      buildAvailabilityDayHoursMap(
        AUTO_DEFAULT_STUDY_DAYS.map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day]).filter(
          (day): day is AvailabilityDayKey => Boolean(day),
        ),
        AUTO_DEFAULT_DAILY_HOURS,
      ),
    )
    setWizardAutoPreferredWindow(DEFAULT_AVAILABILITY_PREFERRED_WINDOW)
    setWizardAutoBlockDuration(DEFAULT_AVAILABILITY_BLOCK_DURATION)
    setWizardAutoSpacedReviewsEnabled(true)
    setWizardAutoBiweeklyMockExamsEnabled(false)
    setWizardAutoSubjectConfig({})
    setWizardVisitedSteps([2])
    setWizardContestSearch("")
    setWizardSubjectSearch("")
    setWizardContestsLoading(true)
    setWizardStep(2)
  }

  const handleWizardContestSelect = (contestId: string) => {
    const selectedContest = wizardContests.find((contest) => contest.id === contestId) ?? null
    setWizardSelectedContestId(contestId)
    if (selectedContest?.careerId) {
      setWizardSelectedCareerId(selectedContest.careerId)
    }
    setWizardSelectedSubjectIds([])
    setWizardSelectAllSubjects(false)
    setWizardSelectAllSubjectsLoading(false)
    setWizardSubjects([])
    setWizardSubjectPlans([])
    setAutomaticPreviewPlan(null)
    setAutomaticPreviewError(null)
    setWizardPlanMode(DEFAULT_WIZARD_PLAN_MODE)
    setWizardAutoStudyDays([...AUTO_DEFAULT_STUDY_DAYS])
    setWizardAutoDayHoursByDay(
      buildAvailabilityDayHoursMap(
        AUTO_DEFAULT_STUDY_DAYS.map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day]).filter(
          (day): day is AvailabilityDayKey => Boolean(day),
        ),
        AUTO_DEFAULT_DAILY_HOURS,
      ),
    )
    setWizardAutoPreferredWindow(DEFAULT_AVAILABILITY_PREFERRED_WINDOW)
    setWizardAutoBlockDuration(DEFAULT_AVAILABILITY_BLOCK_DURATION)
    setWizardAutoSpacedReviewsEnabled(true)
    setWizardAutoBiweeklyMockExamsEnabled(false)
    setWizardAutoSubjectConfig({})
    setWizardVisitedSteps([2])
    setWizardSubjectSearch("")
    setWizardSubjectsLoading(false)
  }

  const toggleWizardSubject = (subjectId: string) => {
    if (wizardSelectAllSubjectsLoading) return
    if (wizardSelectAllSubjects) {
      setWizardSelectAllSubjects(false)
    }
    setWizardSelectedSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((entry) => entry !== subjectId)
        : [...prev, subjectId],
    )
  }

  const handleSelectAllWizardSubjects = async () => {
    if (wizardSelectAllSubjectsLoading) return
    if (wizardSelectAllSubjects) {
      setWizardSelectAllSubjects(false)
      setWizardSelectedSubjectIds([])
      return
    }
    if (!wizardSelectedContestId) return
    setWizardSelectAllSubjectsLoading(true)
    try {
      const pageSize = 100
      const subjectsMap = new Map<string, SubjectOption>()
      const loadPagedSubjects = async (baseParams: URLSearchParams) => {
        let page = 1
        let hasMore = true
        while (hasMore) {
          const params = new URLSearchParams(baseParams.toString())
          params.set("page", String(page))
          params.set("page_size", String(pageSize))
          const response = await fetchSubjects(
            {
              contest_id: params.get("contest_id") ?? "",
              all_subjects: params.get("all_subjects") ?? "1",
              page,
              page_size: pageSize,
            },
            { cache: "no-store" },
          )
          const list = Array.isArray(response.subjects) ? response.subjects : []
          list.forEach((subject) => {
            const color = normalizeHexColor(subject.color) ?? undefined
            if (!subjectsMap.has(subject.id)) {
              subjectsMap.set(subject.id, { id: subject.id, name: subject.name, color })
              return
            }
            const current = subjectsMap.get(subject.id)
            if (current && !current.color && color) {
              subjectsMap.set(subject.id, { ...current, color })
            }
          })
          const fallbackHasMore = list.length >= pageSize
          hasMore = response.has_more ?? fallbackHasMore
          if (hasMore) page += 1
        }
      }

      const allByContest = new URLSearchParams({
        contest_id: wizardSelectedContestId,
        all_subjects: "1",
      })
      await loadPagedSubjects(allByContest)

      if (!subjectsMap.size && wizardSelectedCareerId) {
        const fallbackCareerOnly = new URLSearchParams({
          all_subjects: "1",
          career_id: wizardSelectedCareerId,
        })
        await loadPagedSubjects(fallbackCareerOnly)
      }

      const nextSubjects = Array.from(subjectsMap.values())
      if (!nextSubjects.length) {
        setWizardSelectAllSubjects(false)
        setWizardSelectedSubjectIds([])
        toast.error("Não encontramos matérias para este concurso.")
        return
      }
      setWizardSubjects(nextSubjects)
      setWizardSelectedSubjectIds(nextSubjects.map((subject) => subject.id))
      setWizardSelectAllSubjects(true)
      setWizardStep(4)
    } catch (error) {
      toast.error(getErrorMessage(error, "Falha ao carregar todas as matérias."))
    } finally {
      setWizardSelectAllSubjectsLoading(false)
    }
  }

  const toggleSubjectPlanCollapse = (subjectId: string) => {
    setExpandedSubjectPlanIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((entry) => entry !== subjectId)
        : [...prev, subjectId],
    )
  }

  const updateWizardSubjectColor = (subjectId: string, color: string) => {
    setWizardSubjectPlans((prev) =>
      prev.map((planEntry) =>
        planEntry.id === subjectId ? { ...planEntry, color } : planEntry,
      ),
    )
  }

  const updateWizardGoal = (subjectId: string, goalId: string, patch: Partial<StudyPlanGoal>) => {
    setWizardSubjectPlans((prev) =>
      prev.map((planEntry) => {
        if (planEntry.id !== subjectId) return planEntry
        return {
          ...planEntry,
          goals: planEntry.goals.map((goal) =>
            goal.id === goalId ? { ...goal, ...patch } : goal,
          ),
        }
      }),
    )
  }

  const handleAddWizardGoal = (subjectId: string) => {
    setWizardSubjectPlans((prev) =>
      prev.map((planEntry) =>
        planEntry.id === subjectId
          ? { ...planEntry, goals: [...planEntry.goals, createEmptyStudyGoal()] }
          : planEntry,
      ),
    )
  }

  const handleRemoveWizardGoal = (subjectId: string, goalId: string) => {
    setWizardSubjectPlans((prev) =>
      prev.map((planEntry) => {
        if (planEntry.id !== subjectId) return planEntry
        if (planEntry.goals.length <= 1) return planEntry
        return {
          ...planEntry,
          goals: planEntry.goals.filter((goal) => goal.id !== goalId),
        }
      }),
    )
  }

  const toggleWizardGoalDay = (subjectId: string, goalId: string, day: number) => {
    setWizardSubjectPlans((prev) =>
      prev.map((planEntry) => {
        if (planEntry.id !== subjectId) return planEntry
        return {
          ...planEntry,
          goals: planEntry.goals.map((goal) => {
            if (goal.id !== goalId) return goal
            const hasDay = goal.cycle_days.includes(day)
            const nextDays = hasDay
              ? goal.cycle_days.filter((entry) => entry !== day)
              : [...goal.cycle_days, day]
            return { ...goal, cycle_days: nextDays.length ? nextDays : [day] }
          }),
        }
      }),
    )
  }

  const handleWizardAvailabilityChange = (data: {
    hoursPerDay: number
    selectedDays: AvailabilityDayKey[]
    totalWeeklyHours: number
    dayHoursByDay: Partial<Record<AvailabilityDayKey, number>>
    preferredWindow: AvailabilityPreferredWindow
    blockDuration: number
    spacedReviewsEnabled: boolean
    biweeklyMockExamsEnabled: boolean
  }) => {
    const nextDailyHours = formatHoursInput(data.hoursPerDay)
    const nextWeeklyHours = formatHoursInput(data.totalWeeklyHours)
    const mappedDays = data.selectedDays
      .map((day) => AVAILABILITY_DAY_TO_WEEKDAY[day])
      .filter((day): day is number => Number.isFinite(day))
      .sort((a, b) => a - b)
    const nextDayHoursByDay = data.selectedDays.reduce((acc, day) => {
      acc[day] = clampNumber(Number(data.dayHoursByDay[day] ?? data.hoursPerDay), 1, 12)
      return acc
    }, {} as Partial<Record<AvailabilityDayKey, number>>)
    setWizardAutoDailyHours((previous) => (previous === nextDailyHours ? previous : nextDailyHours))
    setWizardAutoWeeklyHours((previous) =>
      previous === nextWeeklyHours ? previous : nextWeeklyHours,
    )
    setWizardAutoStudyDays((previous) =>
      previous.length === mappedDays.length &&
      previous.every((entry, index) => entry === mappedDays[index])
        ? previous
        : mappedDays,
    )
    setWizardAutoDayHoursByDay((previous) => {
      const previousEntries = Object.entries(previous)
      const nextEntries = Object.entries(nextDayHoursByDay)
      if (
        previousEntries.length === nextEntries.length &&
        nextEntries.every(([day, hours]) => previous[day as AvailabilityDayKey] === hours)
      ) {
        return previous
      }
      return nextDayHoursByDay
    })
    setWizardAutoPreferredWindow((previous) =>
      previous === data.preferredWindow ? previous : data.preferredWindow,
    )
    setWizardAutoBlockDuration((previous) => {
      const nextDuration = clampAvailabilityBlockDuration(data.blockDuration)
      return previous === nextDuration ? previous : nextDuration
    })
    setWizardAutoSpacedReviewsEnabled((previous) =>
      previous === data.spacedReviewsEnabled ? previous : data.spacedReviewsEnabled,
    )
    setWizardAutoBiweeklyMockExamsEnabled((previous) =>
      previous === data.biweeklyMockExamsEnabled ? previous : data.biweeklyMockExamsEnabled,
    )
  }

  const handleWizardSubjectPrioritiesChange = (priorities: SubjectPriority[]) => {
    const byId = new Map(
      priorities
        .filter((entry) => (entry.id ?? "").trim().length > 0)
        .map((entry) => [(entry.id ?? "").trim(), entry]),
    )
    setWizardAutoSubjectConfig((previous) => {
      const next = { ...previous }
      wizardPrioritySubjects.forEach((subject) => {
        const matched = byId.get(subject.id)
        if (!matched) return
        next[subject.id] = {
          difficulty: clampNumber(Math.round(matched.difficulty), 1, 5),
          weight: clampNumber(Math.round(matched.weight), 1, 5),
        }
      })
      return next
    })
  }

  const handleEditStudyPlan = (planId: string) => {
    const planEntry = studyPlans.find((planItem) => planItem.id === planId)
    if (!planEntry) return
    const buildMode: StudyPlanBuildMode =
      planEntry.build_mode === "automatic" ? "automatic" : "manual"
    const editableSubjects = planEntry.subjects.map((subject) => ({
      ...subject,
      goals: subject.goals.map((goal) => ({ ...goal, cycle_days: [...goal.cycle_days] })),
    }))
    const sourceAutoSubjects =
      Array.isArray(planEntry.auto_subjects) && planEntry.auto_subjects.length
        ? planEntry.auto_subjects
        : editableSubjects.map((subject) => ({
            id: subject.id,
            name: subject.name,
            color: subject.color,
            difficulty: subject.difficulty,
            weight: subject.weight,
          }))
    const editableSubjectOptions: SubjectOption[] = sourceAutoSubjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      color: normalizeHexColor(subject.color) ?? undefined,
    }))
    const autoConfigMap: Record<string, WizardAutoSubjectConfig> = {}
    sourceAutoSubjects.forEach((subject) => {
      autoConfigMap[subject.id] = {
        difficulty: clampNumber(Math.round(Number(subject.difficulty ?? 3)), 1, 5),
        weight: clampNumber(Math.round(Number(subject.weight ?? 3)), 1, 5),
      }
    })
    resetStudyPlanWizard()
    setEditingStudyPlanId(planEntry.id)
    setWizardSelectedCareerId(planEntry.career_id ?? null)
    setWizardSelectedContestId(planEntry.contest_id ?? null)
    setWizardSubjects(editableSubjectOptions)
    setWizardSelectedSubjectIds(sourceAutoSubjects.map((subject) => subject.id))
    setWizardPlanMode(buildMode)
    setWizardSubjectPlans(editableSubjects)
    setWizardAutoSubjectConfig(autoConfigMap)
    setWizardAutoDailyHours(String(planEntry.auto_config?.daily_hours ?? AUTO_DEFAULT_DAILY_HOURS))
    setWizardAutoWeeklyHours(
      String(planEntry.auto_config?.weekly_hours ?? AUTO_DEFAULT_WEEKLY_HOURS),
    )
    const loadedStudyDays =
      Array.isArray(planEntry.auto_config?.study_days) && planEntry.auto_config.study_days.length
        ? [...planEntry.auto_config.study_days].sort((a, b) => a - b)
        : [...AUTO_DEFAULT_STUDY_DAYS]
    setWizardAutoStudyDays(loadedStudyDays)
    setWizardAutoDayHoursByDay(
      buildAvailabilityDayHoursMap(
        loadedStudyDays
          .map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day])
          .filter((day): day is AvailabilityDayKey => Boolean(day)),
        Number(planEntry.auto_config?.daily_hours ?? AUTO_DEFAULT_DAILY_HOURS),
      ),
    )
    setWizardAutoPreferredWindow(
      planEntry.auto_config?.preferred_window ??
        inferPreferredWindowFromSessions(planEntry.sessions),
    )
    setWizardAutoBlockDuration(
      planEntry.auto_config?.block_duration_minutes != null
        ? clampAvailabilityBlockDuration(planEntry.auto_config.block_duration_minutes)
        : inferBlockDurationFromPlan(planEntry),
    )
    setWizardAutoSpacedReviewsEnabled(planEntry.auto_config?.spaced_reviews_enabled ?? true)
    setWizardAutoBiweeklyMockExamsEnabled(
      planEntry.auto_config?.biweekly_mock_exams_enabled ?? false,
    )
    setAutomaticPreviewPlan(
      buildMode === "automatic" ? normalizeStudyPlanSubjectPalette(planEntry) : null,
    )
    setAutomaticPreviewError(null)
    setStudyPlanView("create")
    setWizardVisitedSteps(
      buildMode === "automatic"
        ? ([2, 3, 4, 5, 6] as StudyPlanWizardStep[])
        : ([2, 3, 4, 6] as StudyPlanWizardStep[]),
    )
    setWizardStep(6)
  }

  const handleSaveStudyPlan = async () => {
    if (!wizardSelectedContestId) {
      toast.error("Selecione um concurso.")
      return
    }
    if (!wizardSelectedSubjectIds.length) {
      toast.error("Selecione ao menos uma matéria.")
      return
    }
    if (!wizardPlanMode) {
      toast.error("Selecione a estratégia de configuração.")
      return
    }
    if (wizardPlanMode === "automatic" && !wizardAutoStudyDays.length) {
      toast.error("Selecione ao menos um dia disponível para estudo.")
      return
    }
    if (wizardPlanMode === "automatic" && automaticPreviewLoading) {
      toast.error("Gerando planejamento automático. Aguarde alguns segundos.")
      return
    }
    if (wizardPlanMode === "automatic" && automaticPreviewError) {
      toast.error(automaticPreviewError)
      return
    }

    const automaticPlans =
      wizardPlanMode === "automatic" ? (automaticPreviewPlan?.subjects ?? []) : []
    const sourcePlans = wizardPlanMode === "automatic" ? automaticPlans : wizardSubjectPlans
    if (!sourcePlans.length) {
      toast.error("Não foi possível gerar o planejamento. Revise as configurações.")
      return
    }

    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/
    const hasInvalidScheduleGoal =
      wizardPlanMode === "manual" &&
      sourcePlans.some((subject) =>
        subject.goals.some((goal) => {
          if (goal.type !== "horarios") return false
          const start = goal.start_time?.trim() || ""
          const end = goal.end_time?.trim() || ""
          if (!start && !end) return false
          if (!start || !end) return true
          if (!timePattern.test(start) || !timePattern.test(end)) return true
          return parseTimeToMinutes(end) <= parseTimeToMinutes(start)
        }),
      )
    if (hasInvalidScheduleGoal) {
      toast.error("Preencha um horário válido para metas de horário.")
      return
    }

    setWizardSaving(true)
    try {
      const fallbackPlanName = editingStudyPlanId
        ? studyPlans.find((planEntry) => planEntry.id === editingStudyPlanId)?.name
        : null
      const selectedWizardContest =
        wizardContests.find((contest) => contest.id === wizardSelectedContestId) ?? null
      const selectedWizardCareer =
        wizardCareers.find((career) => career.id === wizardSelectedCareerId) ??
        careers.find((career) => career.id === wizardSelectedCareerId) ??
        null
      const contestName = selectedWizardContest?.name ?? fallbackPlanName ?? "Plano de estudos"

      const normalizeGoalTimeWindow = (goal: StudyPlanGoal) => {
        const rawStart = goal.start_time?.trim() || ""
        const rawEnd = goal.end_time?.trim() || ""
        const fallbackStart = "00:00"
        const fallbackEnd = "00:30"
        const parsedStart = parseTimeToMinutes(rawStart || fallbackStart)
        const parsedEnd = parseTimeToMinutes(rawEnd || fallbackEnd)
        const safeStart = clampNumber(parsedStart, 0, 23 * 60 + 29)
        const safeEnd =
          parsedEnd > safeStart
            ? clampNumber(parsedEnd, safeStart + 1, 23 * 60 + 59)
            : safeStart + 30
        return {
          start_time: formatMinutesToTime(safeStart),
          end_time: formatMinutesToTime(safeEnd),
        }
      }

      const subjectsPayload = sourcePlans.map((subject) => ({
        ...subject,
        goals: subject.goals.map((goal) => ({
          ...goal,
          ...normalizeGoalTimeWindow(goal),
        })),
      }))

      const automaticConfigPayload: StudyPlanAutoConfig | undefined =
        wizardPlanMode === "automatic"
          ? {
              daily_hours: parsePositiveNumber(wizardAutoDailyHours) || 0,
              weekly_hours: parsePositiveNumber(wizardAutoWeeklyHours) || 0,
              study_days: [...wizardAutoStudyDays].sort((a, b) => a - b),
              preferred_window: wizardAutoPreferredWindow,
              block_duration_minutes: wizardAvailabilityBlockDuration,
              spaced_reviews_enabled: wizardAutoSpacedReviewsEnabled,
              biweekly_mock_exams_enabled: wizardAutoBiweeklyMockExamsEnabled,
            }
          : undefined

      const automaticSubjectsPayload =
        wizardPlanMode === "automatic" ? buildAutomaticPreviewSubjectsPayload() : []

      const payload = {
        id: editingStudyPlanId ?? undefined,
        name: contestName,
        career_id: wizardSelectedCareerId,
        contest_id: wizardSelectedContestId,
        subjects: subjectsPayload,
        build_mode: wizardPlanMode,
        auto_config: automaticConfigPayload,
        auto_subjects: automaticSubjectsPayload,
        sessions:
          wizardPlanMode === "automatic" ? (automaticPreviewPlan?.sessions ?? []) : undefined,
        planner_summary:
          wizardPlanMode === "automatic"
            ? (automaticPreviewPlan?.planner_summary ?? null)
            : undefined,
        rotation_subjects:
          wizardPlanMode === "automatic"
            ? (automaticPreviewPlan?.rotation_subjects ?? [])
            : undefined,
      }

      const response = await saveStudyPlan(payload)

      const fallbackPlan: StudyPlan = {
        id: editingStudyPlanId ?? createClientId(),
        name: contestName,
        updated_at: new Date().toISOString(),
        subjects: sourcePlans,
        sessions: wizardPlanMode === "automatic" ? (automaticPreviewPlan?.sessions ?? []) : [],
        build_mode: wizardPlanMode,
        auto_config:
          wizardPlanMode === "automatic"
            ? {
                daily_hours: parsePositiveNumber(wizardAutoDailyHours) || 0,
                weekly_hours: parsePositiveNumber(wizardAutoWeeklyHours) || 0,
                study_days: [...wizardAutoStudyDays].sort((a, b) => a - b),
                preferred_window: wizardAutoPreferredWindow,
                block_duration_minutes: wizardAvailabilityBlockDuration,
                spaced_reviews_enabled: wizardAutoSpacedReviewsEnabled,
                biweekly_mock_exams_enabled: wizardAutoBiweeklyMockExamsEnabled,
              }
            : null,
        auto_subjects:
          wizardPlanMode === "automatic" ? buildAutomaticPreviewSubjectsPayload() : [],
        planner_summary:
          wizardPlanMode === "automatic" ? (automaticPreviewPlan?.planner_summary ?? null) : null,
        rotation_subjects:
          wizardPlanMode === "automatic" ? (automaticPreviewPlan?.rotation_subjects ?? []) : [],
        career_id: wizardSelectedCareerId,
        contest_id: wizardSelectedContestId,
        career_name: selectedWizardCareer?.name ?? null,
        contest_name: selectedWizardContest?.name ?? null,
        career_image_url: selectedWizardCareer?.imageUrl ?? null,
        contest_image_url: selectedWizardContest?.imageUrl ?? null,
        contest_exam_date: selectedWizardContest?.examDate ?? null,
        contest_board_name: selectedWizardContest?.boardName ?? null,
      }

      const persistedPlan = response?.data ?? fallbackPlan
      const savedPlan = normalizeStudyPlanSubjectPalette({
        ...persistedPlan,
        career_name: persistedPlan.career_name ?? selectedWizardCareer?.name ?? null,
        contest_name: persistedPlan.contest_name ?? selectedWizardContest?.name ?? null,
        career_image_url:
          persistedPlan.career_image_url ?? selectedWizardCareer?.imageUrl ?? null,
        contest_image_url:
          persistedPlan.contest_image_url ?? selectedWizardContest?.imageUrl ?? null,
        contest_exam_date:
          persistedPlan.contest_exam_date ?? selectedWizardContest?.examDate ?? null,
        contest_board_name:
          persistedPlan.contest_board_name ?? selectedWizardContest?.boardName ?? null,
      })

      setEditingStudyPlanId(null)
      setStudyPlanView("list")
      onSaved(savedPlan)
      toast.success("Planejamento salvo.")
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível salvar o planejamento."))
    } finally {
      setWizardSaving(false)
    }
  }

  return {
    // View state (modal-level, not wizard internals)
    studyPlanView,
    setStudyPlanView,
    editingStudyPlanId,
    setEditingStudyPlanId,

    // Wizard state
    wizardStep,
    wizardVisitedSteps,
    setWizardStep,
    wizardSearchMode,
    wizardModeSelectionDone,
    wizardSearchModeCarouselIndex,
    wizardStrategyCarouselIndex,
    wizardCareerSearch,
    setWizardCareerSearch,
    wizardContestSearch,
    setWizardContestSearch,
    wizardSubjectSearch,
    setWizardSubjectSearch,
    wizardCareerVisibleCount,
    setWizardCareerVisibleCount,
    wizardContestVisibleCount,
    setWizardContestVisibleCount,
    wizardSubjectVisibleCount,
    setWizardSubjectVisibleCount,
    wizardSelectedCareerId,
    wizardSelectedContestId,
    wizardSelectedSubjectIds,
    wizardSelectAllSubjects,
    wizardSelectAllSubjectsLoading,
    wizardCareers,
    wizardContests,
    wizardSubjects,
    wizardCareersLoading,
    wizardContestsLoading,
    wizardSubjectsLoading,
    wizardSubjectPlans,
    setWizardSubjectPlans,
    wizardPlanMode,
    setWizardPlanMode,
    wizardAutoDailyHours,
    wizardAutoWeeklyHours,
    wizardAutoStudyDays,
    wizardAutoSubjectConfig,
    expandedSubjectPlanIds,
    wizardSaving,
    automaticPreviewPlan,
    automaticPreviewLoading,
    automaticPreviewError,

    // Refs
    wizardSearchModeCarouselRef,
    wizardStrategyCarouselRef,

    // Derived values
    wizardFilteredCareers,
    wizardFilteredContests,
    wizardFilteredSubjects,
    wizardVisibleCareers,
    wizardVisibleContests,
    wizardVisibleSubjects,
    wizardHasMoreCareers,
    wizardHasMoreContests,
    wizardHasMoreSubjects,
    wizardSelectedSubjectsPreview,
    wizardSelectedCareerName,
    wizardSelectedContestName,
    wizardVisibleSteps,
    wizardVisibleStepLabel,
    wizardContestExamDate,
    wizardContestExamDay,
    wizardContestExamLabel,
    wizardIsExamDatePast,
    wizardCanLimitToExamDate,
    wizardExamDateHint,
    wizardShowSearchModeSelector,
    wizardStepLoadingLabel,
    wizardNavigationLocked,
    wizardAvailabilityReady,
    wizardSaveDisabled,
    wizardAvailabilityHoursPerDay,
    wizardAvailabilityDayHours,
    wizardSelectedAvailabilityDays,
    wizardAvailabilityPreferredWindow,
    wizardAvailabilityBlockDuration,
    wizardAutoSpacedReviewsEnabled,
    wizardAutoBiweeklyMockExamsEnabled,
    wizardPrioritySubjects,
    wizardSubjectPriorityDefaults,
    automaticRealWeekHours,
    wizardFooterBackLabel,
    wizardFooterPrimaryLabel,
    wizardFooterPrimaryDisabled,

    // Handlers
    resetStudyPlanWizard,
    handleStartStudyPlanCreation,
    handleWizardSearchModeChange,
    handleWizardFooterBack,
    handleWizardFooterPrimary,
    handleWizardCareerSelect,
    handleWizardContestSelect,
    toggleWizardSubject,
    handleSelectAllWizardSubjects,
    toggleSubjectPlanCollapse,
    updateWizardSubjectColor,
    updateWizardGoal,
    handleAddWizardGoal,
    handleRemoveWizardGoal,
    toggleWizardGoalDay,
    handleWizardAvailabilityChange,
    handleWizardSubjectPrioritiesChange,
    handleEditStudyPlan,
    handleSaveStudyPlan,
  }
}
