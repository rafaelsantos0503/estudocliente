import { type Dispatch, type SetStateAction, type UIEvent, useEffect } from "react"
import { BookOpen, Briefcase, CalendarDays, Check, ChevronDown, ChevronRight, Clock3, Landmark, Loader2, PaintBucket, Pencil, Plus, RefreshCw, Search, Sparkles, Target, Trash2, TrendingUp, X } from "lucide-react"
import { cn } from "@/lib/cn"
import { resolveImageUrl, resolveImageThumbUrl } from "@/lib/images"
import {
  AVAILABILITY_DAYS,
  AvailabilityPicker,
  type AvailabilityDayKey,
  type AvailabilityPreferredWindow,
} from "@/components/availability-picker"
import { SubjectPriorityPicker, type SubjectPriority } from "@/components/subject-priority-picker"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { BufferedSearchInput } from "./BufferedSearchInput"
import { MobileSelectionRow } from "./MobileSelectionRow"
import { MobileSelectionRowSkeleton } from "./MobileSelectionRowSkeleton"
import { NetflixCard } from "./NetflixCard"
import { NetflixCardSkeleton } from "./NetflixCardSkeleton"
import { PlannerEmptyState } from "./PlannerEmptyState"
import { PLAN_COLOR_VALUES, PLANNER_EMPTY_COPY, STUDY_CYCLE_OPTIONS, STUDY_GOAL_OPTIONS, WEEK_DAYS, WIZARD_GRID_PAGE_SIZE } from "../cronograma-constants"
import { normalizeColor } from "../utils/cronograma-colors"
import { resolveContestStatusLabel } from "../utils/cronograma-contest"
import { formatDateLabel, formatSalaryRange, parseDateOnly } from "../utils/cronograma-formatters"
import type { StudyPlan, StudyPlanBuildMode, StudyPlanGoal, StudyPlanGoalType, StudyPlanSubject } from "../types/domain"
import type { CareerOption, ContestCardMeta, ContestOption, StudyPlanView, StudyPlanWizardSearchMode, StudyPlanWizardStep, SubjectOption } from "../types/ui"

type StudyPlanModalProps = {
  studyPlanView: StudyPlanView
  deletingStudyPlanId: string | null
  onClose: () => void
  onGridScroll: (event: UIEvent<HTMLDivElement>, hasMore: boolean, setCount: Dispatch<SetStateAction<number>>, total: number, pageSize: number) => void
  studyPlanSearch: string
  studyPlansLoading: boolean
  filteredStudyPlans: StudyPlan[]
  contestCardMetaById: Record<string, ContestCardMeta>
  contests: ContestOption[]
  brokenContestImageSrcMap: Record<string, true>
  selectedStudyPlanOptionId: string | null
  setStudyPlanSearch: (v: string) => void
  onSelectStudyPlan: (id: string) => void
  onEditStudyPlan: (id: string) => void
  onRequestDeleteStudyPlan: (id: string) => void
  onMarkImageBroken: (src: string) => void
  wizardStep: StudyPlanWizardStep
  wizardVisitedSteps: StudyPlanWizardStep[]
  wizardSearchMode: StudyPlanWizardSearchMode
  wizardModeSelectionDone: boolean
  wizardNavigationLocked: boolean
  wizardAvailabilityReady: boolean
  wizardShowSearchModeSelector: boolean
  wizardVisibleStepLabel: string
  wizardStepLoadingLabel: string | null
  wizardSearchModeCarouselRef: React.RefObject<HTMLDivElement | null>
  wizardSearchModeCarouselIndex: number
  wizardStrategyCarouselRef: React.RefObject<HTMLDivElement | null>
  wizardStrategyCarouselIndex: number
  wizardCareerSearch: string
  wizardCareersLoading: boolean
  wizardFilteredCareers: CareerOption[]
  wizardVisibleCareers: CareerOption[]
  wizardHasMoreCareers: boolean
  wizardSelectedCareerId: string | null
  wizardSelectedCareerName: string | null
  setWizardCareerVisibleCount: Dispatch<SetStateAction<number>>
  setWizardCareerSearch: (v: string) => void
  onWizardCareerSelect: (id: string) => void
  wizardContestSearch: string
  wizardContestsLoading: boolean
  wizardFilteredContests: ContestOption[]
  wizardVisibleContests: ContestOption[]
  wizardHasMoreContests: boolean
  wizardSelectedContestId: string | null
  wizardSelectedContestName: string | null
  setWizardContestVisibleCount: Dispatch<SetStateAction<number>>
  setWizardContestSearch: (v: string) => void
  onWizardContestSelect: (id: string) => void
  wizardSubjectSearch: string
  wizardSubjectsLoading: boolean
  wizardFilteredSubjects: SubjectOption[]
  wizardVisibleSubjects: SubjectOption[]
  wizardHasMoreSubjects: boolean
  wizardSelectedSubjectIds: string[]
  wizardSelectAllSubjects: boolean
  wizardSelectAllSubjectsLoading: boolean
  wizardSelectedSubjectsPreview: { visible: SubjectOption[]; remaining: number }
  setWizardSubjectVisibleCount: Dispatch<SetStateAction<number>>
  setWizardSubjectSearch: (v: string) => void
  onToggleWizardSubject: (id: string) => void
  onSelectAllWizardSubjects: () => void
  wizardPlanMode: StudyPlanBuildMode | null
  setWizardPlanMode: (mode: StudyPlanBuildMode) => void
  wizardAvailabilityHoursPerDay: number
  wizardAvailabilityDayHours: Partial<Record<AvailabilityDayKey, number>>
  wizardSelectedAvailabilityDays: AvailabilityDayKey[]
  wizardAvailabilityPreferredWindow: AvailabilityPreferredWindow
  wizardAvailabilityBlockDuration: number
  wizardAutoSpacedReviewsEnabled: boolean
  wizardAutoBiweeklyMockExamsEnabled: boolean
  automaticPreviewPlan: StudyPlan | null
  automaticPreviewLoading: boolean
  automaticPreviewError: string | null
  automaticRealWeekHours: number
  onWizardAvailabilityChange: (data: {
    hoursPerDay: number
    selectedDays: AvailabilityDayKey[]
    totalWeeklyHours: number
    dayHoursByDay: Partial<Record<AvailabilityDayKey, number>>
    preferredWindow: AvailabilityPreferredWindow
    blockDuration: number
    spacedReviewsEnabled: boolean
    biweeklyMockExamsEnabled: boolean
  }) => void
  wizardSubjectPlans: StudyPlanSubject[]
  expandedSubjectPlanIds: string[]
  wizardCanLimitToExamDate: boolean
  wizardExamDateHint: string
  wizardPrioritySubjects: Array<{ id: string; name: string }>
  wizardSubjectPriorityDefaults: SubjectPriority[]
  onToggleSubjectPlanCollapse: (id: string) => void
  onUpdateWizardSubjectColor: (id: string, color: string) => void
  onUpdateWizardGoal: (subjectId: string, goalId: string, update: Partial<StudyPlanGoal>) => void
  onRemoveWizardGoal: (subjectId: string, goalId: string) => void
  onAddWizardGoal: (subjectId: string) => void
  onToggleWizardGoalDay: (subjectId: string, goalId: string, day: number) => void
  onWizardSubjectPrioritiesChange: (priorities: SubjectPriority[]) => void
  wizardFooterPrimaryLabel: string | null
  wizardFooterBackLabel: string | null
  wizardFooterPrimaryDisabled: boolean
  onWizardRailStepSelect: (step: StudyPlanWizardStep) => void
  onWizardFooterBack: () => void
  onWizardFooterPrimary: () => void
  onWizardSearchModeChange: (mode: StudyPlanWizardSearchMode) => void
  contestCardMetaHydrating: boolean
}

const WINDOW_LABELS: Record<string, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
  flexivel: "Flexível",
}

export function StudyPlanModal({
  studyPlanView,
  deletingStudyPlanId,
  onClose,
  onGridScroll,
  studyPlanSearch,
  studyPlansLoading,
  filteredStudyPlans,
  contestCardMetaById,
  contests,
  brokenContestImageSrcMap,
  selectedStudyPlanOptionId,
  setStudyPlanSearch,
  onSelectStudyPlan,
  onEditStudyPlan,
  onRequestDeleteStudyPlan,
  onMarkImageBroken,
  wizardStep,
  wizardVisitedSteps,
  wizardSearchMode,
  wizardModeSelectionDone,
  wizardNavigationLocked,
  wizardAvailabilityReady,
  wizardShowSearchModeSelector,
  wizardVisibleStepLabel,
  wizardStepLoadingLabel,
  wizardSearchModeCarouselRef,
  wizardSearchModeCarouselIndex,
  wizardStrategyCarouselRef: _wizardStrategyCarouselRef,
  wizardStrategyCarouselIndex: _wizardStrategyCarouselIndex,
  wizardCareerSearch,
  wizardCareersLoading,
  wizardFilteredCareers,
  wizardVisibleCareers,
  wizardHasMoreCareers,
  wizardSelectedCareerId,
  wizardSelectedCareerName,
  setWizardCareerVisibleCount,
  setWizardCareerSearch,
  onWizardCareerSelect,
  wizardContestSearch,
  wizardContestsLoading,
  wizardFilteredContests,
  wizardVisibleContests,
  wizardHasMoreContests,
  wizardSelectedContestId,
  wizardSelectedContestName,
  setWizardContestVisibleCount,
  setWizardContestSearch,
  onWizardContestSelect,
  wizardSubjectSearch,
  wizardSubjectsLoading,
  wizardFilteredSubjects,
  wizardVisibleSubjects,
  wizardHasMoreSubjects,
  wizardSelectedSubjectIds,
  wizardSelectAllSubjects,
  wizardSelectAllSubjectsLoading,
  wizardSelectedSubjectsPreview,
  setWizardSubjectVisibleCount,
  setWizardSubjectSearch,
  onToggleWizardSubject,
  onSelectAllWizardSubjects,
  wizardPlanMode,
  setWizardPlanMode,
  wizardAvailabilityHoursPerDay,
  wizardAvailabilityDayHours,
  wizardSelectedAvailabilityDays,
  wizardAvailabilityPreferredWindow,
  wizardAvailabilityBlockDuration,
  wizardAutoSpacedReviewsEnabled,
  wizardAutoBiweeklyMockExamsEnabled,
  automaticPreviewPlan,
  automaticPreviewLoading,
  automaticPreviewError,
  automaticRealWeekHours,
  onWizardAvailabilityChange,
  wizardSubjectPlans,
  expandedSubjectPlanIds,
  wizardCanLimitToExamDate,
  wizardExamDateHint,
  wizardPrioritySubjects,
  wizardSubjectPriorityDefaults,
  onToggleSubjectPlanCollapse,
  onUpdateWizardSubjectColor,
  onUpdateWizardGoal,
  onRemoveWizardGoal,
  onAddWizardGoal,
  onToggleWizardGoalDay,
  onWizardSubjectPrioritiesChange,
  wizardFooterPrimaryLabel,
  wizardFooterBackLabel,
  wizardFooterPrimaryDisabled,
  onWizardRailStepSelect,
  onWizardFooterBack,
  onWizardFooterPrimary,
  onWizardSearchModeChange,
  contestCardMetaHydrating,
}: StudyPlanModalProps) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      onClose()
    }

    window.addEventListener("keydown", handleEscape)
    return () => {
      window.removeEventListener("keydown", handleEscape)
    }
  }, [onClose])

  const selectedContestOption =
    wizardFilteredContests.find((contest) => contest.id === wizardSelectedContestId) ??
    wizardVisibleContests.find((contest) => contest.id === wizardSelectedContestId) ??
    null
  const selectedContestMeta = wizardSelectedContestId
    ? contestCardMetaById[wizardSelectedContestId] ?? null
    : null
  const contestPreviewExamDate =
    selectedContestOption?.examDate ?? selectedContestMeta?.examDate ?? null
  const contestPreviewExamDay = parseDateOnly(contestPreviewExamDate)
  const contestHasUpcomingExamDate = (() => {
    if (!contestPreviewExamDay) return false
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return contestPreviewExamDay.getTime() >= today.getTime()
  })()
  const contestCountdownDays = (() => {
    if (!contestPreviewExamDay || !contestHasUpcomingExamDate) return null
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const diffMs = contestPreviewExamDay.getTime() - today.getTime()
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
  })()
  const wizardStepToFlowXIndex: Record<StudyPlanWizardStep, number> = {
    1: 1,
    2: 1,
    3: 2,
    4: 3,
    5: 4,
    6: 5,
  }
  const flowXCurrentStepIndex = wizardStepToFlowXIndex[wizardStep] ?? 1
  const flowXStepTitles: Record<StudyPlanWizardStep, string> = {
    1: "Para qual concurso você vai estudar?",
    2: "Para qual concurso você vai estudar?",
    3: "Quais matérias você vai estudar?",
    4: "Como quer montar seu plano?",
    5: "Quando você consegue estudar?",
    6: "Últimos ajustes antes de começar.",
  }
  const flowXStepDescriptions: Record<StudyPlanWizardStep, string> = {
    1: "Selecione o concurso que você quer usar para montar o planejamento.",
    2: "Selecione o concurso que você quer usar para montar o planejamento.",
    3: "Escolha as matérias do edital. Você pode ajustar peso e dificuldade no refinamento.",
    4: "Escolha uma. Dá pra trocar a qualquer momento.",
    5: "Toque nos dias ativos e ajuste o total de horas. Dá pra pular um dia específico depois.",
    6: "Revise o peso de cada matéria e a dificuldade percebida. Isso afeta quantas vezes ela aparece na semana.",
  }
  const flowXCurrentStepTitle = flowXStepTitles[wizardStep] ?? flowXStepTitles[2]
  const flowXCurrentStepDescription =
    flowXStepDescriptions[wizardStep] ?? flowXStepDescriptions[2]
  const previewDayOrder = [
    { key: "seg" as AvailabilityDayKey, weekday: 1, label: "SEG" },
    { key: "ter" as AvailabilityDayKey, weekday: 2, label: "TER" },
    { key: "qua" as AvailabilityDayKey, weekday: 3, label: "QUA" },
    { key: "qui" as AvailabilityDayKey, weekday: 4, label: "QUI" },
    { key: "sex" as AvailabilityDayKey, weekday: 5, label: "SEX" },
    { key: "sab" as AvailabilityDayKey, weekday: 6, label: "SAB" },
    { key: "dom" as AvailabilityDayKey, weekday: 0, label: "DOM" },
  ]
  const availabilitySummaryDays = wizardSelectedAvailabilityDays.length
  const availabilitySummaryHours = Math.round(wizardAvailabilityHoursPerDay * availabilitySummaryDays)
  const previewWeeklyHours = Math.max(
    Number(automaticRealWeekHours || 0),
    Number(automaticPreviewPlan?.auto_config?.weekly_hours || 0),
    availabilitySummaryHours,
  )
  const formatHourValue = (value: number) => {
    if (!Number.isFinite(value) || value <= 0) return "0"
    return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",")
  }
  const availabilityWindowMeta: Record<
    AvailabilityPreferredWindow,
    { label: string; hint: string; shortLabel: string }
  > = {
    manha: { label: "Manhã", hint: "6h - 11h", shortLabel: "janela da manhã" },
    tarde: { label: "Tarde", hint: "13h - 18h", shortLabel: "janela da tarde" },
    noite: { label: "Noite", hint: "19h - 23h", shortLabel: "janela noturna" },
    flexivel: { label: "Flexível", hint: "o dia todo", shortLabel: "janela flexível" },
  }
  const selectedAvailabilityWindow = availabilityWindowMeta[wizardAvailabilityPreferredWindow]
  const flowXRailSteps = [
    {
      step: 2 as StudyPlanWizardStep,
      label: "Concurso",
      hint: wizardSelectedContestName ?? "Selecione o concurso",
    },
    {
      step: 3 as StudyPlanWizardStep,
      label: "Matérias",
      hint: `${wizardSelectedSubjectIds.length} selecionadas`,
    },
    {
      step: 4 as StudyPlanWizardStep,
      label: "Estratégia",
      hint: wizardPlanMode === "manual" ? "Manual" : "Automático",
    },
    {
      step: 5 as StudyPlanWizardStep,
      label: "Disponibilidade",
      hint:
        wizardPlanMode === "automatic"
          ? `${availabilitySummaryDays} dias · ${formatHourValue(previewWeeklyHours)}h`
          : "Somente no automático",
    },
    {
      step: 6 as StudyPlanWizardStep,
      label: "Refinamento",
      hint: "Cores e metas",
    },
  ]
  const flowXCurrentRailStep = wizardStep === 1 ? (2 as StudyPlanWizardStep) : wizardStep
  const flowXMobileHeaderTitle =
    flowXRailSteps.find((stepItem) => stepItem.step === flowXCurrentRailStep)?.label ?? "Concurso"
  const flowXMobileStepLabel = `Passo ${flowXCurrentStepIndex} de 5`
  const resolvedContestName =
    wizardSelectedContestName ?? selectedContestOption?.name ?? selectedContestMeta?.name ?? null
  const hasContestSelection = Boolean(resolvedContestName)
  const hasSubjectSelection = wizardSelectedSubjectIds.length > 0
  const hasPlanModeSelection = Boolean(wizardPlanMode)
  const isFlowXRailStepUnlocked = (step: StudyPlanWizardStep) => {
    if (step === 2) return true
    if (step === 3) return hasContestSelection
    if (step === 4) return hasContestSelection && hasSubjectSelection
    if (step === 5) {
      return (
        hasContestSelection &&
        hasSubjectSelection &&
        hasPlanModeSelection &&
        wizardPlanMode === "automatic"
      )
    }
    if (step === 6) {
      if (!(hasContestSelection && hasSubjectSelection && hasPlanModeSelection)) return false
      if (wizardPlanMode === "manual") return true
      return wizardAvailabilityReady
    }
    return false
  }
  const isCreateScreen = studyPlanView !== "list"
  const wizardFooterContextLabel = (() => {
    if (wizardStep === 2) {
      if (!wizardSelectedContestName) return "Selecione um concurso para continuar."
      if (contestCountdownDays !== null) {
        return `${wizardSelectedContestName} selecionado · prova em ${contestCountdownDays} dias`
      }
      return `${wizardSelectedContestName} selecionado`
    }
    if (wizardStep === 3) {
      return `${wizardSelectedSubjectIds.length} matérias selecionadas`
    }
    if (wizardStep === 4) {
      return `Modo ${wizardPlanMode === "manual" ? "manual" : "automático"} selecionado`
    }
    if (wizardStep === 5) {
      if (wizardPlanMode !== "automatic") return "Modo manual não exige disponibilidade."
      return `${availabilitySummaryDays} dias ativos · ${formatHourValue(previewWeeklyHours)}h/semana · ${selectedAvailabilityWindow.shortLabel}`
    }
    if (wizardStep === 6) {
      return "Revise os ajustes finais antes de salvar."
    }
    return ""
  })()
  const wizardFooterShowsCheck = wizardStep === 2 && Boolean(wizardSelectedContestName)
  const showContestLoadingSkeleton =
    wizardContestsLoading && wizardVisibleContests.length === 0
  const handleWizardContentScroll = (event: UIEvent<HTMLDivElement>) => {
    if (wizardStep === 1 && wizardSearchMode === "career") {
      onGridScroll(
        event,
        wizardHasMoreCareers,
        setWizardCareerVisibleCount,
        wizardFilteredCareers.length,
        WIZARD_GRID_PAGE_SIZE,
      )
      return
    }
    if (wizardStep === 2) {
      onGridScroll(
        event,
        wizardHasMoreContests,
        setWizardContestVisibleCount,
        wizardFilteredContests.length,
        WIZARD_GRID_PAGE_SIZE,
      )
      return
    }
    if (wizardStep === 3) {
      onGridScroll(
        event,
        wizardHasMoreSubjects,
        setWizardSubjectVisibleCount,
        wizardFilteredSubjects.length,
        WIZARD_GRID_PAGE_SIZE,
      )
    }
  }
  const subjectColorFallbacks = ["#4F6BFF", "#10B981", "#F97316", "#EF4444", "#0EA5E9", "#8B5CF6"]
  const resolveSubjectColor = (color: string | null | undefined, index: number) =>
    normalizeColor(color ?? subjectColorFallbacks[index % subjectColorFallbacks.length]) ??
    subjectColorFallbacks[index % subjectColorFallbacks.length]
  const formatSubjectName = (value: string) => value.trim().toLocaleUpperCase("pt-BR")
  const subjectLookup = new Map(wizardFilteredSubjects.map((subject) => [subject.id, subject]))
  const selectedSubjectLookup = new Map(
    wizardSelectedSubjectsPreview.visible.map((subject) => [subject.id, subject]),
  )
  const selectedSubjectOptions = wizardSelectedSubjectIds
    .map((subjectId) => subjectLookup.get(subjectId) ?? selectedSubjectLookup.get(subjectId))
    .filter((subject): subject is SubjectOption => Boolean(subject))
  const unselectedSubjectOptions = wizardFilteredSubjects.filter(
    (subject) => !wizardSelectedSubjectIds.includes(subject.id),
  )
  const availableSubjectOptions = unselectedSubjectOptions.slice(0, 6)
  const fallbackDistributionRows = (() => {
    const rows = selectedSubjectOptions
    if (!rows.length) return [] as Array<{ id: string; name: string; color: string; percent: number; weeklyHours: number }>
    if (rows.length === 4) {
      const preset = [38, 25, 25, 13]
      return rows.map((subject, index) => ({
        id: subject.id,
        name: formatSubjectName(subject.name),
        color: resolveSubjectColor(subject.color, index),
        percent: preset[index] ?? 0,
        weeklyHours: Number((((preset[index] ?? 0) / 100) * previewWeeklyHours).toFixed(1)),
      }))
    }
    const even = Math.floor(100 / rows.length)
    const remainder = 100 - even * rows.length
    return rows.map((subject, index) => ({
      id: subject.id,
      name: formatSubjectName(subject.name),
      color: resolveSubjectColor(subject.color, index),
      percent: even + (index < remainder ? 1 : 0),
      weeklyHours: Number((((even + (index < remainder ? 1 : 0)) / 100) * previewWeeklyHours).toFixed(1)),
    }))
  })()
  type PreviewSubject = { id: string; label: string; color: string }
  const compactPreviewSubjects = (items: Array<PreviewSubject | undefined>) =>
    items.filter((item): item is PreviewSubject => Boolean(item))
  const previewSubjects = (selectedSubjectOptions.length
    ? selectedSubjectOptions
    : wizardFilteredSubjects.slice(0, 4)
  ).map((subject, index) => ({
    id: subject.id,
    label: formatSubjectName(subject.name).split(/\s+/)[0] || formatSubjectName(subject.name),
    color: resolveSubjectColor(subject.color, index),
  }))
  const automaticSessionsByDay = new Map<number, PreviewSubject[]>()
  const automaticMinutesByDay = new Map<number, number>()
  const automaticSubjectMinutes = new Map<
    string,
    { id: string; name: string; color: string; minutes: number }
  >()

  const stableSubjectPositionById = new Map(
    selectedSubjectOptions.map((subject, index) => [subject.id, index]),
  )

  for (const [sessionIndex, session] of (automaticPreviewPlan?.sessions ?? []).entries()) {
    const stablePosition = stableSubjectPositionById.get(session.subject_id) ?? sessionIndex
    const subjectColor = resolveSubjectColor(session.subject_color, stablePosition)
    const dayItems = automaticSessionsByDay.get(session.day_of_week) ?? []
    dayItems.push({
      id: `${session.subject_id}-${sessionIndex}`,
      label: formatSubjectName(session.subject_name),
      color: subjectColor,
    })
    automaticSessionsByDay.set(session.day_of_week, dayItems)
    automaticMinutesByDay.set(
      session.day_of_week,
      (automaticMinutesByDay.get(session.day_of_week) ?? 0) + (session.minutes || 0),
    )

    const subjectEntry = automaticSubjectMinutes.get(session.subject_id)
    if (subjectEntry) {
      subjectEntry.minutes += session.minutes || 0
    } else {
      automaticSubjectMinutes.set(session.subject_id, {
        id: session.subject_id,
        name: formatSubjectName(session.subject_name),
        color: subjectColor,
        minutes: session.minutes || 0,
      })
    }
  }

  if (!automaticSubjectMinutes.size) {
    for (const [subjectIndex, subject] of (automaticPreviewPlan?.subjects ?? []).entries()) {
      const estimatedMinutes =
        Number(subject.planned_sessions_per_week || 0) * Number(subject.minutes_per_session || 0)
      if (!estimatedMinutes) continue
      const stablePosition = stableSubjectPositionById.get(subject.id) ?? subjectIndex
      automaticSubjectMinutes.set(subject.id, {
        id: subject.id,
        name: formatSubjectName(subject.name),
        color: resolveSubjectColor(subject.color, stablePosition),
        minutes: estimatedMinutes,
      })
    }
  }

  const automaticDistributionRows = (() => {
    const rows = Array.from(automaticSubjectMinutes.values())
      .sort((left, right) => right.minutes - left.minutes)
    if (!rows.length) return [] as Array<{ id: string; name: string; color: string; percent: number; weeklyHours: number }>
    const totalMinutes = rows.reduce((sum, subject) => sum + subject.minutes, 0)
    return rows.map((row) => {
      const percent = totalMinutes ? Math.max(1, Math.round((row.minutes / totalMinutes) * 100)) : 0
      return {
        id: row.id,
        name: row.name,
        color: row.color,
        percent,
        weeklyHours: Number(((percent / 100) * previewWeeklyHours).toFixed(1)),
      }
    })
  })()
  const distributionRows = automaticDistributionRows.length
    ? automaticDistributionRows
    : fallbackDistributionRows
  const fallbackPreviewWeekColumns = previewDayOrder.map((day, dayIndex) => {
    const isActive = wizardSelectedAvailabilityDays.length
      ? wizardSelectedAvailabilityDays.includes(day.key)
      : dayIndex < 5
    const primaryPick = previewSubjects.length
      ? previewSubjects[dayIndex % previewSubjects.length]
      : undefined
    const secondaryPick = previewSubjects.length > 1
      ? previewSubjects[(dayIndex + 1) % previewSubjects.length]
      : undefined

    return {
      day: day.label,
      active: isActive,
      picks: isActive ? compactPreviewSubjects([primaryPick, secondaryPick]) : ([] as PreviewSubject[]),
      sessionCount: isActive ? Math.min(2, previewSubjects.length || 1) : 0,
      totalMinutes:
        isActive && availabilitySummaryDays
          ? Math.round((previewWeeklyHours * 60) / availabilitySummaryDays)
          : 0,
    }
  })
  const stepFivePreviewWeekColumns = previewDayOrder.map((day, dayIndex) => {
    const isActive = wizardSelectedAvailabilityDays.length
      ? wizardSelectedAvailabilityDays.includes(day.key)
      : dayIndex < 5
    const currentDayHours = isActive
      ? Number(wizardAvailabilityDayHours[day.key] ?? wizardAvailabilityHoursPerDay)
      : 0
    const totalMinutes = currentDayHours * 60
    const sessionCount = isActive ? Math.max(1, Math.round(totalMinutes / wizardAvailabilityBlockDuration)) : 0
    const picks = isActive
      ? compactPreviewSubjects(
          Array.from({ length: Math.min(3, sessionCount) }, (_, pickIndex) =>
            previewSubjects.length
              ? previewSubjects[(dayIndex + pickIndex) % previewSubjects.length]
              : undefined,
          ),
        )
      : ([] as PreviewSubject[])

    return {
      day: day.label,
      active: isActive,
      picks,
      sessionCount,
      totalMinutes,
    }
  })
  const automaticPreviewWeekColumns = previewDayOrder.map((day) => {
    const dayBreakdown = automaticPreviewPlan?.planner_summary?.day_breakdown?.find(
      (entry) => entry.day_of_week === day.weekday,
    )
    const dayPicks = (automaticSessionsByDay.get(day.weekday) ?? []).slice(0, 3)
    const isSelectedAvailabilityDay = wizardSelectedAvailabilityDays.includes(day.key)

    return {
      day: day.label,
      active: Boolean(dayPicks.length || dayBreakdown?.planned_minutes || isSelectedAvailabilityDay),
      picks: dayPicks,
      sessionCount: dayBreakdown?.sessions ?? dayPicks.length,
      totalMinutes:
        dayBreakdown?.planned_minutes ?? automaticMinutesByDay.get(day.weekday) ?? 0,
    }
  })
  const previewWeekColumns = automaticPreviewWeekColumns.some(
    (column) => column.picks.length || column.totalMinutes,
  )
    ? automaticPreviewWeekColumns
    : fallbackPreviewWeekColumns
  const livePreviewWeekColumns = wizardStep === 5 ? stepFivePreviewWeekColumns : previewWeekColumns
  const compactPreviewWeekColumns = livePreviewWeekColumns
  const contestPreviewDateLabel = formatDateLabel(contestPreviewExamDate)
  const contestSalaryMin =
    selectedContestOption?.salaryMin ?? selectedContestMeta?.salaryMin ?? null
  const contestSalaryMax =
    selectedContestOption?.salaryMax ?? selectedContestMeta?.salaryMax ?? null
  const contestVacancies =
    selectedContestOption?.vacancies ?? selectedContestMeta?.vacancies ?? null
  const contestEducation =
    selectedContestOption?.education ?? selectedContestMeta?.education ?? null
  const contestRegistrationEnd =
    selectedContestOption?.registrationEnd ?? selectedContestMeta?.registrationEnd ?? null
  const contestStatus =
    selectedContestOption?.status ?? selectedContestMeta?.status ?? null
  const contestStatusLabel =
    selectedContestOption?.statusLabel ?? selectedContestMeta?.statusLabel ?? null
  const contestRegistrationDateLabel = formatDateLabel(contestRegistrationEnd)
  const contestRegistrationSummary = (() => {
    const statusLabel = resolveContestStatusLabel(contestStatus, contestStatusLabel)
    if (contestRegistrationDateLabel) return `${statusLabel} · ${contestRegistrationDateLabel}`
    return statusLabel
  })()
  const contestSubjectCount =
    selectedContestOption?.subjectCount ?? selectedContestMeta?.subjectCount ?? null
  const contestQuestionsCount =
    selectedContestOption?.questionsCount ?? selectedContestMeta?.questionsCount ?? null
  const contestSalaryLabel = formatSalaryRange(contestSalaryMin, contestSalaryMax)
  const contestSalaryHint =
    contestSalaryMin != null || contestSalaryMax != null ? "remuneração" : ""
  const contestSalaryLoading =
    contestCardMetaHydrating &&
    wizardSelectedContestId !== null &&
    contestSalaryMin === null &&
    contestSalaryMax === null
  const contestPreviewSecondaryInfo = (() => {
    if (!selectedContestOption && !selectedContestMeta) return "Planejamento salvo"
    const boardName = selectedContestOption?.boardName ?? selectedContestMeta?.boardName ?? null
    const segments: string[] = []
    if (boardName) segments.push(boardName)
    if (contestEducation) segments.push(contestEducation)
    if (
      typeof contestVacancies === "number" &&
      Number.isFinite(contestVacancies) &&
      contestVacancies > 0
    ) {
      segments.push(`${contestVacancies} ${contestVacancies === 1 ? "vaga" : "vagas"}`)
    }
    const baseInfo = segments.join(" · ") || "Planejamento salvo"
    const examInfo = contestHasUpcomingExamDate && contestPreviewDateLabel
      ? `prova em ${contestPreviewDateLabel.slice(0, 5)}`
      : null
    return examInfo ? `${baseInfo} · ${examInfo}` : baseInfo
  })()
  const contestAvatarPalette = [
    { text: "#d6622b", bg: "#f2dfd6" },
    { text: "#bb7725", bg: "#efe4d2" },
    { text: "#2f477a", bg: "#dce2ef" },
    { text: "#2f7a5b", bg: "#dcebe3" },
    { text: "#6654cc", bg: "#e5e0f3" },
  ]
  const getContestInitial = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .find((token) => /^[A-Za-z0-9]/.test(token))
      ?.slice(0, 1)
      ?.toUpperCase() ?? "C"
  const getContestAvatarTone = (index: number) =>
    contestAvatarPalette[index % contestAvatarPalette.length]
  const weeklyActiveDays = livePreviewWeekColumns.filter((column) => column.active).length
  const weeklySessionCount =
    wizardStep === 5
      ? livePreviewWeekColumns.reduce((acc, column) => acc + column.sessionCount, 0)
      : automaticPreviewPlan?.planner_summary?.total_sessions_week ??
        livePreviewWeekColumns.reduce((acc, column) => acc + column.sessionCount, 0)
  const previewReviewCount = (() => {
    if (!wizardAutoSpacedReviewsEnabled) return 0
    const reviewMins = automaticPreviewPlan?.planner_summary?.review_minutes_week
    if (reviewMins != null) return Math.max(1, Math.round(reviewMins / 30))
    return Math.max(1, Math.round(weeklySessionCount / 3))
  })()
  const previewMockCount = (() => {
    if (!wizardAutoBiweeklyMockExamsEnabled) return 0
    const fromSummary = automaticPreviewPlan?.planner_summary?.mock_exam_sessions
    if (fromSummary != null) return fromSummary
    const fromSessions = automaticPreviewPlan?.sessions?.filter(
      (s) => s.session_type === "simulado",
    ).length
    if (fromSessions != null && fromSessions > 0) return fromSessions
    return 1
  })()
  const previewWeeksUntilExam =
    contestCountdownDays !== null ? Math.max(1, Math.ceil(contestCountdownDays / 7)) : 8
  const previewSubjectCount =
    automaticPreviewPlan?.subjects?.length ||
    distributionRows.length ||
    wizardSelectedSubjectIds.length
  const selectedContestPaletteIndex = Math.max(
    0,
    wizardVisibleContests.findIndex((contest) => contest.id === wizardSelectedContestId),
  )
  const selectedContestTone = getContestAvatarTone(selectedContestPaletteIndex)
  const contestHeroName = resolvedContestName ?? "Selecione um concurso"
  const selectedContestImage =
    resolveImageUrl(selectedContestOption?.imageUrl) || resolveImageUrl(selectedContestMeta?.imageUrl) || null
  const selectedContestImageSrc = selectedContestImage
    ? resolveImageThumbUrl(selectedContestImage) || selectedContestImage
    : ""
  const canRenderSelectedContestImage = Boolean(
    selectedContestImageSrc && !brokenContestImageSrcMap[selectedContestImageSrc],
  )
  const automaticStrategyDetails = [
    {
      icon: Target,
      title: "Adapta sozinho",
      description: "Se você reduzir um dia, redistribui o resto da semana.",
    },
    {
      icon: RefreshCw,
      title: "Intensifica perto da prova",
      description: "Aumenta revisões e foco na reta final automaticamente.",
    },
    {
      icon: Clock3,
      title: "Foco no que pesa",
      description: "Mais horas nas matérias com maior impacto no edital.",
    },
  ]
  const manualStrategyDetails = [
    {
      icon: Pencil,
      title: "Escolhe bloco a bloco",
      description: "Você decide o que entra em cada dia, com controle total do plano.",
    },
    {
      icon: BookOpen,
      title: "Personaliza metas",
      description: `Ajuste metas, cadência e foco em até ${Math.max(previewSubjectCount, 1)} matérias.`,
    },
    {
      icon: Sparkles,
      title: "Lapida no detalhe",
      description: "Ideal para quem quer microgerenciar o plano desde o primeiro bloco.",
    },
  ]
  const selectedStrategyDetails =
    wizardPlanMode === "manual" ? manualStrategyDetails : automaticStrategyDetails

  return (
<div
  className={cn(
    "fixed inset-0 z-[2100] overscroll-none",
    isCreateScreen ? "p-0" : "flex items-center justify-center p-2 sm:p-4",
  )}
>
  {!isCreateScreen ? (
    <div
      className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      aria-hidden="true"
      onClick={() => {
        if (deletingStudyPlanId) return
        onClose()
      }}
    />
  ) : null}
  <Card
    className={cn(
      "relative flex w-full flex-col overflow-hidden border-0 bg-surface-modal",
      isCreateScreen
        ? "h-[100dvh] max-w-none rounded-none shadow-none will-change-transform animate-[study-plan-screen-slide-up_460ms_cubic-bezier(0.22,1,0.36,1)]"
        : "max-h-[calc(100dvh-0.5rem)] max-w-3xl rounded-[26px] shadow-xl sm:max-h-[90vh] sm:rounded-2xl",
    )}
  >
    {isCreateScreen ? (
      <>
        <div
          className="shrink-0 border-b lg:hidden"
          style={{
            borderBottom: "0.5px solid var(--sep)",
            background: "var(--bg-secondary)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
          }}
        >
          <div className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--fill-quaternary)] disabled:cursor-not-allowed disabled:opacity-60"
              onClick={onClose}
              disabled={Boolean(deletingStudyPlanId)}
              aria-label="Fechar novo planejamento"
            >
              <X className="h-4 w-4" style={{ color: "var(--label-secondary)" }} />
            </button>

            <div className="min-w-0 text-center">
              <div className="truncate text-[13px] font-semibold leading-[1.15] text-text">
                {flowXMobileHeaderTitle}
              </div>
              <div className="mt-0.5 text-[10px]" style={{ color: "var(--label-tertiary)" }}>
                {flowXMobileStepLabel}
              </div>
            </div>

            <span
              className="inline-flex h-8 items-center rounded-full px-3 text-[11px] font-semibold"
              style={{
                background: "var(--fill-quaternary)",
                color: "var(--label-secondary)",
              }}
            >
              Prévia
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1 px-4 pb-2" aria-hidden="true">
            {Array.from({ length: 5 }).map((_, index) => (
              <span
                key={`flow-x-mobile-progress-${index + 1}`}
                className="h-[3px] rounded-full"
                style={{
                  background:
                    index + 1 <= flowXCurrentStepIndex ? "var(--accent)" : "var(--fill-tertiary)",
                }}
              />
            ))}
          </div>
        </div>

        <div
          className="hidden shrink-0 border-b lg:block"
          style={{
            borderBottom: "0.5px solid var(--sep)",
            padding: "10px 24px",
          }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[var(--fill-quaternary)] disabled:cursor-not-allowed disabled:opacity-60"
              onClick={onClose}
              disabled={Boolean(deletingStudyPlanId)}
              aria-label="Fechar novo planejamento"
            >
              <X className="h-[14px] w-[14px]" style={{ color: "var(--label-secondary)" }} />
            </button>
            <div className="text-[13px] font-semibold leading-[1.2]" style={{ color: "var(--label)" }}>
              Novo planejamento
            </div>
            <div className="flex-1" />
          </div>
        </div>
      </>
    ) : (
      <div className="shrink-0 flex items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted sm:text-xs sm:tracking-[0.38em]">
            Planejamento
          </div>
          <div className="text-h5 font-display leading-tight text-text sm:text-lg sm:font-semibold sm:font-sans">
            Planos de estudo
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={onClose}
          disabled={Boolean(deletingStudyPlanId)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    )}
    <CardContent
      className={cn(
        "scrollbar-hidden",
        studyPlanView === "list"
          ? "max-h-[70vh] overflow-y-auto overscroll-contain overflow-x-hidden p-3 sm:p-6"
          : "flex min-h-0 flex-1 flex-col overflow-hidden overflow-x-hidden p-0",
      )}
    >
      {studyPlanView === "list" ? (
        <div className="relative space-y-4">
          {deletingStudyPlanId ? (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 shadow-lg">
                <div
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700"
                />
                <span className="text-small font-semibold text-text">Excluindo</span>
              </div>
            </div>
          ) : null}
          <div className="w-full">
            <div className="w-full rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 shadow-sm">
              <BufferedSearchInput
                value={studyPlanSearch}
                onCommit={setStudyPlanSearch}
                placeholder="Buscar planejamento"
                className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                disabled={Boolean(deletingStudyPlanId)}
              />
            </div>
          </div>
          <div className="grid gap-3">
            {studyPlansLoading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={`study-plan-skeleton-${index}`}
                  className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-lg bg-slate-200/80 animate-pulse" />
                    <div className="min-w-0 flex-1">
                      <div className="h-3 w-44 rounded-full bg-slate-200/80 animate-pulse" />
                      <div className="mt-2 h-2 w-32 rounded-full bg-slate-200/60 animate-pulse" />
                    </div>
                  </div>
                </div>
              ))
            ) : filteredStudyPlans.length ? (
              filteredStudyPlans.map((planEntry) => {
                const contestMetaById = planEntry.contest_id ? contestCardMetaById[planEntry.contest_id] ?? null : null
                const contestFromCatalog = planEntry.contest_id
                  ? contests.find((contest) => contest.id === planEntry.contest_id)
                  : null
                const contestName =
                  contestMetaById?.name?.trim() ||
                  contestFromCatalog?.name?.trim() ||
                  planEntry.contest_name?.trim() ||
                  planEntry.name?.trim() ||
                  "Concurso"
                const contestImage =
                  resolveImageUrl(contestMetaById?.imageUrl) ||
                  resolveImageUrl(planEntry.contest_image_url) ||
                  resolveImageUrl(contestFromCatalog?.imageUrl) ||
                  null
                const contestImageSrc = contestImage ? resolveImageThumbUrl(contestImage) || contestImage : ""
                const canRenderContestImage = Boolean(
                  contestImageSrc && !brokenContestImageSrcMap[contestImageSrc],
                )
                const isSelectedPlan = planEntry.id === selectedStudyPlanOptionId
                const goalCount = planEntry.subjects.reduce((acc, subject) => acc + subject.goals.length, 0)
                const isDeletingStudyPlan = deletingStudyPlanId === planEntry.id
                const contestInitials = (() => {
                  const source = contestName
                    .replace(/[^A-Za-z0-9\s]/g, " ")
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                  if (!source.length) return "CC"
                  if (source.length === 1) return source[0].slice(0, 2).toUpperCase()
                  return `${source[0][0]}${source[1][0]}`.toUpperCase()
                })()

                return (
                  <div
                    key={planEntry.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (deletingStudyPlanId) return
                      onSelectStudyPlan(planEntry.id)
                    }}
                    onKeyDown={(event) => {
                      if (deletingStudyPlanId) return
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        onSelectStudyPlan(planEntry.id)
                      }
                    }}
                    className={cn(
                      "w-full rounded-xl border p-3 text-left transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40",
                      isSelectedPlan
                        ? "border-emerald-500/70 bg-[linear-gradient(135deg,rgba(16,185,129,0.14),rgba(5,150,105,0.08))] shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_10px_22px_rgba(5,150,105,0.18)]"
                        : "border-border bg-[color:var(--ds-surface-2)] hover:-translate-y-0.5 hover:border-emerald-500/40 hover:bg-[color:var(--ds-surface)]",
                    )}
                    aria-pressed={isSelectedPlan}
                    aria-current={isSelectedPlan ? "true" : undefined}
                    aria-label={
                      isSelectedPlan
                        ? `${contestName}, planejamento atual`
                        : `Selecionar planejamento de ${contestName}`
                    }
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-[color:var(--ds-surface)]",
                          isSelectedPlan
                            ? "border-emerald-500/60 shadow-[0_0_0_2px_rgba(16,185,129,0.16)]"
                            : "border-border",
                        )}
                      >
                        {canRenderContestImage ? (
                          <img
                            src={contestImageSrc}
                            alt={contestName}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            onError={() => onMarkImageBroken(contestImageSrc)}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-brand-gradient text-xs font-semibold text-white">
                            {contestInitials}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 pr-1">
                        <div
                          className={cn(
                            "break-words text-sm font-semibold leading-tight",
                            isSelectedPlan ? "text-emerald-700" : "text-text",
                          )}
                        >
                          {contestName}
                        </div>
                        {planEntry.build_mode === "automatic" && planEntry.auto_config ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {planEntry.auto_config.preferred_window && planEntry.auto_config.preferred_window !== "flexivel" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(122,77,255,0.08)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--accent)]">
                                <Clock3 className="h-2.5 w-2.5" />
                                {WINDOW_LABELS[planEntry.auto_config.preferred_window] ?? planEntry.auto_config.preferred_window}
                              </span>
                            ) : null}
                            {planEntry.auto_config.block_duration_minutes ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-[var(--fill-quaternary)] px-2 py-0.5 text-[10px] font-medium text-muted">
                                {planEntry.auto_config.block_duration_minutes}min/bloco
                              </span>
                            ) : null}
                            {planEntry.auto_config.spaced_reviews_enabled ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(122,77,255,0.08)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--accent)]">
                                <RefreshCw className="h-2.5 w-2.5" />
                                Revisões
                              </span>
                            ) : null}
                            {planEntry.auto_config.biweekly_mock_exams_enabled ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(217,119,6,0.10)] px-2 py-0.5 text-[10px] font-medium text-amber-600">
                                <Target className="h-2.5 w-2.5" />
                                Simulados
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>

                      <div className="ml-auto flex shrink-0 items-center gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 rounded-full"
                          onClick={(event) => {
                            event.stopPropagation()
                            onEditStudyPlan(planEntry.id)
                          }}
                          disabled={Boolean(deletingStudyPlanId)}
                          aria-label="Editar planejamento"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>

                        <Button
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 rounded-full border-rose-200 text-rose-600 hover:border-rose-400 hover:text-rose-700"
                          onClick={(event) => {
                            event.stopPropagation()
                            onRequestDeleteStudyPlan(planEntry.id)
                          }}
                          disabled={Boolean(deletingStudyPlanId)}
                          aria-label={isDeletingStudyPlan ? "Excluindo planejamento" : "Excluir planejamento"}
                          title={isDeletingStudyPlan ? "Excluindo..." : "Excluir"}
                        >
                          <Trash2 className={cn("h-4 w-4", isDeletingStudyPlan && "animate-pulse")} />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })
            ) : studyPlanSearch.trim().length > 0 ? (
              <PlannerEmptyState
                title={PLANNER_EMPTY_COPY.studyPlansNoResultsTitle}
                description={PLANNER_EMPTY_COPY.studyPlansNoResultsDescription}
              />
            ) : (
              <PlannerEmptyState
                title={PLANNER_EMPTY_COPY.studyPlansNoDataTitle}
                description={PLANNER_EMPTY_COPY.studyPlansNoDataDescription}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="grid h-full min-h-0 min-w-0 flex-1 gap-0 overflow-hidden lg:grid-cols-[240px_minmax(0,1fr)_420px]">
          <aside className="hidden min-h-0 overflow-y-auto border-r lg:block" style={{ borderRight: "0.5px solid var(--sep)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "24px 16px" }}>
              <div
                style={{
                  padding: "0 12px 12px",
                  fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                  fontStyle: "italic",
                  fontWeight: 400,
                  fontSize: 13,
                  color: "var(--label-tertiary)",
                  letterSpacing: -0.1,
                }}
              >
                novo planejamento
              </div>
              {flowXRailSteps.map((stepItem, index) => {
                const stepActive = stepItem.step === flowXCurrentRailStep
                const stepDone = wizardVisitedSteps.includes(stepItem.step) && !stepActive
                const stepUnlocked = isFlowXRailStepUnlocked(stepItem.step)
                return (
                  <button
                    key={`flow-x-rail-step-${stepItem.step}`}
                    type="button"
                    onClick={() => onWizardRailStepSelect(stepItem.step)}
                    disabled={wizardNavigationLocked || !stepUnlocked}
                    aria-current={stepActive ? "step" : undefined}
                    className="w-full text-left transition disabled:cursor-not-allowed disabled:opacity-60"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "10px 12px",
                      borderRadius: 10,
                      background: stepActive ? "var(--accent-soft)" : "transparent",
                    }}
                  >
                    <div
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background:
                          stepDone || stepActive ? "var(--accent)" : "var(--fill-quaternary)",
                        color: stepDone || stepActive ? "#fff" : "var(--label-tertiary)",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      {stepDone ? <Check className="h-3 w-3" strokeWidth={3} /> : index + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate"
                        style={{
                          fontSize: 13,
                          fontWeight: stepActive ? 600 : 500,
                          color: stepActive ? "var(--accent-on-soft)" : "var(--label)",
                        }}
                      >
                        {stepItem.label}
                      </div>
                      <div
                        className="truncate"
                        style={{
                          fontSize: 11,
                          color: stepActive ? "var(--accent-on-soft)" : "var(--label-tertiary)",
                          opacity: stepActive ? 0.8 : 1,
                          marginTop: 1,
                        }}
                      >
                        {stepItem.hint}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>

          <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden lg:px-0">
            <div
              className="scrollbar-hidden min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pt-4 pb-6 sm:px-6 sm:pt-5 sm:pb-8 lg:px-12 lg:pt-8 lg:pb-8"
              onScroll={handleWizardContentScroll}
            >
            <div className="shrink-0 min-w-0">
              <div
                className="text-[12px] sm:text-[13px] lg:text-[14px]"
                style={{
                  fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                  fontStyle: "italic",
                  fontWeight: 400,
                  color: "var(--label-tertiary)",
                  letterSpacing: -0.1,
                }}
              >
                passo {flowXCurrentStepIndex} de 5
              </div>
              <div className="mt-1 min-w-0">
                <h2
                  className="max-w-full break-words text-[24px] font-bold leading-[1.08] tracking-[-0.04em] text-text sm:max-w-[540px] sm:text-[32px] sm:leading-[1.05] lg:text-[36px]"
                  style={{
                    margin: "4px 0 8px",
                  }}
                >
                  {flowXCurrentStepTitle}
                </h2>
                <span className="sr-only">{wizardVisibleStepLabel}</span>
                <p className="max-w-full text-[14px] leading-[1.55] text-[color:var(--label-secondary)] sm:max-w-[520px] sm:text-[15px]">
                  {flowXCurrentStepDescription}
                </p>
              </div>
              {wizardStepLoadingLabel ? (
                <div
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
                  style={{ border: "0.5px solid var(--sep)", background: "var(--bg-elevated)" }}
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-blue" />
                  <span className="text-[11px] font-semibold" style={{ color: "var(--label-secondary)" }}>
                    {wizardStepLoadingLabel}
                  </span>
                </div>
              ) : null}

              {wizardStep === 1 && wizardSearchMode === "career" && wizardModeSelectionDone ? (
                <div
                  className="mt-6 max-w-[520px] rounded-xl px-4 py-3"
                  style={{ border: "0.5px solid var(--sep)", background: "var(--bg-elevated)" }}
                >
                  <BufferedSearchInput
                    value={wizardCareerSearch}
                    onCommit={setWizardCareerSearch}
                    placeholder="Buscar profissão"
                    className="w-full bg-transparent text-sm font-medium outline-none"
                  />
                </div>
              ) : null}

              {wizardStep === 2 ? (
                <div
                  className="mt-6 flex max-w-[520px] items-center gap-2.5 rounded-xl px-[14px] py-3"
                  style={{ border: "0.5px solid var(--sep)", background: "var(--bg-elevated)" }}
                >
                  <Search className="h-4 w-4" style={{ color: "var(--label-tertiary)" }} />
                  <BufferedSearchInput
                    value={wizardContestSearch}
                    onCommit={setWizardContestSearch}
                    placeholder="Buscar concurso ou banca..."
                    className="w-full bg-transparent text-sm font-medium outline-none"
                  />
                </div>
              ) : null}

              {wizardStep === 3 ? (
                <div
                  className="mt-6 flex max-w-[520px] items-center gap-2.5 rounded-xl px-[14px] py-3"
                  style={{ border: "0.5px solid var(--sep)", background: "var(--bg-elevated)" }}
                >
                  <Search className="h-4 w-4" style={{ color: "var(--label-tertiary)" }} />
                  <BufferedSearchInput
                    value={wizardSubjectSearch}
                    onCommit={setWizardSubjectSearch}
                    placeholder="Buscar matéria..."
                    className="w-full bg-transparent text-sm font-medium outline-none"
                  />
                </div>
              ) : null}
            </div>
          {wizardShowSearchModeSelector ? (
            <div className="space-y-3">
              <div className="text-label font-semibold uppercase tracking-[0.22em] text-muted">
                Como quer começar?
              </div>
              <div className="relative -mx-4 rounded-2xl bg-[color:var(--ds-surface-modal)] md:mx-0">
                <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[color:var(--ds-surface-modal)] to-transparent md:hidden" />
                <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[color:var(--ds-surface-modal)] to-transparent md:hidden" />
                <div
                  ref={wizardSearchModeCarouselRef}
                  className="scrollbar-hidden flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 md:grid md:gap-6 md:overflow-visible md:px-0 md:pb-0 md:snap-none md:grid-cols-2"
                >
                  <button
                    type="button"
                    onClick={() => onWizardSearchModeChange("career")}
                    disabled={wizardNavigationLocked}
                    className={cn(
                      "group w-full shrink-0 snap-center text-left md:shrink md:snap-none",
                      wizardNavigationLocked && "cursor-not-allowed opacity-70",
                    )}
                  >
                    <Card
                      className={cn(
                        "h-full overflow-hidden border-border bg-[color:var(--ds-surface)] transition hover:-translate-y-1 hover:shadow-lg",
                        wizardSearchMode === "career" &&
                          "border-[color:var(--brand-purple)] shadow-[0_0_0_1px_rgba(122,77,255,0.35),0_12px_28px_rgba(122,77,255,0.18)]",
                      )}
                    >
                      <div className={cn("h-1", wizardSearchMode === "career" ? "bg-brand-purple" : "bg-brand-purple/50")} />
                      <CardContent className="flex min-h-[260px] flex-col gap-5 p-6">
                        <div className="flex items-start justify-between gap-3">
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-purple/15">
                            <Briefcase className="h-7 w-7 text-brand-purple" />
                          </span>
                          <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-label font-semibold text-muted">
                            Com profissão
                          </span>
                        </div>
                        <div className="space-y-3">
                          <div className="font-display text-h4 text-text">Por profissão</div>
                          <p className="text-body text-muted">
                            Escolha a área primeiro e encontre concursos com contexto mais preciso.
                          </p>
                        </div>
                        <div className="mt-auto">
                          <span className="inline-flex items-center gap-2 text-ui font-semibold text-brand-purple transition-transform group-hover:translate-x-1">
                            {wizardSearchMode === "career" ? "Selecionado" : "Escolher este modo"}
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </button>

                  <button
                    type="button"
                    onClick={() => onWizardSearchModeChange("contest")}
                    disabled={wizardNavigationLocked}
                    className={cn(
                      "group w-full shrink-0 snap-center text-left md:shrink md:snap-none",
                      wizardNavigationLocked && "cursor-not-allowed opacity-70",
                    )}
                  >
                    <Card
                      className={cn(
                        "h-full overflow-hidden border-border bg-[color:var(--ds-surface)] transition hover:-translate-y-1 hover:shadow-lg",
                        wizardSearchMode === "contest" &&
                          "border-brand-blue shadow-[0_0_0_1px_rgba(79,107,255,0.35),0_12px_28px_rgba(79,107,255,0.2)]",
                      )}
                    >
                      <div className={cn("h-1", wizardSearchMode === "contest" ? "bg-brand-blue" : "bg-brand-blue/50")} />
                      <CardContent className="flex min-h-[260px] flex-col gap-5 p-6">
                        <div className="flex items-start justify-between gap-3">
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-blue/15">
                            <Landmark className="h-7 w-7 text-brand-blue" />
                          </span>
                          <span className="inline-flex rounded-full border border-border bg-surface px-3 py-1 text-label font-semibold text-muted">
                            Mais rápido
                          </span>
                        </div>
                        <div className="space-y-3">
                          <div className="font-display text-h4 text-text">Direto ao concurso</div>
                          <p className="text-body text-muted">
                            Pule a profissão e vá direto para concursos quando já souber o destino.
                          </p>
                        </div>
                        <div className="mt-auto">
                          <span className="inline-flex items-center gap-2 text-ui font-semibold text-brand-blue transition-transform group-hover:translate-x-1">
                            {wizardSearchMode === "contest" ? "Selecionado" : "Escolher este modo"}
                            <ChevronRight className="h-4 w-4" />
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
                    key={`wizard-search-mode-dot-${index}`}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      wizardSearchModeCarouselIndex === index ? "w-6 bg-brand-blue" : "w-1.5 bg-border",
                    )}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {wizardStep === 1 && wizardSearchMode === "career" && wizardModeSelectionDone ? (
            <div className="space-y-4">
              {wizardCareersLoading ? (
                <>
                  <div className="scrollbar-hidden max-h-[min(52dvh,560px)] sm:max-h-[min(56dvh,620px)] md:max-h-[720px] overflow-y-auto overscroll-contain pr-1 md:hidden">
                    <div className="space-y-2">
                      {Array.from({ length: WIZARD_GRID_PAGE_SIZE }).map((_, index) => (
                        <MobileSelectionRowSkeleton key={`wizard-career-row-skeleton-${index}`} />
                      ))}
                    </div>
                  </div>
                  <div className="scrollbar-hidden hidden max-h-[min(52dvh,560px)] sm:max-h-[min(56dvh,620px)] md:max-h-[720px] overflow-y-auto overscroll-contain pr-2 md:block">
                    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
                      {Array.from({ length: WIZARD_GRID_PAGE_SIZE }).map((_, index) => (
                        <NetflixCardSkeleton key={`career-skeleton-${index}`} aspect="poster" stretch />
                      ))}
                    </div>
                  </div>
                </>
              ) : wizardFilteredCareers.length ? (
                <>
                  <div
                    className="scrollbar-hidden max-h-[min(52dvh,560px)] sm:max-h-[min(56dvh,620px)] md:max-h-[720px] overflow-y-auto overscroll-contain pr-1 md:hidden"
                    onScroll={(event) =>
                      onGridScroll(
                        event,
                        wizardHasMoreCareers,
                        setWizardCareerVisibleCount,
                        wizardFilteredCareers.length,
                        WIZARD_GRID_PAGE_SIZE,
                      )
                    }
                  >
                    <div className="space-y-2">
                      {wizardVisibleCareers.map((career) => (
                        <MobileSelectionRow
                          key={`wizard-career-row-${career.id}`}
                          title={career.name}
                          subtitle="Profissão"
                          imageUrl={career.imageUrl ?? undefined}
                          selected={wizardSelectedCareerId === career.id}
                          onClick={() => onWizardCareerSelect(career.id)}
                          disabled={wizardNavigationLocked}
                        />
                      ))}
                    </div>
                  </div>
                  <div
                    className="scrollbar-hidden hidden max-h-[min(52dvh,560px)] sm:max-h-[min(56dvh,620px)] md:max-h-[720px] overflow-y-auto overscroll-contain pr-2 md:block"
                    onScroll={(event) =>
                      onGridScroll(
                        event,
                        wizardHasMoreCareers,
                        setWizardCareerVisibleCount,
                        wizardFilteredCareers.length,
                        WIZARD_GRID_PAGE_SIZE,
                      )
                    }
                  >
                    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
                      {wizardVisibleCareers.map((career) => (
                        <NetflixCard
                          key={career.id}
                          title={career.name}
                          imageUrl={career.imageUrl ?? undefined}
                          aspect="poster"
                          size="sm"
                          selected={wizardSelectedCareerId === career.id}
                          onClick={() => onWizardCareerSelect(career.id)}
                          disabled={wizardNavigationLocked}
                          stretch
                        />
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <PlannerEmptyState title={PLANNER_EMPTY_COPY.wizardCareersNoDataTitle} />
              )}
            </div>
          ) : null}

          {wizardStep === 2 ? (
            <div className="space-y-4 pt-6">
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--label-tertiary)",
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                }}
              >
                Meus concursos
              </div>
              {showContestLoadingSkeleton ? (
                <div className="flex max-w-[720px] flex-col gap-2">
                  {Array.from({ length: Math.min(8, WIZARD_GRID_PAGE_SIZE) }).map((_, index) => (
                    <div
                      key={`wizard-contest-row-skeleton-${index}`}
                      className="animate-pulse rounded-[14px] p-4"
                      style={{ border: "0.5px solid var(--sep)", background: "var(--bg-elevated)" }}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="h-[42px] w-[42px] rounded-xl"
                          style={{ background: "var(--fill-quaternary)" }}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="h-4 w-52 rounded-full"
                            style={{ background: "var(--fill-tertiary)" }}
                          />
                        </div>
                        <div
                          className="h-[22px] w-[22px] rounded-full"
                          style={{ border: "1.5px solid var(--fill-tertiary)" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : wizardFilteredContests.length ? (
                <div className="flex max-w-[720px] flex-col gap-2">
                  {wizardVisibleContests.map((contest, index) => {
                    const selected = wizardSelectedContestId === contest.id
                    const tone = getContestAvatarTone(index)
                    const contestMeta = contestCardMetaById[contest.id] ?? null
                    const contestImage =
                      resolveImageUrl(contest.imageUrl) ||
                      resolveImageUrl(contestMeta?.imageUrl) ||
                      null
                    const contestImageSrc =
                      contestImage ? resolveImageThumbUrl(contestImage) || contestImage : ""
                    const canRenderContestImage = Boolean(
                      contestImageSrc && !brokenContestImageSrcMap[contestImageSrc],
                    )
                    return (
                      <button
                        key={`wizard-contest-row-${contest.id}`}
                        type="button"
                        onClick={() => onWizardContestSelect(contest.id)}
                        disabled={wizardNavigationLocked}
                        className="flex items-center gap-3 rounded-[14px] px-4 py-[14px] text-left transition disabled:cursor-not-allowed disabled:opacity-60"
                        style={{
                          background: selected ? "var(--accent-soft)" : "var(--bg-elevated)",
                          border: selected ? "1.5px solid var(--accent)" : "0.5px solid var(--sep)",
                        }}
                      >
                        <div className="h-[42px] w-[42px] shrink-0 overflow-hidden rounded-xl">
                          {canRenderContestImage ? (
                            <img
                              src={contestImageSrc}
                              alt={contest.name}
                              className="h-full w-full object-cover"
                              loading="lazy"
                              onError={() => onMarkImageBroken(contestImageSrc)}
                            />
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center text-[16px] font-semibold"
                              style={{ color: tone.text, background: tone.bg }}
                            >
                              {getContestInitial(contest.name)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className="truncate"
                            style={{
                              fontSize: 14.5,
                              fontWeight: 600,
                              color: selected ? "var(--accent-on-soft)" : "var(--label)",
                            }}
                          >
                            {contest.name}
                          </div>
                        </div>
                        {selected ? (
                          <span
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                            style={{ background: "var(--accent)" }}
                          >
                            <Check className="h-[13px] w-[13px]" strokeWidth={3} style={{ color: "#fff" }} />
                          </span>
                        ) : (
                          <span
                            className="h-[22px] w-[22px] rounded-full"
                            style={{ border: "1.5px solid var(--fill-tertiary)" }}
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div
                  className="flex max-w-[720px] items-center justify-center rounded-[18px] px-6 py-8 text-center"
                  style={{
                    border: "0.5px dashed var(--sep)",
                    background: "var(--bg-secondary)",
                  }}
                >
                  <span
                    className="text-[15px] font-semibold"
                    style={{ color: "var(--label-secondary)" }}
                  >
                    Nenhum concurso encontrado
                  </span>
                </div>
              )}

            </div>
          ) : null}

          {wizardStep === 3 ? (
            <div className="space-y-6 pt-6">
              {wizardSubjectsLoading ? (
                <div className="max-w-[720px] space-y-2">
                  {Array.from({ length: Math.min(6, WIZARD_GRID_PAGE_SIZE) }).map((_, index) => (
                    <div
                      key={`wizard-subject-row-skeleton-${index}`}
                      className="h-11 w-48 animate-pulse rounded-full"
                      style={{ background: "var(--fill-quaternary)" }}
                    />
                  ))}
                </div>
              ) : (
                <>
                  <div className="max-w-[720px] space-y-5">
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "var(--label-tertiary)",
                          textTransform: "uppercase",
                          letterSpacing: 0.6,
                          marginBottom: 10,
                        }}
                      >
                        Matérias selecionadas
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedSubjectOptions.map((subject, index) => {
                          const chipColor = resolveSubjectColor(subject.color, index)
                          return (
                            <button
                              key={`wizard-selected-subject-${subject.id}`}
                              type="button"
                              onClick={() => onToggleWizardSubject(subject.id)}
                              disabled={wizardSelectAllSubjectsLoading || wizardNavigationLocked}
                              className="inline-flex items-center gap-2 rounded-full px-[14px] py-[9px] text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60"
                              style={{
                                background: `${chipColor}1A`,
                                color: chipColor,
                                border: `1px solid ${chipColor}`,
                              }}
                            >
                              <Check className="h-[13px] w-[13px]" strokeWidth={2.5} />
                              {formatSubjectName(subject.name)}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2" style={{ marginBottom: 10 }}>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "var(--label-tertiary)",
                            textTransform: "uppercase",
                            letterSpacing: 0.6,
                          }}
                        >
                          Disponíveis
                        </div>
                        <button
                          type="button"
                          onClick={() => void onSelectAllWizardSubjects()}
                          disabled={wizardSelectAllSubjectsLoading || wizardNavigationLocked}
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-60"
                          style={{ color: "var(--accent)" }}
                        >
                          <Check className="h-[13px] w-[13px]" strokeWidth={2.5} />
                          {wizardSelectAllSubjects ? "Deselecionar todas" : "Selecionar todas do edital"}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {availableSubjectOptions.map((subject) => (
                          <button
                            key={`wizard-available-subject-${subject.id}`}
                            type="button"
                            onClick={() => onToggleWizardSubject(subject.id)}
                            disabled={wizardSelectAllSubjectsLoading || wizardNavigationLocked}
                            className="inline-flex items-center gap-2 rounded-full px-[14px] py-[9px] text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60"
                            style={{
                              background: "var(--bg-elevated)",
                              color: "var(--label)",
                              border: "0.5px solid var(--sep)",
                            }}
                          >
                            <Plus
                              className="h-[13px] w-[13px]"
                              strokeWidth={2}
                              style={{ color: "var(--label-tertiary)" }}
                            />
                            {formatSubjectName(subject.name)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {!wizardFilteredSubjects.length ? (
                    <PlannerEmptyState
                      title={PLANNER_EMPTY_COPY.wizardSubjectsNoDataTitle}
                      description={PLANNER_EMPTY_COPY.wizardSubjectsNoDataDescription}
                      className="mt-4"
                    />
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {wizardStep === 4 ? (
            <div className="max-w-[920px] space-y-4 pt-3">
              <div className="grid gap-4 md:grid-cols-[1.05fr_0.95fr]">
                <button
                  type="button"
                  onClick={() => setWizardPlanMode("automatic")}
                  aria-pressed={wizardPlanMode === "automatic"}
                  className={cn(
                    "flex h-full min-h-[318px] flex-col rounded-[28px] border p-6 text-left transition-all sm:p-7",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40",
                    wizardPlanMode !== "automatic" && "hover:border-brand-purple/30",
                  )}
                  style={{
                    background:
                      wizardPlanMode === "automatic" ? "var(--accent-soft)" : "var(--bg-elevated)",
                    borderColor:
                      wizardPlanMode === "automatic"
                        ? "var(--accent-outline)"
                        : "var(--sep)",
                    boxShadow:
                      wizardPlanMode === "automatic" ? "var(--shadow-lg)" : "var(--shadow-1)",
                  }}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className="inline-flex h-12 w-12 items-center justify-center rounded-2xl"
                      style={{
                        background:
                          wizardPlanMode === "automatic"
                            ? "linear-gradient(135deg, var(--accent-soft-2), var(--accent-soft))"
                            : "var(--accent-soft)",
                        color: "var(--accent-on-soft)",
                      }}
                    >
                      <Sparkles className="h-5 w-5" />
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="text-[34px] font-semibold tracking-[-0.05em] text-text">
                      Automático
                    </div>
                    <p className="mt-3 max-w-[360px] text-[15px] leading-[1.5] text-muted">
                      Deixe o Estudo montar e ajustar seu ciclo a partir da disponibilidade,
                      dificuldade e peso de cada matéria.
                    </p>
                  </div>

                  <div className="mt-auto flex items-end justify-end pt-12">
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 shrink-0 rounded-full border transition-colors",
                        wizardPlanMode === "automatic" ? "border-[color:var(--accent)] bg-[color:var(--accent)]" : "",
                      )}
                      style={
                        wizardPlanMode === "automatic"
                          ? undefined
                          : { borderColor: "var(--sep-opaque)" }
                      }
                    >
                      {wizardPlanMode === "automatic" ? (
                        <Check className="m-auto h-3.5 w-3.5 text-white" />
                      ) : null}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWizardPlanMode("manual")}
                  aria-pressed={wizardPlanMode === "manual"}
                  className={cn(
                    "flex h-full min-h-[318px] flex-col rounded-[28px] border p-6 text-left transition-all sm:p-7",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40",
                    wizardPlanMode !== "manual" && "hover:border-brand-purple/25",
                  )}
                  style={{
                    background:
                      wizardPlanMode === "manual" ? "var(--accent-soft)" : "var(--bg-elevated)",
                    borderColor:
                      wizardPlanMode === "manual"
                        ? "var(--accent-outline)"
                        : "var(--sep)",
                    boxShadow: wizardPlanMode === "manual" ? "var(--shadow-lg)" : "var(--shadow-1)",
                  }}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className="inline-flex h-12 w-12 items-center justify-center rounded-2xl"
                      style={{ background: "var(--fill-quaternary)", color: "var(--label-secondary)" }}
                    >
                      <Pencil className="h-5 w-5" />
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="text-[34px] font-semibold tracking-[-0.05em] text-text">
                      Manual
                    </div>
                    <p className="mt-3 max-w-[360px] text-[15px] leading-[1.5] text-muted">
                      Escolha você mesmo o que cai em cada dia, com liberdade total para metas,
                      cadência e ajustes finos.
                    </p>
                  </div>

                  <div className="mt-auto flex items-end justify-end pt-12">
                    <span
                      className={cn(
                        "inline-flex h-6 w-6 shrink-0 rounded-full border transition-colors",
                        wizardPlanMode === "manual" ? "border-[color:var(--accent)] bg-[color:var(--accent)]" : "",
                      )}
                      style={
                        wizardPlanMode === "manual"
                          ? undefined
                          : { borderColor: "var(--sep-opaque)" }
                      }
                    >
                      {wizardPlanMode === "manual" ? (
                        <Check className="m-auto h-3.5 w-3.5 text-white" />
                      ) : null}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          ) : null}

          {wizardStep === 5 ? (
            wizardPlanMode === "automatic" ? (
              <div className="max-w-[920px] pt-3">
                <AvailabilityPicker
                  defaultHoursPerDay={wizardAvailabilityHoursPerDay}
                  defaultDayHours={wizardAvailabilityDayHours}
                  defaultSelectedDays={wizardSelectedAvailabilityDays}
                  defaultPreferredWindow={wizardAvailabilityPreferredWindow}
                  defaultBlockDuration={wizardAvailabilityBlockDuration}
                  defaultSpacedReviewsEnabled={wizardAutoSpacedReviewsEnabled}
                  defaultBiweeklyMockExamsEnabled={wizardAutoBiweeklyMockExamsEnabled}
                  variant="planner"
                  className="h-full"
                  onAvailabilityChange={onWizardAvailabilityChange}
                />
              </div>
            ) : (
              <PlannerEmptyState
                title="Este passo é exclusivo do modo automático."
                description="No modo manual você pode seguir direto para configurar o planejamento."
                className="p-5"
              />
            )
          ) : null}

          {wizardStep === 6 ? (
            <div className="min-w-0 space-y-6 overflow-x-hidden">
              {wizardPlanMode === "manual" ? (
                wizardSubjectPlans.length ? (
                wizardSubjectPlans.map((subjectPlan) => {
                  const isCustomColor = !PLAN_COLOR_VALUES.some(
                    (color) => normalizeColor(color) === normalizeColor(subjectPlan.color),
                  )
                  const isExpanded = expandedSubjectPlanIds.includes(subjectPlan.id)
                  const collapseId = `subject-plan-${subjectPlan.id}`
                  return (
                    <div
                      key={`subject-plan-${subjectPlan.id}`}
                      className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-5"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleSubjectPlanCollapse(subjectPlan.id)}
                        aria-expanded={isExpanded}
                        aria-controls={collapseId}
                        className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
                      >
                        <div>
                          <div className="text-sm font-semibold text-text">{subjectPlan.name}</div>
                          <div className="text-xs text-muted">
                            Defina metas e recorrência para esta matéria.
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: subjectPlan.color }}
                          />
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 text-muted transition-transform",
                              isExpanded && "rotate-180",
                            )}
                          />
                        </div>
                      </button>

                      {isExpanded ? (
                        <div id={collapseId} className="mt-4 space-y-5">
                          <div>
                            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                              Cor da matéria
                            </div>
                            <div className="mt-3 grid w-full grid-cols-[repeat(8,minmax(0,1fr))_auto] items-center justify-items-center gap-3">
                              {PLAN_COLOR_VALUES.map((color) => (
                                <button
                                  key={`subject-color-${subjectPlan.id}-${color}`}
                                  type="button"
                                  className={cn(
                                    "relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-transparent transition",
                                    normalizeColor(color) === normalizeColor(subjectPlan.color)
                                      ? "border-brand-purple"
                                      : "border-border hover:border-brand-purple/50",
                                  )}
                                  onClick={() => onUpdateWizardSubjectColor(subjectPlan.id, color)}
                                  aria-label={`Selecionar cor ${color}`}
                                >
                                  <span className="h-6 w-6 rounded-full" style={{ backgroundColor: color }} />
                                </button>
                              ))}
                              <label className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-border transition focus-within:ring-2 focus-within:ring-brand-blue">
                                <input
                                  type="color"
                                  value={subjectPlan.color}
                                  onChange={(event) => onUpdateWizardSubjectColor(subjectPlan.id, event.target.value)}
                                  className="absolute inset-0 cursor-pointer opacity-0"
                                  aria-label="Escolher outra cor"
                                />
                                <span
                                  className="absolute inset-1 rounded-full"
                                  style={{ backgroundColor: isCustomColor ? subjectPlan.color : "transparent" }}
                                />
                                <PaintBucket className="relative h-4 w-4 text-muted" />
                              </label>
                            </div>
                          </div>

                          <div className="space-y-4">
                            {subjectPlan.goals.map((goal, index) => {
                              const goalTypeLabel =
                                STUDY_GOAL_OPTIONS.find((option) => option.value === goal.type)?.label ?? "Meta"

                              return (
                                <div
                                  key={`goal-${subjectPlan.id}-${goal.id}`}
                                  className="rounded-xl border border-border bg-[color:var(--bg-elevated)] p-4 shadow-[var(--shadow-1)]"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="text-sm font-semibold text-text">Meta {index + 1}</div>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 rounded-full"
                                      onClick={() => onRemoveWizardGoal(subjectPlan.id, goal.id)}
                                      disabled={subjectPlan.goals.length <= 1}
                                      aria-label="Remover meta"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                  <div className="mt-3 grid gap-3">
            <div className="grid gap-2">
                                      <Label>Tipo da meta</Label>
                                      <select
                                        className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                                        value={goal.type}
                                        onChange={(event) => {
                                          const nextType = event.target.value as StudyPlanGoalType
                                          onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                            type: nextType,
                                            ...(nextType === "horarios"
                                              ? {
                                                  start_time: goal.start_time || "",
                                                  end_time: goal.end_time || "",
                                                }
                                              : {
                                                  start_time: "",
                                                  end_time: "",
                                                }),
                                          })
                                        }}
                                      >
                                        {STUDY_GOAL_OPTIONS.map((option) => (
                                          <option key={option.value} value={option.value}>
                                            {option.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    {goal.type !== "horarios" ? (
                                      <div className="grid gap-2">
                                        <Label>{goalTypeLabel}</Label>
                                        <Input
                                          type="number"
                                          min={1}
                                          value={goal.target}
                                          placeholder="Ex: 20"
                                          onChange={(event) =>
                                            onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                              target: event.target.value,
                                            })
                                          }
                                        />
                                      </div>
                                    ) : null}
                                    {goal.type === "horarios" ? (
                                      <div className="grid grid-cols-2 gap-3">
                                        <div className="grid gap-2">
                                          <Label>Inicio</Label>
                                          <Input
                                            type="time"
                                            value={goal.start_time}
                                            onChange={(event) =>
                                              onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                                start_time: event.target.value,
                                              })
                                            }
                                          />
                                        </div>
                                        <div className="grid gap-2">
                                          <Label>Fim</Label>
                                          <Input
                                            type="time"
                                            value={goal.end_time}
                                            onChange={(event) =>
                                              onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                                end_time: event.target.value,
                                              })
                                            }
                                          />
                                        </div>
                                      </div>
                                    ) : null}
                                    <div className="grid gap-2">
                                      <Label>Tipo de ciclo</Label>
                                      <select
                                        className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                                        value={goal.cycle}
                                        onChange={(event) =>
                                          onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                            cycle: event.target.value as StudyPlanGoal["cycle"],
                                            cycle_days:
                                              event.target.value === "daily" && goal.cycle_days.length === 0
                                                ? [1, 2, 3, 4, 5]
                                                : goal.cycle_days,
                                          })
                                        }
                                      >
                                        {STUDY_CYCLE_OPTIONS.map((option) => (
                                          <option key={option.value} value={option.value}>
                                            {option.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    {goal.cycle === "daily" ? (
                                      <div className="grid gap-2">
                                        <Label>Dias da semana</Label>
                                        <div className="flex flex-wrap gap-2">
                                          {WEEK_DAYS.map((day) => {
                                            const isSelected = goal.cycle_days.includes(day.value)
                                            return (
                                              <button
                                                key={`goal-day-${subjectPlan.id}-${goal.id}-${day.value}`}
                                                type="button"
                                                onClick={() =>
                                                  onToggleWizardGoalDay(subjectPlan.id, goal.id, day.value)
                                                }
                                                className={cn(
                                                  "rounded-full border px-3 py-1 text-xs font-semibold transition",
                                                  isSelected
                                                    ? "border-brand-purple bg-brand-purple/10 text-[color:var(--brand-purple)]"
                                                    : "border-border text-muted hover:border-brand-purple/40 hover:text-text",
                                                )}
                                              >
                                                {day.short}
                                              </button>
                                            )
                                          })}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="grid gap-2">
                                        <Label>Dias do ciclo</Label>
                                        <select
                                          className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                                          value={
                                            goal.cycle_days.some((day) => day === 0 || day === 6)
                                              ? "all"
                                              : "weekdays"
                                          }
                                          onChange={(event) =>
                                            onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                              cycle_days:
                                                event.target.value === "all"
                                                  ? [0, 1, 2, 3, 4, 5, 6]
                                                  : [1, 2, 3, 4, 5],
                                            })
                                          }
                                        >
                                          <option value="weekdays">Exceto sábado e domingo</option>
                                          <option value="all">Todos os dias</option>
                                        </select>
                                      </div>
                                    )}
                                    <div
                                      className={cn(
                                        "rounded-lg border border-dashed border-border bg-[color:var(--ds-surface)] p-3",
                                        !wizardCanLimitToExamDate &&
                                          "opacity-50 grayscale cursor-not-allowed",
                                      )}
                                      aria-disabled={!wizardCanLimitToExamDate}
                                    >
                                      <label className="flex items-start gap-3 text-sm text-text">
                                        <Checkbox
                                          checked={goal.limit_to_exam_date}
                                          onChange={(event) =>
                                            onUpdateWizardGoal(subjectPlan.id, goal.id, {
                                              limit_to_exam_date: event.target.checked,
                                            })
                                          }
                                          disabled={!wizardCanLimitToExamDate}
                                        />
                                        <div className="space-y-1">
                                          <div className="font-semibold">
                                            Limitar meta até a data da prova
                                          </div>
                                          <div className="text-xs text-muted">{wizardExamDateHint}</div>
                                        </div>
                                      </label>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                            <Button
                              variant="outline"
                              size="sm"
                              className="rounded-full"
                              onClick={() => onAddWizardGoal(subjectPlan.id)}
                            >
                              Adicionar meta
                            </Button>
                          </div>
                    </div>
                  ) : null}
                    </div>
                  )
                })
              ) : (
                <PlannerEmptyState
                  variant="compact"
                  title={PLANNER_EMPTY_COPY.wizardSelectSubjectsRequired}
                  className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small"
                />
              )
              ) : wizardPlanMode === "automatic" ? (
                <div className="max-w-[920px] min-w-0 pb-8 pt-3">
                  <SubjectPriorityPicker
                    key={`wizard-subject-priority-${wizardSelectedSubjectIds.join("|")}`}
                    subjects={wizardPrioritySubjects.map((subject) => ({
                      id: subject.id,
                      name: formatSubjectName(subject.name),
                    }))}
                    defaultPriorities={wizardSubjectPriorityDefaults}
                    subjectStats={distributionRows}
                    weeklyHours={previewWeeklyHours}
                    onPrioritiesChange={onWizardSubjectPrioritiesChange}
                    onColorChange={onUpdateWizardSubjectColor}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
            </div>

            {wizardFooterPrimaryLabel ? (
              <div
                className="hidden shrink-0 lg:block"
                style={{
                  borderTop: "0.5px solid var(--sep)",
                  padding: "14px 48px",
                  background: "var(--bg)",
                }}
              >
                <div className="flex items-center gap-3">
                  {wizardFooterBackLabel ? (
                    <button
                      type="button"
                      onClick={onWizardFooterBack}
                      disabled={wizardNavigationLocked}
                      className="inline-flex items-center gap-1 px-3 py-2 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60"
                      style={{ color: "var(--label-secondary)" }}
                    >
                      <ChevronDown className="h-[13px] w-[13px] rotate-90" />
                      {wizardFooterBackLabel}
                    </button>
                  ) : null}
                  <div className="flex-1" />
                  <div className="truncate text-xs" style={{ color: "var(--label-tertiary)" }}>
                    {wizardFooterShowsCheck ? "✓ " : ""}
                    {wizardFooterContextLabel}
                  </div>
                  <button
                    type="button"
                    onClick={onWizardFooterPrimary}
                    disabled={wizardFooterPrimaryDisabled}
                    className="rounded-[10px] px-5 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
                    style={{ background: "var(--accent)" }}
                  >
                    {wizardFooterPrimaryLabel}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <aside
            className="hidden min-h-0 overflow-hidden lg:block"
            style={{ borderLeft: "0.5px solid var(--sep)", background: "var(--bg-secondary)" }}
          >
            <div className="h-full min-h-0 overflow-y-auto" style={{ padding: "24px 28px" }}>
              {wizardStep === 2 ? (
                <div className="flex h-full flex-col gap-4">
                  {hasContestSelection ? (
                    <>
                      <div>
                        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 2 }}>
                          Seu concurso
                        </div>
                      </div>

                      <div
                        style={{
                          background: "linear-gradient(135deg, var(--accent-soft), var(--bg-elevated))",
                          borderRadius: 18,
                          padding: 18,
                          border: "0.5px solid var(--sep)",
                          display: "flex",
                          flexDirection: "column",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl">
                            {canRenderSelectedContestImage ? (
                              <img
                                src={selectedContestImageSrc}
                                alt={contestHeroName}
                                className="h-full w-full object-cover"
                                loading="lazy"
                                onError={() => onMarkImageBroken(selectedContestImageSrc)}
                              />
                            ) : (
                              <div
                                className="flex h-full w-full items-center justify-center text-[16px] font-semibold"
                                style={{ color: selectedContestTone.text, background: selectedContestTone.bg }}
                              >
                                {getContestInitial(contestHeroName)}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate" style={{ fontSize: 15, fontWeight: 700, letterSpacing: -0.2 }}>
                              {contestHeroName}
                            </div>
                            <div className="truncate" style={{ fontSize: 12, color: "var(--label-secondary)", marginTop: 2 }}>
                              {contestPreviewSecondaryInfo}
                            </div>
                          </div>
                        </div>
                        <div style={{ height: 1, background: "var(--sep)" }} />
                        <div className={cn("grid gap-3", contestHasUpcomingExamDate ? "grid-cols-2" : "grid-cols-1")}>
                          {contestHasUpcomingExamDate ? (
                            <div>
                              <div
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color: "var(--label-tertiary)",
                                  textTransform: "uppercase",
                                  letterSpacing: 0.8,
                                }}
                              >
                                Prova em
                              </div>
                              <div className="mt-1 flex items-baseline gap-1">
                                <div
                                  style={{
                                    fontSize: 28,
                                    fontWeight: 700,
                                    letterSpacing: -0.8,
                                    color: "var(--accent)",
                                  }}
                                >
                                  {contestCountdownDays ?? "--"}
                                </div>
                                <div style={{ fontSize: 12, color: "var(--label-secondary)" }}>dias</div>
                              </div>
                              <div style={{ fontSize: 11, color: "var(--label-tertiary)", marginTop: 2 }}>
                                {contestPreviewDateLabel}
                              </div>
                            </div>
                          ) : null}
                          <div>
                            <div
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                color: "var(--label-tertiary)",
                                textTransform: "uppercase",
                                letterSpacing: 0.8,
                              }}
                            >
                              Salário
                            </div>
                            {contestSalaryLoading ? (
                              <>
                                <div
                                  className="animate-pulse"
                                  style={{
                                    height: 18,
                                    width: 80,
                                    borderRadius: 6,
                                    background: "var(--fill-tertiary)",
                                    marginTop: 6,
                                  }}
                                />
                                <div
                                  className="animate-pulse"
                                  style={{
                                    height: 12,
                                    width: 56,
                                    borderRadius: 4,
                                    background: "var(--fill-quaternary)",
                                    marginTop: 4,
                                  }}
                                />
                              </>
                            ) : (
                              <>
                                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6 }}>
                                  {contestSalaryLabel}
                                </div>
                                <div
                                  style={{ fontSize: 11, color: "var(--label-tertiary)", marginTop: 2 }}
                                >
                                  {contestSalaryHint}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div
                          style={{
                            fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                            fontStyle: "italic",
                            fontWeight: 400,
                            fontSize: 13,
                            color: "var(--label-tertiary)",
                            letterSpacing: -0.1,
                            marginBottom: 8,
                          }}
                        >
                          edital
                        </div>
                        <div
                          style={{
                            background: "var(--bg-elevated)",
                            borderRadius: 12,
                            padding: "12px 14px",
                            border: "0.5px solid var(--sep)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div className="flex justify-between text-xs">
                            <span style={{ color: "var(--label-secondary)" }}>Matérias previstas</span>
                            <span className="font-semibold">
                              {typeof contestSubjectCount === "number" && Number.isFinite(contestSubjectCount)
                                ? contestSubjectCount.toLocaleString("pt-BR")
                                : "—"}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span style={{ color: "var(--label-secondary)" }}>Questões</span>
                            <span className="font-semibold">
                              {typeof contestQuestionsCount === "number" &&
                              Number.isFinite(contestQuestionsCount)
                                ? contestQuestionsCount.toLocaleString("pt-BR")
                                : "—"}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span style={{ color: "var(--label-secondary)" }}>Inscrições</span>
                            <span className="font-semibold">{contestRegistrationSummary}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ opacity: 0.5 }}>
                        <div
                          style={{
                            fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                            fontStyle: "italic",
                            fontWeight: 400,
                            fontSize: 13,
                            color: "var(--label-tertiary)",
                            letterSpacing: -0.1,
                            marginBottom: 8,
                          }}
                        >
                          próximos passos
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {["Matérias do edital", "Estratégia", "Disponibilidade", "Refinamento"].map((label) => (
                            <div
                              key={`flow-x-preview-next-${label}`}
                              style={{
                                background: "var(--bg-elevated)",
                                border: "0.5px dashed var(--sep)",
                                borderRadius: 8,
                                padding: "8px 12px",
                                fontSize: 12,
                                color: "var(--label-tertiary)",
                              }}
                            >
                              {label}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div style={{ fontSize: 11, color: "var(--label-tertiary)", fontStyle: "italic", marginTop: "auto" }}>
                        A prévia evolui enquanto você configura. Nada é salvo até o final.
                      </div>
                    </>
                  ) : (
                    <div
                      className="flex flex-1 items-center justify-center text-center"
                      style={{
                        padding: 24,
                      }}
                    >
                      <div className="font-display text-title text-text">
                        Selecione um concurso
                      </div>
                    </div>
                  )}
                </div>
              ) : wizardStep === 3 ? (
                <div className="flex h-full flex-col gap-4">
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 2 }}>
                      Matérias do plano
                    </div>
                    <div style={{ fontSize: 13, color: "var(--label-secondary)", marginTop: 4 }}>
                      {wizardSelectedSubjectIds.length > 0
                        ? `${wizardSelectedSubjectIds.length} matéria${wizardSelectedSubjectIds.length !== 1 ? "s" : ""} selecionada${wizardSelectedSubjectIds.length !== 1 ? "s" : ""}`
                        : "Nenhuma matéria selecionada ainda."}
                    </div>
                  </div>

                  {selectedSubjectOptions.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {selectedSubjectOptions.map((subject, index) => (
                        <div
                          key={`step3-subject-preview-${subject.id}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            background: "var(--bg-elevated)",
                            borderRadius: 10,
                            padding: "8px 12px",
                            border: "0.5px solid var(--sep)",
                          }}
                        >
                          <div
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 2,
                              flexShrink: 0,
                              background: resolveSubjectColor(subject.color, index),
                            }}
                          />
                          <div
                            className="truncate text-[12px] font-medium"
                            style={{ flex: 1, color: "var(--label)" }}
                          >
                            {formatSubjectName(subject.name)}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      style={{
                        background: "var(--bg-elevated)",
                        borderRadius: 14,
                        padding: 20,
                        border: "1px dashed var(--sep)",
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: 12, color: "var(--label-tertiary)" }}>
                        Selecione as matérias que fazem parte do seu edital.
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: 11, color: "var(--label-tertiary)", fontStyle: "italic", marginTop: "auto" }}>
                    O peso de cada matéria é ajustado no último passo. Nada é salvo até o final.
                  </div>
                </div>
              ) : wizardStep === 4 ? (
                <div className="flex h-full flex-col gap-4">
                  <div>

                    <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 2 }}>
                      {wizardPlanMode === "manual" ? "Manual" : "Automático"}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--label-secondary)", marginTop: 4 }}>
                      {wizardPlanMode === "manual"
                        ? `${Math.max(previewSubjectCount, 1)} matérias com liberdade total para ajuste fino.`
                        : `${formatHourValue(previewWeeklyHours)}h/semana distribuídas em ${Math.max(previewSubjectCount, 1)} matérias.`}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {selectedStrategyDetails.map((card) => (
                      <div
                        key={card.title}
                        className="rounded-[18px] border px-4 py-3.5"
                        style={{
                          background: "var(--bg-elevated)",
                          borderColor: "var(--sep)",
                          boxShadow: "var(--shadow-1)",
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full"
                            style={{ background: "rgba(122,77,255,0.12)", color: "var(--accent)" }}
                          >
                            <card.icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[10px] font-semibold uppercase tracking-[0.14em]"
                              style={{ color: "var(--label-tertiary)" }}
                            >
                              detalhe
                            </div>
                            <div className="mt-1 text-[14px] font-semibold leading-[1.35] text-text">
                              {card.title}
                            </div>
                            <div className="mt-1 text-[12px] leading-[1.45]" style={{ color: "var(--label-secondary)" }}>
                              {card.description}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontSize: 11, color: "var(--label-tertiary)", fontStyle: "italic", marginTop: "auto" }}>
                    {automaticPreviewLoading
                      ? "Gerando a prévia automática com base nos pesos e no tempo disponível."
                      : automaticPreviewError ?? "Você troca de modo quando quiser, sem perder o rascunho."}
                  </div>
                </div>
              ) : wizardStep === 6 ? (
                <div className="flex h-full flex-col gap-4">
                  <div>
                    <div
                      style={{
                        fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                        fontStyle: "italic",
                        fontWeight: 400,
                        fontSize: 14,
                        color: "var(--label-tertiary)",
                        letterSpacing: -0.1,
                      }}
                    >
                      prévia final
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 2 }}>
                      Plano pronto
                    </div>
                    <div style={{ fontSize: 13, color: "var(--label-secondary)", marginTop: 4 }}>
                      {previewWeeksUntilExam} semanas · {formatHourValue(previewWeeklyHours)}h/semana
                      {contestCountdownDays !== null ? ` · prova em ${contestCountdownDays} dias` : ""}
                    </div>
                  </div>

                  {wizardPlanMode === "automatic" ? (
                    <div className="flex flex-wrap gap-1.5">
                      {wizardAvailabilityPreferredWindow !== "flexivel" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(122,77,255,0.08)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--accent)]">
                          <Clock3 className="h-3 w-3" />
                          {WINDOW_LABELS[wizardAvailabilityPreferredWindow] ?? wizardAvailabilityPreferredWindow}
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-[var(--fill-quaternary)] px-2.5 py-1 text-[11px] font-medium text-muted">
                        {wizardAvailabilityBlockDuration}min/bloco
                      </span>
                      {wizardAutoSpacedReviewsEnabled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(122,77,255,0.08)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--accent)]">
                          <RefreshCw className="h-3 w-3" />
                          Revisões espaçadas
                        </span>
                      ) : null}
                      {wizardAutoBiweeklyMockExamsEnabled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(217,119,6,0.10)] px-2.5 py-1 text-[11px] font-medium text-amber-600">
                          <Target className="h-3 w-3" />
                          Simulados quinzenais
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <div
                    style={{
                      background: "var(--bg-elevated)",
                      borderRadius: 16,
                      padding: 12,
                      border: "0.5px solid var(--sep)",
                      boxShadow: "var(--shadow-1)",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                        gap: 6,
                      }}
                    >
                      {previewWeekColumns.map((column) => (
                        <div
                          key={`preview-final-week-column-${column.day}`}
                          style={{
                            background: column.active ? "var(--bg-secondary)" : "transparent",
                            borderRadius: 10,
                            padding: "8px 5px",
                            minHeight: 92,
                            border: column.active ? "none" : "1px dashed var(--sep)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            opacity: column.active ? 1 : 0.5,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: "var(--label-tertiary)",
                              textAlign: "center",
                              letterSpacing: 0.6,
                            }}
                          >
                            {column.day}
                          </div>
                          {!column.active ? (
                            <div
                              style={{
                                flex: 1,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 10,
                                color: "var(--label-quaternary)",
                                fontStyle: "italic",
                              }}
                            >
                              folga
                            </div>
                          ) : (
                            column.picks.slice(0, 3).map((pick, pickIndex) => (
                              <div
                                key={`preview-final-week-${column.day}-${pick.id}-${pickIndex}`}
                                className="truncate rounded px-[6px] py-[4px] text-[9px] font-semibold leading-[1.2]"
                                style={{
                                  color: pick.color,
                                  background: `${pick.color}1A`,
                                  borderLeft: `2px solid ${pick.color}`,
                                }}
                              >
                                {pick.label}
                              </div>
                            ))
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "Sessões", value: weeklySessionCount },
                      { label: "Revisões", value: previewReviewCount },
                      { label: "Simulados", value: previewMockCount },
                      { label: "Total de horas", value: `${Math.round(previewWeeksUntilExam * previewWeeklyHours)}h` },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-[16px] border px-4 py-3"
                        style={{ background: "var(--bg-elevated)", borderColor: "var(--sep)" }}
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--label-tertiary)" }}>
                          {item.label}
                        </div>
                        <div className="mt-1 text-[16px] font-semibold tracking-[-0.03em] text-text">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2" style={{ marginBottom: 8 }}>
                      <div
                        style={{
                          fontFamily: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif',
                          fontStyle: "italic",
                          fontWeight: 400,
                          fontSize: 13,
                          color: "var(--label-tertiary)",
                          letterSpacing: -0.1,
                        }}
                      >
                        distribuição final
                      </div>
                      {distributionRows.length > 0 ? (
                        <div style={{ fontSize: 11, color: "var(--label-quaternary)" }}>
                          {distributionRows.length} matéria{distributionRows.length !== 1 ? "s" : ""}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-2">
                      {distributionRows.map((row) => (
                        <div key={`flow-x-final-distribution-${row.id}`} className="flex items-center gap-2.5">
                          <div className="h-2 w-2 rounded-[2px]" style={{ background: row.color }} />
                          <div className="min-w-0 flex-1 truncate text-[12px] font-medium">{row.name}</div>
                          <div className="text-xs" style={{ color: "var(--label-secondary)" }}>
                            {row.percent}%
                          </div>
                          <div className="h-1 w-[70px] overflow-hidden rounded bg-[var(--fill-quaternary)]">
                            <div style={{ width: `${row.percent}%`, height: "100%", background: row.color }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ fontSize: 11, color: "var(--label-tertiary)", fontStyle: "italic", marginTop: "auto" }}>
                    Tudo pronto. Clique em “{wizardFooterPrimaryLabel ?? "Criar plano"}” para começar.
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col gap-4">
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 2 }}>
                      Sua semana típica
                    </div>
                    <div style={{ fontSize: 13, color: "var(--label-secondary)", marginTop: 4 }}>
                      <span style={{ color: "var(--accent)", fontWeight: 600 }}>{weeklySessionCount} sessões</span>
                      {" · "}
                      {formatHourValue(previewWeeklyHours)}h por semana
                      {" · "}
                      {weeklyActiveDays} dias ativos
                    </div>
                    {wizardStep === 5 ? (
                      <div style={{ fontSize: 12, color: "var(--label-secondary)", marginTop: 6 }}>
                        {selectedAvailabilityWindow.label} · blocos de {wizardAvailabilityBlockDuration} min
                      </div>
                    ) : null}
                  </div>

                  {wizardStep === 5 ? (
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        {
                          label: "Janela",
                          value: selectedAvailabilityWindow.label,
                          detail: selectedAvailabilityWindow.hint,
                        },
                        {
                          label: "Bloco",
                          value: `${wizardAvailabilityBlockDuration} min`,
                          detail: `${weeklySessionCount} sessões estimadas`,
                        },
                      ].map((item) => (
                        <div
                          key={`availability-preview-detail-${item.label}`}
                          className="rounded-[16px] border px-4 py-3"
                          style={{ background: "var(--bg-elevated)", borderColor: "var(--sep)" }}
                        >
                          <div
                            className="text-[10px] font-semibold uppercase tracking-[0.12em]"
                            style={{ color: "var(--label-tertiary)" }}
                          >
                            {item.label}
                          </div>
                          <div className="mt-1 text-[15px] font-semibold tracking-[-0.03em] text-text">
                            {item.value}
                          </div>
                          <div className="mt-1 text-[11px]" style={{ color: "var(--label-secondary)" }}>
                            {item.detail}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div
                    style={{
                      background: "var(--bg-elevated)",
                      borderRadius: 16,
                      padding: 14,
                      border: "0.5px solid var(--sep)",
                      boxShadow: "var(--shadow-1)",
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                        gap: 4,
                      }}
                    >
                      {compactPreviewWeekColumns.map((column) => (
                        <div
                          key={`preview-week-column-${column.day}`}
                          style={{
                            background: column.active ? "var(--bg-secondary)" : "transparent",
                            borderRadius: 8,
                            padding: "6px 4px",
                            minHeight: 160,
                            border: column.active ? "none" : "1px dashed var(--sep)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            opacity: column.active ? 1 : 0.5,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: "var(--label-tertiary)",
                              textAlign: "center",
                              letterSpacing: 0.6,
                              marginBottom: 4,
                            }}
                          >
                            {column.day}
                          </div>
                          {!column.active ? (
                            <div
                              style={{
                                flex: 1,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 10,
                                color: "var(--label-quaternary)",
                                fontStyle: "italic",
                              }}
                            >
                              livre
                            </div>
                          ) : (
                            column.picks.map((pick, pickIndex) => (
                              <div
                                key={`preview-week-${column.day}-${pick.id}-${pickIndex}`}
                                className="truncate rounded px-[6px] py-[6px] text-[9.5px] font-semibold leading-[1.2]"
                                style={{
                                  color: pick.color,
                                  background: `${pick.color}1A`,
                                  borderLeft: `2px solid ${pick.color}`,
                                }}
                              >
                                {pick.label}
                              </div>
                            ))
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ fontSize: 11, color: "var(--label-tertiary)", fontStyle: "italic", marginTop: "auto" }}>
                    {automaticPreviewLoading
                      ? "Ajustando a prévia com a nova disponibilidade."
                      : automaticPreviewError ?? "A prévia se atualiza enquanto você configura. Nada é salvo até clicar em Criar planejamento."}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </CardContent>
    {studyPlanView !== "list" && wizardFooterPrimaryLabel ? (
      <div
        className="shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
        style={{
          borderTop: "0.5px solid var(--sep)",
          padding: "12px 16px 18px",
          background: "var(--bg)",
        }}
      >
        <div className="flex items-center gap-2.5">
          {wizardFooterBackLabel ? (
            <button
              type="button"
              onClick={onWizardFooterBack}
              disabled={wizardNavigationLocked}
              className="inline-flex items-center gap-1 px-2 py-2 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60"
              style={{ color: "var(--label-secondary)" }}
            >
              <ChevronDown className="h-[13px] w-[13px] rotate-90" />
              {wizardFooterBackLabel}
            </button>
          ) : null}
          <div className="flex-1" />
          <div className="hidden max-w-[170px] truncate text-[11px] sm:block" style={{ color: "var(--label-tertiary)" }}>
            {wizardFooterShowsCheck ? "✓ " : ""}
            {wizardFooterContextLabel}
          </div>
          <button
            type="button"
            onClick={onWizardFooterPrimary}
            disabled={wizardFooterPrimaryDisabled}
            className="min-w-[108px] rounded-[12px] px-5 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
            style={{ background: "var(--accent)" }}
          >
            {wizardFooterPrimaryLabel}
          </button>
        </div>
      </div>
    ) : null}
  </Card>
</div>
  )
}
