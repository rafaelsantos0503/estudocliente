"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type UIEvent,
  type Dispatch,
  type SetStateAction,
  type MouseEvent as ReactMouseEvent,
} from "react"
import dynamic from "next/dynamic"
import { z } from "zod"
import {
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Loader2,
  Plus,
} from "lucide-react"
import { toast } from "sonner"
import { ApiError } from "@/lib/http"
import { cn } from "@/lib/cn"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import { getStoredUserPreferences } from "@/lib/user-preferences"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { MiniBars, MiniDonut } from "@/components/ui/mini-charts"

import {
  activateCronogramaPlan,
  createCronograma,
  createCronogramaRecord,
  deleteCronogramaPlan,
  deleteCronogramaRecord,
  deleteStudyPlan,
  fetchCareers,
  fetchContestDetail,
  fetchCronogramaPlans,
  fetchCronogramaRecords,
  fetchPublicContests,
  fetchStudyPlans,
  fetchSubjects,
  previewStudyPlan,
  saveStudyPlan,
  searchContestDetails,
  updateCronograma,
  updateCronogramaRecord,
} from "../../api/cronograma/client"
import {
  CronogramaDayView,
  CronogramaMobileViewLoader,
  CronogramaMonthView,
  CronogramaMonthViewSkeleton,
  CronogramaWeekColumns,
  CronogramaWeekOverview,
  PlannerEmptyState,
} from "./components"
import type { CronogramaWeekColumnDay } from "./components/CronogramaWeekColumns"
import type {
  CronogramaDaySessionItem,
  CronogramaDayStripItem,
} from "./components/CronogramaDayView"
import type { CronogramaMonthDay } from "./components/CronogramaMonthView"
import type {
  CronogramaItem,
  CronogramaPlan,
  CronogramaRecord,
  StudyPlan,
  StudyPlanAutoConfig,
  StudyPlanAutoSubject,
  StudyPlanBuildMode,
  StudyPlanGoal,
  StudyPlanSubject,
} from "./types/domain"
import type {
  ContestDetailResponse,
  CronogramaResponse,
  StudyPlanAutomaticPreviewRequest,
} from "./types/api"
import type {
  CareerOption,
  ConfigSnapshot,
  ConfigStep,
  ContestCardMeta,
  ContestOption,
  CronogramaRecordGroup,
  ItemDraft,
  PlannedItemCompletion,
  QuickCompleteRequest,
  QuickRecordSeed,
  RecordContext,
  RecordFormSeed,
  StudyPlanView,
  StudyPlanWizardSearchMode,
  StudyPlanWizardStep,
  SubjectColorPickerState,
  SubjectOption,
  WizardAutoSubjectConfig,
} from "./types/ui"
import {
  AUTO_DEFAULT_DAILY_HOURS,
  AUTO_DEFAULT_STUDY_DAYS,
  AUTO_DEFAULT_WEEKLY_HOURS,
  AVAILABILITY_DAY_TO_WEEKDAY,
  BACK_BUTTON_CLASSNAME,
  CONFIG_STEP_FADE_MS,
  CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY,
  CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT,
  CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY,
  DEFAULT_WIZARD_PLAN_MODE,
  GRID_PAGE_SIZE,
  GRID_SCROLL_THRESHOLD,
  PLANNER_EMPTY_COPY,
  PLAN_COLOR_VALUES,
  QUICK_RECORD_SEED_KEY,
  STUDY_WIZARD_STEPS,
  STUDY_WIZARD_STEPS_DIRECT_CONTEST,
  TODAY_SCHEDULE_PAGE_SIZE,
  TYPE_OPTIONS,
  TYPE_PILL_CLASS,
  WEEK_DAY_CHART_ORDER,
  WEEK_DAYS,
  WEEKDAY_TO_AVAILABILITY_DAY,
  WIZARD_GRID_PAGE_SIZE,
} from "./cronograma-constants"

import { getErrorMessage, mapZodErrors } from "./utils/cronograma-errors"

import {
  formatDateLabel,
  formatHoursInput,
  formatMinutes,
  formatMinutesToTime,
  formatQuestions,
  parseDateOnly,
  parsePositiveNumber,
  parseTimeToMinutes,
  toNullableNumber,
} from "./utils/cronograma-formatters"

import {
  clampNumber,
  formatConsumedDisplayValue,
  sanitizeAutoSubjectName,
} from "./utils/cronograma-helpers"

import {
  assignDistinctSubjectColors,
  getNextPlanColor,
  hexToRgba,
  normalizeColor,
  normalizeHexColor,
} from "./utils/cronograma-colors"

import {
  buildContestCandidateNames,
  buildContestOptionFromListItem,
  buildContestCardMetaFromStudyPlan,
  isAiGeneratedContest,
  normalizeContestLookup,
} from "./utils/cronograma-contest"

import {
  applySubjectColorToStudyPlan,
  applySubjectColorToStudyPlans,
  buildPlannedItemsFromSessions,
  buildStudyPlanColorUpdatePayload,
  createEmptyStudyGoal,
  createStudySubjectPlan,
  mapStudyGoalToCronogramaType,
  normalizeStudyPlanSubjectPalette,
  pickStudyPlanByContext,
} from "./utils/cronograma-study-plan"

import {
  getMatchingRecordsForPlannedItem,
  getPlannedItemCompletion,
  getRecordSubject,
  normalizeRecordType,
} from "./utils/cronograma-records"

import { countStudySequenceDays } from "./utils/cronograma-sequence"

import {
  addDays,
  addMonths,
  cycleMonthsMap,
  endOfMonth,
  endOfWeek,
  formatDateInput,
  formatTime,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  getTodayDow,
} from "./utils/cronograma-dates"

import {
  buildPayloadItems,
  createClientId,
  dedupePlannedItems,
  emptyDraft,
  extractSubjectFromLabel,
  getDayPlanItemKey,
  normalizeOptionalId,
  normalizeSearchText,
  normalizeSubjectName,
  resolvePlannedItemColor,
} from "./utils/cronograma-misc"

import { routineSchema } from "./schemas/cronograma-schemas"
import { AvailabilityDayKey } from "@/components/availability-picker"
import { SubjectPriority } from "@/components/subject-priority-picker"
import { useContestCardMeta } from "./hooks/useContestCardMeta"
import { useStudyWizard } from "./hooks/useStudyWizard"

const ConfigModal = dynamic(() => import("./components/ConfigModal").then((m) => m.ConfigModal), {
  ssr: false,
})
const ConfirmDeleteRecordModal = dynamic(
  () => import("./components/ConfirmDeleteRecordModal").then((m) => m.ConfirmDeleteRecordModal),
  { ssr: false },
)
const ConfirmDeleteStudyPlanModal = dynamic(
  () =>
    import("./components/ConfirmDeleteStudyPlanModal").then((m) => m.ConfirmDeleteStudyPlanModal),
  { ssr: false },
)
const ContestSwitchModal = dynamic(
  () => import("./components/ContestSwitchModal").then((m) => m.ContestSwitchModal),
  { ssr: false },
)
const DayPlansModal = dynamic(
  () => import("./components/DayPlansModal").then((m) => m.DayPlansModal),
  { ssr: false },
)
const PlanPickerModal = dynamic(
  () => import("./components/PlanPickerModal").then((m) => m.PlanPickerModal),
  { ssr: false },
)
const QuickCompleteModal = dynamic(
  () => import("./components/QuickCompleteModal").then((m) => m.QuickCompleteModal),
  { ssr: false },
)
const RecordModal = dynamic(() => import("./components/RecordModal").then((m) => m.RecordModal), {
  ssr: false,
})
const StudyPlanModal = dynamic(
  () => import("./components/StudyPlanModal").then((m) => m.StudyPlanModal),
  { ssr: false },
)

const formatCompactHours = (minutes: number) => {
  const hours = Math.max(0, minutes) / 60
  const rounded = Math.round(hours * 10) / 10
  if (!Number.isFinite(rounded) || rounded <= 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return rounded.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

const capitalize = (value: string) => {
  if (!value) return value
  return `${value[0].toUpperCase()}${value.slice(1)}`
}

const EMPTY_CRONOGRAMA_RESPONSE: CronogramaResponse = {
  plan: null,
  items: [],
  summary: {
    weekly_goal_minutes: 0,
    planned_week_minutes: 0,
    planned_today_minutes: 0,
    planned_today_items: 0,
    days: Array.from({ length: 7 }, (_, day_of_week) => ({
      day_of_week,
      total_minutes: 0,
      total_items: 0,
    })),
  },
}

const getStoredCronogramaSelection = (key: string) => {
  if (typeof window === "undefined") return null
  return normalizeOptionalId(window.localStorage.getItem(key))
}

const formatWeekdayLabel = (date: Date) =>
  date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").trim().toUpperCase()

const formatWeekdayReadable = (date: Date) =>
  date.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "").trim().toLowerCase()

const isQuestionLikePlannedItem = (item: CronogramaItem) => {
  const normalizedType = normalizeRecordType(item.type, "teoria")
  const targetQuestions = Math.max(0, Math.floor(Number(item.target_questions ?? 0)))

  return normalizedType === "questoes" || normalizedType === "simulado" || targetQuestions > 0
}

const isQuestionLikeRecordGroup = (group: CronogramaRecordGroup) => {
  const normalizedType = normalizeRecordType(group.record.type, "teoria")
  const totalQuestions = Math.max(0, Math.floor(Number(group.totalQuestions ?? 0)))

  return normalizedType === "questoes" || normalizedType === "simulado" || totalQuestions > 0
}

export default function CronogramaPage() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [plan, setPlan] = useState<CronogramaPlan | null>(null)
  const [plans, setPlans] = useState<CronogramaPlan[]>([])
  const [items, setItems] = useState<CronogramaItem[]>([])
  const [records, setRecords] = useState<CronogramaRecord[]>([])
  const [recordsLoading, setRecordsLoading] = useState(false)
  const [recordsInitialized, setRecordsInitialized] = useState(false)
  const [planLoading, setPlanLoading] = useState(false)
  const [planInitialized, setPlanInitialized] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [plansLoading, setPlansLoading] = useState(false)
  const [plansInitialized, setPlansInitialized] = useState(false)
  const [isPlanPickerOpen, setIsPlanPickerOpen] = useState(false)
  const [isCreatingPlan, setIsCreatingPlan] = useState(false)
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null)

  const [viewMode, setViewMode] = useState<"week" | "month" | "day">("week")
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [isPlannerFlipped, setIsPlannerFlipped] = useState(false)
  const [todayScheduleVisibleCount, setTodayScheduleVisibleCount] =
    useState(TODAY_SCHEDULE_PAGE_SIZE)
  const [isStudyPlanModalOpen, setIsStudyPlanModalOpen] = useState(false)
  const [isContestSwitchModalOpen, setIsContestSwitchModalOpen] = useState(false)
  const [studyPlanSearch, setStudyPlanSearch] = useState("")
  const [contestSwitchSearch, setContestSwitchSearch] = useState("")
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([])
  const [contestSwitchPlans, setContestSwitchPlans] = useState<StudyPlan[]>([])
  const [contestSwitchSelectingPlanId, setContestSwitchSelectingPlanId] = useState<string | null>(
    null,
  )
  const [lastSelectedStudyPlanId, setLastSelectedStudyPlanId] = useState<string | null>(() =>
    getStoredCronogramaSelection(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY),
  )
  const [lastSelectedContestId, setLastSelectedContestId] = useState<string | null>(() =>
    getStoredCronogramaSelection(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY),
  )
  const [selectedStudyPlanId, setSelectedStudyPlanId] = useState<string | null>(() =>
    getStoredCronogramaSelection(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY),
  )
  const [studyPlansLoading, setStudyPlansLoading] = useState(false)
  const [studyPlansInitialized, setStudyPlansInitialized] = useState(false)
  const [deletingStudyPlanId, setDeletingStudyPlanId] = useState<string | null>(null)
  const [confirmDeleteStudyPlan, setConfirmDeleteStudyPlan] = useState<StudyPlan | null>(null)

  const [planName, setPlanName] = useState("Meu cronograma")
  const [timezone, setTimezone] = useState("America/Sao_Paulo")
  const [weeklyGoal, setWeeklyGoal] = useState("20")
  const [planSearch, setPlanSearch] = useState("")
  const [planColor, setPlanColor] = useState<string>(PLAN_COLOR_VALUES[0])
  const [planFormErrors, setPlanFormErrors] = useState<Record<string, string>>({})
  const [limitToExamDate, setLimitToExamDate] = useState(false)

  const [draft, setDraft] = useState<ItemDraft>(emptyDraft)

  const [recordTitle, setRecordTitle] = useState("")
  const [recordType, setRecordType] = useState("teoria")
  const [recordSubject, setRecordSubject] = useState("")
  const [recordQuestions, setRecordQuestions] = useState("")
  const [recordTarget, setRecordTarget] = useState("")
  const [recordSaving, setRecordSaving] = useState(false)
  const [recordDate, setRecordDate] = useState(formatDateInput(new Date()))
  const [recordStart, setRecordStart] = useState("07:30")
  const [recordEnd, setRecordEnd] = useState("09:00")
  const [recordNotes, setRecordNotes] = useState("")
  const [recordContext, setRecordContext] = useState<RecordContext | null>(null)
  const [recordContextLoading, setRecordContextLoading] = useState(false)
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null)
  const [recordDeletingId, setRecordDeletingId] = useState<string | null>(null)
  const [confirmDeleteRecord, setConfirmDeleteRecord] = useState<CronogramaRecord | null>(null)
  const [recordSeedKey, setRecordSeedKey] = useState("")
  const [recordPlannedContext, setRecordPlannedContext] = useState<{
    dateKey: string
    item: CronogramaItem
  } | null>(null)

  const [isConfigOpen, setIsConfigOpen] = useState(false)
  const [isRecordOpen, setIsRecordOpen] = useState(false)
  const [isDayPlansModalOpen, setIsDayPlansModalOpen] = useState(false)
  const [dayPlansModalDate, setDayPlansModalDate] = useState<Date | null>(null)
  const [dayPlansModalItems, setDayPlansModalItems] = useState<CronogramaItem[]>([])
  const [dayPlansModalRecordGroups, setDayPlansModalRecordGroups] = useState<
    CronogramaRecordGroup[]
  >([])
  const [quickCompleteRequest, setQuickCompleteRequest] = useState<QuickCompleteRequest | null>(
    null,
  )
  const [isQuickCompleteModalOpen, setIsQuickCompleteModalOpen] = useState(false)
  const [quickCompleteSaving, setQuickCompleteSaving] = useState(false)
  const [subjectColorPicker, setSubjectColorPicker] = useState<SubjectColorPickerState | null>(null)
  const [subjectColorSavingKey, setSubjectColorSavingKey] = useState<string | null>(null)
  const [currentConfigStep, setCurrentConfigStep] = useState<ConfigStep>(1)
  const [isConfigStepVisible, setIsConfigStepVisible] = useState(true)
  const [pendingConfigStep, setPendingConfigStep] = useState<ConfigStep | null>(null)
  const configStepTransitionRef = useRef<number | null>(null)
  const configOpenRef = useRef(false)
  const configWasOpenRef = useRef(false)
  const lastPlanIdRef = useRef<string | null>(null)
  const lastContestIdRef = useRef<string | null>(null)
  const configSnapshotRef = useRef<ConfigSnapshot | null>(null)
  const isCreatingPlanRef = useRef(isCreatingPlan)
  const recordSeedRef = useRef<RecordFormSeed | null>(null)
  const quickRecordSeedRef = useRef<QuickRecordSeed | null>(null)
  const studyPlansRef = useRef<StudyPlan[]>([])
  const subjectColorPickerPopoverRef = useRef<HTMLDivElement | null>(null)
  const subjectColorPickerTriggerRef = useRef<HTMLButtonElement | null>(null)

  const [studyCycle, setStudyCycle] = useState<
    "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  >("daily")
  const [studyDays, setStudyDays] = useState<number[]>([1, 2, 3, 4, 5])

  const [careerSearch, setCareerSearch] = useState("")
  const [contestSearch, setContestSearch] = useState("")
  const [subjectSearch, setSubjectSearch] = useState("")
  const debouncedCareerSearch = careerSearch
  const debouncedContestSearch = contestSearch
  const debouncedSubjectSearch = subjectSearch
  const careerSearchQuery = debouncedCareerSearch.trim()
  const subjectSearchQuery = debouncedSubjectSearch.trim()
  const [careerVisibleCount, setCareerVisibleCount] = useState(GRID_PAGE_SIZE)
  const [contestVisibleCount, setContestVisibleCount] = useState(GRID_PAGE_SIZE)
  const [subjectVisibleCount, setSubjectVisibleCount] = useState(GRID_PAGE_SIZE)
  const [careers, setCareers] = useState<CareerOption[]>([])
  const [contests, setContests] = useState<ContestOption[]>([])
  const [subjects, setSubjects] = useState<SubjectOption[]>([])
  const [careersLoading, setCareersLoading] = useState(false)
  const [contestsLoading, setContestsLoading] = useState(false)
  const [subjectsLoading, setSubjectsLoading] = useState(false)
  const [selectedCareerId, setSelectedCareerId] = useState<string | null>(null)
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null)
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null)
  const [preferredCareerId, setPreferredCareerId] = useState<string | null>(null)
  const [preferredContestId, setPreferredContestId] = useState<string | null>(null)
  const [autoJumpEnabled, setAutoJumpEnabled] = useState(false)

  const {
    studyPlanView,
    setStudyPlanView,
    editingStudyPlanId,
    setEditingStudyPlanId,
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
    wizardSearchModeCarouselRef,
    wizardStrategyCarouselRef,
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
  } = useStudyWizard({
    isStudyPlanModalOpen,
    studyPlans,
    careers,
    onSaved: (savedPlan) => {
      setStudyPlans((prev) => {
        const exists = prev.some((p) => p.id === savedPlan.id)
        return exists
          ? prev.map((p) => (p.id === savedPlan.id ? savedPlan : p))
          : [...prev, savedPlan]
      })
      setIsStudyPlanModalOpen(false)
      setConfirmDeleteStudyPlan(null)
      setEditingStudyPlanId(null)
      handleSelectStudyPlan(savedPlan.id)
    },
  })

  const applyUserPreferences = () => {
    const preferences = getStoredUserPreferences()
    const autoFiltersEnabled = preferences.autoFiltersEnabled !== false
    if (!autoFiltersEnabled) {
      setPreferredCareerId(null)
      setPreferredContestId(null)
      setAutoJumpEnabled(false)
      return
    }
    const autoCareerEnabled = preferences.autoCareerEnabled !== false
    const autoContestEnabled = preferences.autoContestEnabled !== false
    const careerId = autoCareerEnabled ? (preferences.careerId ?? null) : null
    const contestId = autoContestEnabled && careerId ? (preferences.contestId ?? null) : null
    setPreferredCareerId(careerId)
    setPreferredContestId(contestId)
    setAutoJumpEnabled(Boolean(careerId && contestId && autoCareerEnabled && autoContestEnabled))
  }

  useEffect(() => {
    if (typeof window === "undefined") return
    const raw = window.localStorage.getItem(QUICK_RECORD_SEED_KEY)
    if (!raw) return
    window.localStorage.removeItem(QUICK_RECORD_SEED_KEY)
    try {
      quickRecordSeedRef.current = JSON.parse(raw) as QuickRecordSeed
    } catch {
      quickRecordSeedRef.current = null
    }
  }, [])

  const captureConfigSnapshot = () => {
    if (configSnapshotRef.current) return
    configSnapshotRef.current = {
      isCreatingPlan,
      planName,
      timezone,
      weeklyGoal,
      studyCycle,
      studyDays: [...studyDays],
      planColor,
      planFormErrors: { ...planFormErrors },
      limitToExamDate,
      draft: { ...draft },
      selectedCareerId,
      selectedContestId,
      selectedSubjectId,
      preferredCareerId,
      preferredContestId,
      autoJumpEnabled,
      careerSearch,
      contestSearch,
      subjectSearch,
      currentConfigStep,
    }
  }

  const restoreConfigSnapshot = () => {
    const snapshot = configSnapshotRef.current
    if (!snapshot) return
    setIsCreatingPlan(snapshot.isCreatingPlan)
    isCreatingPlanRef.current = snapshot.isCreatingPlan
    setPlanName(snapshot.planName)
    setTimezone(snapshot.timezone)
    setWeeklyGoal(snapshot.weeklyGoal)
    setStudyCycle(snapshot.studyCycle)
    setStudyDays([...snapshot.studyDays])
    setPlanColor(snapshot.planColor)
    setPlanFormErrors({ ...snapshot.planFormErrors })
    setLimitToExamDate(snapshot.limitToExamDate)
    setDraft({ ...snapshot.draft })
    setSelectedCareerId(snapshot.selectedCareerId)
    setSelectedContestId(snapshot.selectedContestId)
    setSelectedSubjectId(snapshot.selectedSubjectId)
    setPreferredCareerId(snapshot.preferredCareerId)
    setPreferredContestId(snapshot.preferredContestId)
    setAutoJumpEnabled(snapshot.autoJumpEnabled)
    setCareerSearch(snapshot.careerSearch)
    setContestSearch(snapshot.contestSearch)
    setSubjectSearch(snapshot.subjectSearch)
    setCurrentConfigStep(snapshot.currentConfigStep)
  }

  const applyPlanResponse = (response: CronogramaResponse) => {
    const nextPlan = response.plan ?? null
    setPlan(nextPlan)
    if (nextPlan) {
      setPlanName(nextPlan.name)
      setTimezone(nextPlan.timezone)
      const hoursValue = nextPlan.weekly_goal_minutes / 60
      setWeeklyGoal(Number.isFinite(hoursValue) ? String(hoursValue) : "0")
      setStudyCycle(nextPlan.cycle ?? "daily")
      setStudyDays(nextPlan.cycle_days ?? [1, 2, 3, 4, 5])
      const knownColor =
        nextPlan.color ??
        plans.find((entry) => entry.id === nextPlan.id)?.color ??
        getNextPlanColor(plans.map((entry) => entry.color ?? ""))
      setPlanColor(knownColor)
      setSelectedCareerId(nextPlan.career_id ?? null)
      setSelectedContestId(nextPlan.contest_id ?? null)
      setSelectedSubjectId(nextPlan.subject_id ?? null)
    } else {
      setPlanName("Meu cronograma")
      setTimezone("America/Sao_Paulo")
      setWeeklyGoal("20")
      setStudyCycle("daily")
      setStudyDays([1, 2, 3, 4, 5])
      setPlanColor(getNextPlanColor(plans.map((entry) => entry.color ?? "")))
      setSelectedCareerId(null)
      setSelectedContestId(null)
      setSelectedSubjectId(null)
      applyUserPreferences()
    }
    setItems(response.items ?? [])
  }

  useEffect(() => {
    isCreatingPlanRef.current = isCreatingPlan
  }, [isCreatingPlan])

  const loadPlansList = async () => {
    setPlansLoading(true)
    try {
      const response = await fetchCronogramaPlans({ cache: "no-store" })
      const list = Array.isArray(response.plans) ? response.plans : []
      setPlans(list)
      setPlansInitialized(true)
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível carregar os cronogramas."))
    } finally {
      setPlansLoading(false)
    }
  }

  const loadStudyPlans = async (options?: { silent?: boolean }) => {
    const showLoading = options?.silent !== true
    if (showLoading) {
      setStudyPlansLoading(true)
    }
    try {
      const response = await fetchStudyPlans({ cache: "no-store" })
      const list = Array.isArray(response?.data) ? response.data : []
      const normalizedList = list.map(normalizeStudyPlanSubjectPalette)
      setStudyPlans(normalizedList)

      const selectedId = normalizeOptionalId(selectedStudyPlanId)
      if (selectedId && !normalizedList.some((entry) => entry.id === selectedId)) {
        setSelectedStudyPlanId(null)
      }

      if (normalizedList.length === 0) {
        applyPlanResponse(EMPTY_CRONOGRAMA_RESPONSE)
        setRecords([])
        setRecordsInitialized(true)
        setRecordsLoading(false)
      }

      setPlanLoading(false)
      setPlanInitialized(true)
      setStudyPlansInitialized(true)
    } catch (error) {
      setStudyPlans([])
      applyPlanResponse(EMPTY_CRONOGRAMA_RESPONSE)
      setPlanLoading(false)
      setPlanInitialized(true)
      setStudyPlansInitialized(true)
      toast.error(getErrorMessage(error, "Não foi possível carregar os planejamentos."))
    } finally {
      if (showLoading) {
        setStudyPlansLoading(false)
      }
    }
  }

  useEffect(() => {
    if (!isPlanPickerOpen) return
    if (plansInitialized) return
    void loadPlansList()
  }, [isPlanPickerOpen, plansInitialized])

  useEffect(() => {
    if (studyPlansInitialized) return
    if (isStudyPlanModalOpen) return
    void loadStudyPlans()
  }, [isStudyPlanModalOpen, studyPlansInitialized])

  useEffect(() => {
    if (!plan?.id) {
      setRecords([])
      lastPlanIdRef.current = null
      return
    }
    if (lastPlanIdRef.current && lastPlanIdRef.current !== plan.id) {
      setRecords([])
    }
    lastPlanIdRef.current = plan.id
  }, [plan?.id])

  useEffect(() => {
    applyUserPreferences()
  }, [])

  useEffect(() => {
    if (!isStudyPlanModalOpen) return
    if (studyPlansInitialized) return
    void loadStudyPlans()
  }, [isStudyPlanModalOpen, studyPlansInitialized])

  useEffect(() => {
    if (!isContestSwitchModalOpen) return
    if (studyPlansInitialized) return
    void loadStudyPlans()
  }, [isContestSwitchModalOpen, studyPlansInitialized])

  useEffect(() => {
    if (!isContestSwitchModalOpen) return
    setContestSwitchPlans(studyPlans)
  }, [isContestSwitchModalOpen, studyPlans])

  useEffect(() => {
    if (!contestSwitchSelectingPlanId) return
    if (planLoading || recordsLoading) return
    setContestSwitchSelectingPlanId(null)
  }, [contestSwitchSelectingPlanId, planLoading, recordsLoading])

  useEffect(() => {
    const shouldLoadCareers = isConfigOpen || (isStudyPlanModalOpen && studyPlanView === "create")
    if (!shouldLoadCareers) return
    let cancelled = false
    const controller = new AbortController()
    setCareersLoading(true)
    const careersQuery =
      careerSearchQuery.length > 0 ? { q: careerSearchQuery, page: 1, page_size: 60 } : undefined
    fetchCareers(careersQuery, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        const list = Array.isArray(data.careers) ? data.careers : []
        const normalized = list.map((career) => ({
          id: career.id,
          name: career.name,
          imageUrl: resolveImageUrl(career.image_url ?? career.imageUrl),
        }))
        setCareers(normalized)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        toast.error(getErrorMessage(error, "Falha ao carregar profissões."))
      })
      .finally(() => {
        if (cancelled) return
        setCareersLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [isConfigOpen, isStudyPlanModalOpen, studyPlanView, careerSearchQuery])

  useEffect(() => {
    if (plan?.id && !isCreatingPlan) return
    if (!selectedCareerId && preferredCareerId) {
      if (careers.some((career) => career.id === preferredCareerId)) {
        setSelectedCareerId(preferredCareerId)
      }
    }
  }, [careers, preferredCareerId, selectedCareerId, plan?.id, isCreatingPlan])

  useEffect(() => {
    if (!isConfigOpen) return
    if (!selectedCareerId) {
      setContests([])
      setSelectedContestId(null)
      setSubjects([])
      setSelectedSubjectId(null)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    setContestsLoading(true)
    const normalizedQuery = debouncedContestSearch.trim()
    const normalizedQueryLower = normalizeSearchText(normalizedQuery)
    const usePicker = normalizedQuery.length > 0
    const contestsQuery = {
      career_id: selectedCareerId,
      is_ai_generated: "false",
      q: usePicker ? normalizedQuery : undefined,
      page: usePicker ? 1 : undefined,
      page_size: usePicker ? 60 : undefined,
    }
    fetchPublicContests(contestsQuery, { picker: usePicker, signal: controller.signal })
      .then((response) => {
        if (cancelled) return
        const list = response.data ?? response.contests ?? []
        const visibleContests = list.filter((contest) => !isAiGeneratedContest(contest))
        const normalized = visibleContests.map((contest) => buildContestOptionFromListItem(contest))
        // Fallback local para contratos antigos que ignoram filtro remoto.
        const remotelyFiltered = normalizedQueryLower
          ? normalized.filter((contest) =>
              normalizeSearchText(contest.name).includes(normalizedQueryLower),
            )
          : normalized
        setContests(remotelyFiltered)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        toast.error(getErrorMessage(error, "Falha ao carregar concursos."))
      })
      .finally(() => {
        if (cancelled) return
        setContestsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [selectedCareerId, isConfigOpen, debouncedContestSearch])

  useEffect(() => {
    const previousContestId = lastContestIdRef.current
    if (previousContestId && previousContestId !== selectedContestId) {
      setSubjects([])
      setSelectedSubjectId(null)
      setSubjectSearch("")
    }
    lastContestIdRef.current = selectedContestId
  }, [selectedContestId])

  useEffect(() => {
    if (!isConfigOpen) return
    if (!selectedContestId) {
      setSubjects([])
      setSelectedSubjectId(null)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    setSubjectsLoading(true)
    setSubjects([])
    fetchSubjects(
      {
        contest_id: selectedContestId,
        all_subjects: "1",
        q: subjectSearchQuery.length > 0 ? subjectSearchQuery : undefined,
        page: subjectSearchQuery.length > 0 ? 1 : undefined,
        page_size: subjectSearchQuery.length > 0 ? 60 : undefined,
      },
      {
        cache: "no-store",
        signal: controller.signal,
      },
    )
      .then((response) => {
        if (cancelled) return
        const list = Array.isArray(response.subjects) ? response.subjects : []
        const normalized = list.map((subject) => ({
          id: subject.id,
          name: subject.name,
          color: normalizeHexColor(subject.color) ?? undefined,
        }))
        setSubjects(normalized)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof Error && error.name === "AbortError") return
        toast.error(getErrorMessage(error, "Falha ao carregar matérias."))
      })
      .finally(() => {
        if (cancelled) return
        setSubjectsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [selectedContestId, selectedCareerId, isConfigOpen, subjectSearchQuery])

  useEffect(() => {
    if (plan?.id && !isCreatingPlan) return
    if (selectedContestId) return
    if (!preferredContestId) return
    if (contests.some((contest) => contest.id === preferredContestId)) {
      setSelectedContestId(preferredContestId)
    }
  }, [contests, preferredContestId, selectedContestId, plan?.id, isCreatingPlan])

  const selectedContestExamDate = useMemo(() => {
    if (!selectedContestId) return null
    return contests.find((contest) => contest.id === selectedContestId)?.examDate ?? null
  }, [contests, selectedContestId])

  const selectedContestExamDay = useMemo(
    () => parseDateOnly(selectedContestExamDate),
    [selectedContestExamDate],
  )

  const todayDow = useMemo(() => getTodayDow(timezone), [timezone])
  const scheduleEndDate = useMemo(() => {
    if (!limitToExamDate) return null
    if (!selectedContestExamDay) return null
    return startOfDay(selectedContestExamDay)
  }, [limitToExamDate, selectedContestExamDay])
  const weeklyGoalMinutes = useMemo(() => {
    const parsed = Number(weeklyGoal)
    if (!Number.isFinite(parsed)) return 0
    const minutes = Math.round(parsed * 60)
    return Math.max(0, Math.min(10000, minutes))
  }, [weeklyGoal])
  const weekProgressRange = useMemo(() => {
    const start = startOfWeek(currentDate)
    const end = addDays(endOfWeek(currentDate), 1)
    return { start, end }
  }, [currentDate])
  const recordsForSummaryMetrics = useMemo(() => records, [records])
  const achievedWeekMinutes = useMemo(() => {
    return recordsForSummaryMetrics.reduce((acc, record) => {
      const startedAt = new Date(record.started_at)
      if (startedAt >= weekProgressRange.start && startedAt < weekProgressRange.end) {
        return acc + (record.duration_minutes || 0)
      }
      return acc
    }, 0)
  }, [recordsForSummaryMetrics, weekProgressRange])
  const achievedWeekQuestions = useMemo(() => {
    return recordsForSummaryMetrics.reduce((acc, record) => {
      const startedAt = new Date(record.started_at)
      if (startedAt >= weekProgressRange.start && startedAt < weekProgressRange.end) {
        return acc + Math.max(0, Number(record.questions_count ?? 0))
      }
      return acc
    }, 0)
  }, [recordsForSummaryMetrics, weekProgressRange])
  const achievedByDay = useMemo(() => {
    const totals = Array.from({ length: 7 }).map(() => 0)
    for (const record of recordsForSummaryMetrics) {
      const startedAt = new Date(record.started_at)
      if (startedAt >= weekProgressRange.start && startedAt < weekProgressRange.end) {
        totals[startedAt.getDay()] += record.duration_minutes || 0
      }
    }
    return totals
  }, [recordsForSummaryMetrics, weekProgressRange])
  const achievedQuestionsByDay = useMemo(() => {
    const totals = Array.from({ length: 7 }).map(() => 0)
    for (const record of recordsForSummaryMetrics) {
      const startedAt = new Date(record.started_at)
      if (startedAt >= weekProgressRange.start && startedAt < weekProgressRange.end) {
        totals[startedAt.getDay()] += Math.max(0, Number(record.questions_count ?? 0))
      }
    }
    return totals
  }, [recordsForSummaryMetrics, weekProgressRange])
  const achievedDayCount = achievedByDay.filter((minutes) => minutes > 0).length
  const achievedBars = useMemo(() => {
    const maxMinutes = Math.max(...achievedByDay, 1)
    return WEEK_DAY_CHART_ORDER.map((dayOfWeek) => {
      const minutes = achievedByDay[dayOfWeek] ?? 0
      const questions = achievedQuestionsByDay[dayOfWeek] ?? 0
      return {
        day_of_week: dayOfWeek,
        total_minutes: minutes,
        total_questions: questions,
        percent: Math.round((minutes / maxMinutes) * 100),
        label: WEEK_DAYS.find((week) => week.value === dayOfWeek)?.short ?? "",
      }
    })
  }, [achievedByDay, achievedQuestionsByDay])
  const achievedWeekValues = useMemo(
    () => achievedBars.map((day) => day.total_minutes),
    [achievedBars],
  )
  const weeklyActiveIndex = useMemo(() => {
    const index = WEEK_DAY_CHART_ORDER.indexOf(todayDow)
    return index >= 0 ? index : 0
  }, [todayDow])

  const calendarRange = useMemo(() => {
    const anchor = startOfDay(currentDate)
    if (viewMode === "day") {
      return { start: anchor, end: anchor, days: [anchor] }
    }
    if (viewMode === "week") {
      const start = startOfWeek(anchor)
      const end = endOfWeek(anchor)
      const days: Date[] = []
      for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
        days.push(cursor)
      }
      return { start, end, days }
    }
    if (viewMode === "month") {
      const monthStart = startOfMonth(anchor)
      const monthEnd = endOfMonth(anchor)
      const start = startOfWeek(monthStart)
      const end = endOfWeek(monthEnd)
      const days: Date[] = []
      for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
        days.push(cursor)
      }
      return { start, end, days }
    }
    return { start: anchor, end: anchor, days: [anchor] }
  }, [currentDate, viewMode])

  const calendarDays = calendarRange.days

  const recordsRange = useMemo(() => {
    if (viewMode === "day") {
      const monthStart = startOfMonth(currentDate)
      const monthEnd = endOfMonth(currentDate)
      return {
        from: monthStart,
        to: addDays(monthEnd, 1),
      }
    }

    return {
      from: calendarRange.start,
      to: addDays(calendarRange.end, 1),
    }
  }, [calendarRange.start, calendarRange.end, currentDate, viewMode])
  const recordsPlanId = useMemo(() => {
    const selectedId = normalizeOptionalId(selectedStudyPlanId)
    if (selectedId && studyPlans.some((entry) => entry.id === selectedId)) {
      return selectedId
    }

    return (
      pickStudyPlanByContext(studyPlans, {
        preferredId: lastSelectedStudyPlanId ?? plan?.id ?? null,
        contestId: lastSelectedContestId ?? plan?.contest_id ?? null,
        careerId: plan?.career_id ?? null,
      })?.id ?? null
    )
  }, [
    selectedStudyPlanId,
    studyPlans,
    lastSelectedStudyPlanId,
    lastSelectedContestId,
    plan?.id,
    plan?.contest_id,
    plan?.career_id,
  ])

  const recordsRangeKey = `${recordsPlanId ?? "none"}:${formatDateInput(recordsRange.from)}:${formatDateInput(recordsRange.to)}`
  const calendarRequestsReady =
    planInitialized &&
    studyPlansInitialized &&
    (!recordsPlanId || recordsInitialized) &&
    !planLoading &&
    !recordsLoading &&
    !studyPlansLoading
  const [calendarBootstrapped, setCalendarBootstrapped] = useState(false)
  useEffect(() => {
    if (calendarBootstrapped) return
    if (calendarRequestsReady || errorMessage) {
      setCalendarBootstrapped(true)
    }
  }, [calendarBootstrapped, calendarRequestsReady, errorMessage])
  const shouldShowCalendarSkeletons = !calendarBootstrapped
  const shouldShowRangeSkeletons = !calendarBootstrapped || (recordsLoading && viewMode !== "day")
  const shouldShowDaySessionsSpinner = calendarBootstrapped && recordsLoading && viewMode === "day"
  const shouldShowMobileViewLoader =
    !isPlannerFlipped &&
    (shouldShowCalendarSkeletons || shouldShowRangeSkeletons || shouldShowDaySessionsSpinner)
  const monthRange = useMemo(() => {
    const start = startOfMonth(currentDate)
    const end = endOfMonth(currentDate)
    return { start, end }
  }, [currentDate])

  useEffect(() => {
    let cancelled = false
    const loadRecords = async () => {
      if (!recordsPlanId) {
        if (!cancelled) {
          setRecords([])
          setRecordsLoading(false)
          setPlanLoading(false)
          setRecordsInitialized(true)
        }
        return
      }
      setRecordsInitialized(false)
      setRecordsLoading(true)
      try {
        const response = await fetchCronogramaRecords(
          {
            from: formatDateInput(recordsRange.from),
            to: formatDateInput(recordsRange.to),
            plan_id: recordsPlanId ?? undefined,
          },
          { cache: "no-store" },
        )
        if (!cancelled) {
          setRecords(response.data ?? [])
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(getErrorMessage(error, "Não foi possível carregar os registros."))
        }
      } finally {
        if (!cancelled) {
          setRecordsLoading(false)
          setPlanLoading(false)
          setRecordsInitialized(true)
        }
      }
    }
    void loadRecords()
    return () => {
      cancelled = true
    }
  }, [recordsRangeKey])

  const recordsByDate = useMemo(() => {
    const map = new Map<string, CronogramaRecord[]>()
    for (const record of records) {
      const key = formatDateInput(new Date(record.started_at))
      const list = map.get(key) ?? []
      list.push(record)
      map.set(key, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.started_at.localeCompare(b.started_at))
    }
    return map
  }, [records])

  const dayPlansModalDateKey = useMemo(
    () => (dayPlansModalDate ? formatDateInput(dayPlansModalDate) : ""),
    [dayPlansModalDate],
  )

  const dayPlanCompletionByKey = useMemo(() => {
    const map = new Map<string, PlannedItemCompletion>()
    if (!dayPlansModalDateKey) return map
    const dayRecords = recordsByDate.get(dayPlansModalDateKey) ?? []
    for (const item of dayPlansModalItems) {
      map.set(
        getDayPlanItemKey(item),
        getPlannedItemCompletion(dayRecords, dayPlansModalDateKey, item),
      )
    }
    return map
  }, [dayPlansModalDateKey, dayPlansModalItems, recordsByDate])

  const dayPlansModalHasContent =
    dayPlansModalItems.length > 0 || dayPlansModalRecordGroups.length > 0

  const recordGroupsByDate = useMemo(() => {
    const byDate = new Map<string, Map<string, CronogramaRecordGroup>>()
    for (const record of records) {
      const dateKey = formatDateInput(new Date(record.started_at))
      const groupKey = `${record.started_at}|${record.ended_at}|${record.title}|${record.subject ?? ""}|${record.type}`
      const dayGroups = byDate.get(dateKey) ?? new Map<string, CronogramaRecordGroup>()
      const existing = dayGroups.get(groupKey)
      if (existing) {
        existing.count += 1
        existing.totalQuestions += record.questions_count ?? 0
      } else {
        dayGroups.set(groupKey, {
          record,
          count: 1,
          totalQuestions: record.questions_count ?? 0,
        })
      }
      byDate.set(dateKey, dayGroups)
    }
    const result = new Map<string, CronogramaRecordGroup[]>()
    for (const [dateKey, groupMap] of byDate.entries()) {
      const list = Array.from(groupMap.values())
      list.sort((a, b) => a.record.started_at.localeCompare(b.record.started_at))
      result.set(dateKey, list)
    }
    return result
  }, [records])

  const recordSlotRecords = useMemo(() => {
    if (!recordDate) return []
    const dayRecords = recordsByDate.get(recordDate) ?? []
    if (!recordStart || !recordEnd) return dayRecords
    const slotStart = new Date(`${recordDate}T${recordStart}:00`)
    const slotEnd = new Date(`${recordDate}T${recordEnd}:00`)
    if (!Number.isFinite(slotStart.getTime()) || !Number.isFinite(slotEnd.getTime())) {
      return dayRecords
    }
    const seed = recordSeedRef.current
    const seedSubject = seed?.subject?.trim()
    const seedTitle = seed?.title?.trim()
    const seedType = seed?.type
    return dayRecords.filter((record) => {
      const recordStartTime = new Date(record.started_at)
      const recordEndTime = new Date(record.ended_at)
      if (
        !Number.isFinite(recordStartTime.getTime()) ||
        !Number.isFinite(recordEndTime.getTime())
      ) {
        return false
      }
      if (!(recordStartTime < slotEnd && recordEndTime > slotStart)) return false
      if (editingRecordId && record.id === editingRecordId) return true
      if (!seed) return true
      if (seedType && record.type !== seedType) return false
      if (seedSubject) {
        return (record.subject ?? "").trim() === seedSubject
      }
      if (seedTitle) {
        return record.title.trim() === seedTitle
      }
      return true
    })
  }, [recordsByDate, recordDate, recordStart, recordEnd, editingRecordId, recordSeedKey])

  const recordNormalizedType = useMemo(
    () => normalizeRecordType(recordType, "teoria"),
    [recordType],
  )

  const recordRequiresQuantity = useMemo(
    () => Boolean(recordTarget) || recordNormalizedType === "questoes",
    [recordTarget, recordNormalizedType],
  )

  const recordDurationMinutes = useMemo(() => {
    if (!recordStart || !recordEnd) return 0
    const duration = parseTimeToMinutes(recordEnd) - parseTimeToMinutes(recordStart)
    return duration > 0 ? duration : 0
  }, [recordStart, recordEnd])

  const recordPlannedCompletion = useMemo(() => {
    if (!recordPlannedContext) return null
    const dayRecords = recordsByDate.get(recordPlannedContext.dateKey) ?? []
    return getPlannedItemCompletion(
      dayRecords,
      recordPlannedContext.dateKey,
      recordPlannedContext.item,
    )
  }, [recordsByDate, recordPlannedContext])

  const recordLaunchCompleted = useMemo(
    () => !editingRecordId && Boolean(recordPlannedCompletion?.completed),
    [editingRecordId, recordPlannedCompletion],
  )
  const recordSubmitDisabled = recordSaving || recordLaunchCompleted

  const filteredCareers = useMemo(() => {
    const normalizedQuery = careerSearchQuery.toLowerCase()
    if (!normalizedQuery) return careers
    return careers.filter((career) => career.name.toLowerCase().includes(normalizedQuery))
  }, [careers, careerSearchQuery])

  const filteredContests = useMemo(() => {
    const query = debouncedContestSearch.trim().toLowerCase()
    if (!query) return contests
    return contests.filter((contest) => contest.name.toLowerCase().includes(query))
  }, [contests, debouncedContestSearch])

  const filteredSubjects = useMemo(() => {
    const normalizedQuery = subjectSearchQuery.toLowerCase()
    if (!normalizedQuery) return subjects
    return subjects.filter((subject) => subject.name.toLowerCase().includes(normalizedQuery))
  }, [subjects, subjectSearchQuery])

  useEffect(() => {
    setCareerVisibleCount(GRID_PAGE_SIZE)
  }, [debouncedCareerSearch, careers.length])

  useEffect(() => {
    setContestVisibleCount(GRID_PAGE_SIZE)
  }, [debouncedContestSearch, contests.length, selectedCareerId])

  useEffect(() => {
    setSubjectVisibleCount(GRID_PAGE_SIZE)
  }, [debouncedSubjectSearch, subjects.length, selectedContestId])

  const visibleCareers = useMemo(
    () => filteredCareers.slice(0, careerVisibleCount),
    [filteredCareers, careerVisibleCount],
  )
  const visibleContests = useMemo(
    () => filteredContests.slice(0, contestVisibleCount),
    [filteredContests, contestVisibleCount],
  )
  const visibleSubjects = useMemo(
    () => filteredSubjects.slice(0, subjectVisibleCount),
    [filteredSubjects, subjectVisibleCount],
  )
  const hasMoreCareers = careerVisibleCount < filteredCareers.length
  const hasMoreContests = contestVisibleCount < filteredContests.length
  const hasMoreSubjects = subjectVisibleCount < filteredSubjects.length

  const filteredStudyPlans = useMemo(() => {
    const query = studyPlanSearch.trim().toLowerCase()
    if (!query) return studyPlans
    return studyPlans.filter((planEntry) => {
      if (planEntry.name.toLowerCase().includes(query)) return true
      return planEntry.subjects.some((subject) => subject.name.toLowerCase().includes(query))
    })
  }, [studyPlanSearch, studyPlans])

  const filteredContestSwitchPlans = useMemo(() => {
    const query = normalizeSearchText(contestSwitchSearch)
    if (!query) return contestSwitchPlans
    return contestSwitchPlans.filter((planEntry) => {
      if (normalizeSearchText(planEntry.name).includes(query)) return true
      const contestNameFromPlan = normalizeSearchText(planEntry.contest_name ?? "")
      if (contestNameFromPlan.includes(query)) return true
      const contestNameFromCatalog = planEntry.contest_id
        ? normalizeSearchText(
            contests.find((contest) => contest.id === planEntry.contest_id)?.name ?? "",
          )
        : ""
      if (contestNameFromCatalog.includes(query)) return true
      return planEntry.subjects.some((subject) => normalizeSearchText(subject.name).includes(query))
    })
  }, [contestSwitchSearch, contestSwitchPlans, contests])
  const contestSwitchBusy = Boolean(contestSwitchSelectingPlanId)
  const contestSwitchHasResults = filteredContestSwitchPlans.length > 0
  const contestSwitchInitialLoading = studyPlansLoading && !contestSwitchHasResults
  const shouldShowContestSwitchPageLoader =
    Boolean(contestSwitchSelectingPlanId) && (planLoading || recordsLoading)

  const studyPlanSubjectColors = useMemo(() => {
    const map = new Map<string, string>()
    for (const planEntry of studyPlans) {
      for (const subject of planEntry.subjects) {
        const key = normalizeSubjectName(subject.name)
        if (key) {
          map.set(key, subject.color)
        }
      }
    }
    return map
  }, [studyPlans])

  const recordSubjectColors = useMemo(() => {
    const subjectCandidates: Array<{ id: string; color?: string | null }> = []
    const seen = new Set<string>()

    for (const [subjectKey, color] of studyPlanSubjectColors.entries()) {
      if (!subjectKey || seen.has(subjectKey)) continue
      subjectCandidates.push({ id: subjectKey, color })
      seen.add(subjectKey)
    }

    for (const record of records) {
      const subjectKey = normalizeSubjectName(getRecordSubject(record))
      if (!subjectKey || seen.has(subjectKey)) continue
      subjectCandidates.push({ id: subjectKey })
      seen.add(subjectKey)
    }

    if (!subjectCandidates.length) return new Map<string, string>()
    return assignDistinctSubjectColors(subjectCandidates)
  }, [studyPlanSubjectColors, records])

  const studyPlanSubjectColorsById = useMemo(() => {
    const map = new Map<string, string>()
    for (const planEntry of studyPlans) {
      for (const subject of planEntry.subjects) {
        const subjectId = subject.id?.trim()
        const color = subject.color?.trim()
        if (subjectId && color) {
          map.set(subjectId, color)
        }
      }
    }
    return map
  }, [studyPlans])

  const resolveRecordColor = (record: CronogramaRecord) => {
    const subjectKey = normalizeSubjectName(getRecordSubject(record))
    if (!subjectKey) return undefined
    return recordSubjectColors.get(subjectKey)
  }

  useEffect(() => {
    studyPlansRef.current = studyPlans
  }, [studyPlans])

  useEffect(() => {
    if (!studyPlans.length) return

    const selectedId = normalizeOptionalId(selectedStudyPlanId)
    if (selectedId && studyPlans.some((entry) => entry.id === selectedId)) {
      return
    }

    const fallbackPlan = pickStudyPlanByContext(studyPlans, {
      preferredId: lastSelectedStudyPlanId ?? plan?.id ?? null,
      contestId: lastSelectedContestId ?? plan?.contest_id ?? null,
      careerId: plan?.career_id ?? null,
    })
    setSelectedStudyPlanId(fallbackPlan?.id ?? null)
  }, [
    selectedStudyPlanId,
    studyPlans,
    lastSelectedStudyPlanId,
    lastSelectedContestId,
    plan?.id,
    plan?.contest_id,
    plan?.career_id,
  ])

  const activeStudyPlan = useMemo(() => {
    if (!studyPlans.length) return null

    const selectedId = normalizeOptionalId(selectedStudyPlanId)
    if (selectedId) {
      const selected = studyPlans.find((entry) => entry.id === selectedId)
      if (selected) return selected
    }

    return pickStudyPlanByContext(studyPlans, {
      preferredId: lastSelectedStudyPlanId ?? plan?.id ?? null,
      contestId: lastSelectedContestId ?? plan?.contest_id ?? null,
      careerId: plan?.career_id ?? null,
    })
  }, [
    selectedStudyPlanId,
    studyPlans,
    lastSelectedStudyPlanId,
    lastSelectedContestId,
    plan?.id,
    plan?.contest_id,
    plan?.career_id,
  ])
  const selectedStudyPlanOptionId = activeStudyPlan?.id ?? ""
  const activeStudyPlanContestId = activeStudyPlan?.contest_id ?? null
  useEffect(() => {
    if (typeof window === "undefined") return

    const nextStudyPlanId = selectedStudyPlanOptionId.trim() || null
    const nextContestId = (activeStudyPlanContestId ?? "").trim() || null

    setLastSelectedStudyPlanId(nextStudyPlanId)
    setLastSelectedContestId(nextContestId)

    if (nextStudyPlanId) {
      window.localStorage.setItem(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY, nextStudyPlanId)
    } else {
      window.localStorage.removeItem(CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY)
    }

    if (nextContestId) {
      window.localStorage.setItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY, nextContestId)
    } else {
      window.localStorage.removeItem(CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY)
    }

    window.dispatchEvent(
      new CustomEvent(CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT, {
        detail: {
          studyPlanId: nextStudyPlanId,
          contestId: nextContestId,
        },
      }),
    )
  }, [selectedStudyPlanOptionId, activeStudyPlanContestId])
  const activeStudyPlanExamDate = useMemo(() => {
    if (activeStudyPlan?.contest_exam_date) return activeStudyPlan.contest_exam_date
    if (!activeStudyPlanContestId) return null
    return contests.find((contest) => contest.id === activeStudyPlanContestId)?.examDate ?? null
  }, [activeStudyPlan?.contest_exam_date, contests, activeStudyPlanContestId])
  const activeStudyPlanExamDay = useMemo(
    () => parseDateOnly(activeStudyPlanExamDate),
    [activeStudyPlanExamDate],
  )
  const activeStudyPlanEndDate = useMemo(
    () => (activeStudyPlanExamDay ? startOfDay(activeStudyPlanExamDay) : null),
    [activeStudyPlanExamDay],
  )
  const activeStudyPlanSubjectIds = useMemo(() => {
    const ids = new Set<string>()
    if (!activeStudyPlan) return ids
    for (const subject of activeStudyPlan.subjects) {
      const subjectId = subject.id?.trim()
      if (subjectId) ids.add(subjectId)
    }
    return ids
  }, [activeStudyPlan])
  const activeStudyPlanSubjectNames = useMemo(() => {
    const names = new Set<string>()
    if (!activeStudyPlan) return names
    for (const subject of activeStudyPlan.subjects) {
      const normalizedName = normalizeSubjectName(subject.name)
      if (normalizedName) names.add(normalizedName)
    }
    return names
  }, [activeStudyPlan])
  const scopedCronogramaItems = useMemo(() => {
    if (!activeStudyPlan) return items
    const hasSubjectFilter =
      activeStudyPlanSubjectIds.size > 0 || activeStudyPlanSubjectNames.size > 0
    return items.filter((item) => {
      if (
        activeStudyPlan.contest_id &&
        item.contest_id &&
        item.contest_id !== activeStudyPlan.contest_id
      ) {
        return false
      }
      if (
        activeStudyPlan.career_id &&
        item.career_id &&
        item.career_id !== activeStudyPlan.career_id
      ) {
        return false
      }
      if (!hasSubjectFilter) return true

      const itemSubjectId = item.subject_id?.trim()
      if (itemSubjectId && activeStudyPlanSubjectIds.has(itemSubjectId)) return true

      const normalizedSubject = normalizeSubjectName(
        item.subject || extractSubjectFromLabel(item.label),
      )
      if (normalizedSubject && activeStudyPlanSubjectNames.has(normalizedSubject)) return true

      return false
    })
  }, [activeStudyPlan, activeStudyPlanSubjectIds, activeStudyPlanSubjectNames, items])
  const dayPlansModalContestName = useMemo(() => {
    const isValidContestName = (value?: string | null) => {
      const normalized = (value ?? "").trim()
      if (!normalized) return false
      const lowered = normalized.toLowerCase()
      return lowered !== "sem concurso" && lowered !== "sem concurso selecionado"
    }

    const selectedPlanningName = (() => {
      if (selectedStudyPlanOptionId) {
        const selected = studyPlans.find((entry) => entry.id === selectedStudyPlanOptionId)
        const selectedName = selected?.name?.trim()
        if (selectedName) return selectedName
      }

      const activeName = activeStudyPlan?.name?.trim()
      if (activeName) return activeName

      return null
    })()
    if (selectedPlanningName) return selectedPlanningName

    if (activeStudyPlanContestId) {
      const activeContest = contests.find((contest) => contest.id === activeStudyPlanContestId)
      if (activeContest?.name && isValidContestName(activeContest.name))
        return activeContest.name.trim()
    }

    const contestFromModalItems = dayPlansModalItems
      .map((item) => item.contest_name?.trim() ?? "")
      .find((value) => isValidContestName(value))
    if (contestFromModalItems) return contestFromModalItems

    const planContestName = plan?.contest_name
    if (planContestName && isValidContestName(planContestName)) return planContestName.trim()
    return "Sem concurso"
  }, [
    selectedStudyPlanOptionId,
    studyPlans,
    activeStudyPlan?.name,
    activeStudyPlanContestId,
    contests,
    dayPlansModalItems,
    plan?.contest_name,
  ])

  const handleGridScroll = (
    event: UIEvent<HTMLDivElement>,
    hasMore: boolean,
    setCount: Dispatch<SetStateAction<number>>,
    total: number,
    pageSize: number,
  ) => {
    if (!hasMore) return
    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining <= GRID_SCROLL_THRESHOLD) {
      setCount((prev) => Math.min(prev + pageSize, total))
    }
  }

  const selectedCareerName = useMemo(() => {
    if (!selectedCareerId) return isCreatingPlan ? null : (plan?.career_name ?? null)
    const fallback = isCreatingPlan ? null : (plan?.career_name ?? null)
    return careers.find((career) => career.id === selectedCareerId)?.name ?? fallback
  }, [careers, selectedCareerId, plan?.career_name, isCreatingPlan])

  const selectedCareerImage = useMemo(() => {
    const fallback = isCreatingPlan ? "" : resolveImageUrl(plan?.career_image_url)
    if (!selectedCareerId) return fallback || null
    return careers.find((career) => career.id === selectedCareerId)?.imageUrl ?? (fallback || null)
  }, [careers, selectedCareerId, plan?.career_image_url, isCreatingPlan])

  const selectedContestName = useMemo(() => {
    if (!selectedContestId) return isCreatingPlan ? null : (plan?.contest_name ?? null)
    const fallback = isCreatingPlan ? null : (plan?.contest_name ?? null)
    return contests.find((contest) => contest.id === selectedContestId)?.name ?? fallback
  }, [contests, selectedContestId, plan?.contest_name, isCreatingPlan])

  const selectedContestBoardName = useMemo(() => {
    if (!selectedContestId) return null
    return contests.find((contest) => contest.id === selectedContestId)?.boardName ?? null
  }, [contests, selectedContestId])

  const selectedContestImage = useMemo(() => {
    const fallback = isCreatingPlan ? "" : resolveImageUrl(plan?.contest_image_url)
    if (!selectedContestId) return fallback || null
    return (
      contests.find((contest) => contest.id === selectedContestId)?.imageUrl ?? (fallback || null)
    )
  }, [contests, selectedContestId, plan?.contest_image_url, isCreatingPlan])

  const contestCardLookupNames = useMemo(() => {
    const selectedEntryName = selectedStudyPlanOptionId
      ? (studyPlans.find((entry) => entry.id === selectedStudyPlanOptionId)?.name ?? null)
      : null

    const firstItemContestName =
      items.map((item) => item.contest_name?.trim() ?? "").find(Boolean) ?? null

    return buildContestCandidateNames(
      selectedContestName,
      activeStudyPlan?.contest_name,
      plan?.contest_name,
      activeStudyPlan?.name,
      selectedEntryName,
      firstItemContestName,
    )
  }, [
    selectedContestName,
    activeStudyPlan?.contest_name,
    plan?.contest_name,
    activeStudyPlan?.name,
    selectedStudyPlanOptionId,
    studyPlans,
    items,
  ])

  const contestCardContestIdFromItems = useMemo(() => {
    for (const item of items) {
      const contestId = item.contest_id?.trim()
      if (contestId) return contestId
    }
    return null
  }, [items])

  const contestCardCareerIdFromItems = useMemo(() => {
    for (const item of items) {
      const careerId = item.career_id?.trim()
      if (careerId) return careerId
    }
    return null
  }, [items])

  const contestCardContestId =
    activeStudyPlan?.contest_id ?? plan?.contest_id ?? contestCardContestIdFromItems ?? null
  const contestCardCareerId =
    activeStudyPlan?.career_id ?? plan?.career_id ?? contestCardCareerIdFromItems ?? null
  const contestCardHasLookupContext = useMemo(() => {
    const hasContestId = Boolean(
      [contestCardContestId, activeStudyPlanContestId, plan?.contest_id, wizardSelectedContestId]
        .map((value) => value?.trim() ?? "")
        .find((value) => value.length > 0),
    )
    return hasContestId || contestCardLookupNames.length > 0
  }, [
    contestCardContestId,
    activeStudyPlanContestId,
    plan?.contest_id,
    wizardSelectedContestId,
    contestCardLookupNames,
  ])

  const contestCardContestOptions = useMemo(() => {
    const map = new Map<string, ContestOption>()
    for (const option of [...contests, ...wizardContests]) {
      const contestId = option.id?.trim()
      if (!contestId || map.has(contestId)) continue
      map.set(contestId, option)
    }
    return Array.from(map.values())
  }, [contests, wizardContests])

  const {
    contestCardMetaById,
    contestCardMetaByIdRef,
    contestCardMetaHydrating,
    contestCardMetaResolved,
    brokenContestImageSrcMap,
    markContestImageAsBroken,
  } = useContestCardMeta({
    contests: contestCardContestOptions,
    studyPlans,
    contestCardContestId,
    activeStudyPlanContestId,
    planContestId: plan?.contest_id ?? null,
    wizardSelectedContestId,
    contestCardLookupNames,
    contestCardHasLookupContext,
  })

  const contestNameByIdFromItems = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      const contestId = item.contest_id?.trim()
      const contestName = item.contest_name?.trim()
      if (!contestId || !contestName || map.has(contestId)) continue
      map.set(contestId, contestName)
    }
    return map
  }, [items])

  const careerNameByIdFromItems = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      const careerId = item.career_id?.trim()
      const careerName = item.career_name?.trim()
      if (!careerId || !careerName || map.has(careerId)) continue
      map.set(careerId, careerName)
    }
    return map
  }, [items])

  const contestImageByIdFromItems = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      const contestId = item.contest_id?.trim()
      const contestImage = resolveImageUrl(item.contest_image_url)
      if (!contestId || !contestImage || map.has(contestId)) continue
      map.set(contestId, contestImage)
    }
    return map
  }, [items])

  const contestCardMeta = useMemo(() => {
    if (contestCardContestId) {
      const byId = contestCardMetaById[contestCardContestId]
      if (byId) return byId
    }

    for (const candidateName of contestCardLookupNames) {
      const normalizedCandidate = normalizeContestLookup(candidateName)
      if (!normalizedCandidate) continue
      const byName =
        Object.values(contestCardMetaById).find((entry) => {
          const entryName = entry.name?.trim()
          if (!entryName) return false
          return normalizeContestLookup(entryName) === normalizedCandidate
        }) ?? null
      if (byName) return byName
    }

    return null
  }, [contestCardContestId, contestCardMetaById, contestCardLookupNames])

  const contestCardCandidateNames = useMemo(() => {
    const selectedEntryName = selectedStudyPlanOptionId
      ? (studyPlans.find((entry) => entry.id === selectedStudyPlanOptionId)?.name ?? null)
      : null

    const firstItemContestName =
      items.map((item) => item.contest_name?.trim() ?? "").find(Boolean) ?? null

    return buildContestCandidateNames(
      selectedContestName,
      activeStudyPlan?.contest_name,
      plan?.contest_name,
      activeStudyPlan?.name,
      selectedEntryName,
      firstItemContestName,
    )
  }, [
    selectedContestName,
    activeStudyPlan?.contest_name,
    plan?.contest_name,
    activeStudyPlan?.name,
    selectedStudyPlanOptionId,
    studyPlans,
    items,
  ])

  const contestCatalogByNormalizedName = useMemo(() => {
    return contests
      .map((contest) => ({ contest, key: normalizeContestLookup(contest.name) }))
      .filter((entry) => entry.key.length > 0)
  }, [contests])

  const contestCardResolvedContest = useMemo(() => {
    if (contestCardContestId) {
      const byId = contests.find((contest) => contest.id === contestCardContestId)
      if (byId) return byId
    }

    if (!contestCatalogByNormalizedName.length) return null

    for (const candidate of contestCardCandidateNames) {
      const key = normalizeContestLookup(candidate)
      if (!key) continue

      const exact = contestCatalogByNormalizedName.find((entry) => entry.key === key)
      if (exact) return exact.contest

      const loose = contestCatalogByNormalizedName.find(
        (entry) => entry.key.includes(key) || key.includes(entry.key),
      )
      if (loose) return loose.contest
    }

    return null
  }, [contestCardContestId, contests, contestCardCandidateNames, contestCatalogByNormalizedName])

  const contestCardContestName = useMemo(() => {
    const fromResolved = contestCardResolvedContest?.name?.trim()
    if (fromResolved) return fromResolved

    const fromStudyPlan = activeStudyPlan?.contest_name?.trim()
    if (fromStudyPlan) return fromStudyPlan

    const fromMeta = contestCardMeta?.name?.trim()
    if (fromMeta) return fromMeta

    if (contestCardContestId) {
      const fromItems = contestNameByIdFromItems.get(contestCardContestId)?.trim()
      if (fromItems) return fromItems
    }

    return contestCardCandidateNames[0] ?? null
  }, [
    contestCardResolvedContest,
    activeStudyPlan?.contest_name,
    contestCardMeta,
    contestCardContestId,
    contestNameByIdFromItems,
    contestCardCandidateNames,
  ])

  const contestCardCareerName = useMemo(() => {
    if (contestCardCareerId) {
      if (plan?.career_id === contestCardCareerId) {
        const fromPlan = plan.career_name?.trim()
        if (fromPlan) return fromPlan
      }

      const fromCareerFilter = careers
        .find((career) => career.id === contestCardCareerId)
        ?.name?.trim()
      if (fromCareerFilter) return fromCareerFilter

      const fromItems = careerNameByIdFromItems.get(contestCardCareerId)?.trim()
      if (fromItems) return fromItems
    }

    const fromMeta = contestCardMeta?.careerName?.trim()
    if (fromMeta) return fromMeta

    const fromSelectedCareer = selectedCareerName?.trim()
    if (fromSelectedCareer) return fromSelectedCareer

    return plan?.career_name?.trim() || null
  }, [
    contestCardCareerId,
    plan?.career_id,
    plan?.career_name,
    careers,
    careerNameByIdFromItems,
    contestCardMeta,
    selectedCareerName,
  ])

  const contestCardBoardName = useMemo(() => {
    return (
      contestCardResolvedContest?.boardName ??
      activeStudyPlan?.contest_board_name ??
      contestCardMeta?.boardName ??
      selectedContestBoardName ??
      null
    )
  }, [
    contestCardResolvedContest,
    activeStudyPlan?.contest_board_name,
    contestCardMeta,
    selectedContestBoardName,
  ])

  const contestCardVacanciesValue = useMemo(() => {
    const vacancies =
      contestCardMeta?.vacancies ?? toNullableNumber(activeStudyPlan?.contest_vacancies)
    if (typeof vacancies === "number" && Number.isFinite(vacancies) && vacancies > 0) {
      return vacancies
    }
    return null
  }, [activeStudyPlan?.contest_vacancies, contestCardMeta])

  const contestCardExamDate = useMemo(() => {
    return (
      contestCardResolvedContest?.examDate ??
      activeStudyPlan?.contest_exam_date ??
      contestCardMeta?.examDate ??
      null
    )
  }, [contestCardResolvedContest, activeStudyPlan?.contest_exam_date, contestCardMeta])
  const contestCardHasInlineMeta = useMemo(() => {
    return Boolean(
      contestCardMeta ||
      contestCardResolvedContest ||
      activeStudyPlan?.contest_name ||
      activeStudyPlan?.contest_exam_date ||
      activeStudyPlan?.contest_board_name ||
      activeStudyPlan?.contest_area ||
      activeStudyPlan?.contest_level ||
      activeStudyPlan?.contest_scope ||
      activeStudyPlan?.contest_status ||
      activeStudyPlan?.contest_status_label ||
      activeStudyPlan?.contest_vacancies != null ||
      activeStudyPlan?.contest_salary_min != null ||
      activeStudyPlan?.contest_salary_max != null ||
      activeStudyPlan?.contest_registration_end ||
      activeStudyPlan?.contest_exam_location_city ||
      activeStudyPlan?.contest_exam_location_state,
    )
  }, [activeStudyPlan, contestCardMeta, contestCardResolvedContest])
  const shouldShowContestCardInfoLoader = useMemo(() => {
    if (planLoading) return true
    if (!contestCardHasLookupContext) return false
    if (contestCardHasInlineMeta) return false
    return contestCardMetaHydrating || !contestCardMetaResolved
  }, [
    planLoading,
    contestCardHasLookupContext,
    contestCardHasInlineMeta,
    contestCardMetaHydrating,
    contestCardMetaResolved,
  ])

  const contestCardInitials = useMemo(() => {
    const source = (contestCardContestName ?? "").trim()
    if (!source) return "CC"
    const normalizedSource = source.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    const parts = normalizedSource
      .split(/\s+/)
      .map((part) => part.replace(/[^A-Za-z]/g, ""))
      .filter(Boolean)
    if (!parts.length) return "CC"
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }, [contestCardContestName])

  const plannerTopbarTitle = useMemo(() => {
    const contestName = contestCardContestName?.trim()
    if (contestName) return contestName
    const studyPlanName = activeStudyPlan?.name?.trim()
    if (studyPlanName) return studyPlanName
    return "Sem concurso selecionado"
  }, [contestCardContestName, activeStudyPlan?.name])

  const plannerTopbarExamCountdown = useMemo(() => {
    const examDay = parseDateOnly(contestCardExamDate)
    if (!examDay) return "prova sem data"
    const today = startOfDay(new Date())
    const normalizedExamDay = startOfDay(examDay)
    const diffInDays = Math.round(
      (normalizedExamDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
    )
    if (diffInDays < 0) return "prova encerrada"
    if (diffInDays === 0) return "prova hoje"
    return `prova em ${diffInDays}d`
  }, [contestCardExamDate])

  const plannerTopbarSubtitle = useMemo(() => {
    const parts: string[] = []
    const boardName = contestCardBoardName?.trim()
    if (boardName) parts.push(boardName)
    if (
      typeof contestCardVacanciesValue === "number" &&
      Number.isFinite(contestCardVacanciesValue) &&
      contestCardVacanciesValue > 0
    ) {
      parts.push(
        `${contestCardVacanciesValue.toLocaleString("pt-BR")} ${
          contestCardVacanciesValue === 1 ? "vaga" : "vagas"
        }`,
      )
    }
    parts.push(plannerTopbarExamCountdown)
    return parts.join(" · ")
  }, [contestCardBoardName, contestCardVacanciesValue, plannerTopbarExamCountdown])
  const plannerTopbarContestImageSrc = useMemo(() => {
    const contestImage =
      resolveImageUrl(contestCardResolvedContest?.imageUrl) ||
      resolveImageUrl(contestCardMeta?.imageUrl) ||
      resolveImageUrl(activeStudyPlan?.contest_image_url) ||
      ""
    if (!contestImage) return ""
    return resolveImageThumbUrl(contestImage) || contestImage
  }, [
    contestCardResolvedContest?.imageUrl,
    contestCardMeta?.imageUrl,
    activeStudyPlan?.contest_image_url,
  ])
  const canRenderPlannerTopbarContestImage = Boolean(
    plannerTopbarContestImageSrc && !brokenContestImageSrcMap[plannerTopbarContestImageSrc],
  )

  const selectedContestExamLabel = useMemo(
    () => formatDateLabel(selectedContestExamDate),
    [selectedContestExamDate],
  )
  const isExamDatePast = useMemo(() => {
    if (!selectedContestExamDay) return false
    return startOfDay(selectedContestExamDay) < startOfDay(new Date())
  }, [selectedContestExamDay])

  const canLimitToExamDate = Boolean(selectedContestExamDay) && !isExamDatePast

  const selectedSubjectName = useMemo(() => {
    if (!selectedSubjectId) return isCreatingPlan ? "" : (plan?.subject_name ?? "")
    const fallback = isCreatingPlan ? "" : (plan?.subject_name ?? "")
    return subjects.find((subject) => subject.id === selectedSubjectId)?.name ?? fallback
  }, [subjects, selectedSubjectId, plan?.subject_name, isCreatingPlan])

  useEffect(() => {
    if (!limitToExamDate) return
    if (canLimitToExamDate) return
    setLimitToExamDate(false)
  }, [canLimitToExamDate, limitToExamDate])

  const examDateHint = useMemo(() => {
    if (!selectedContestName) return "Selecione um concurso para habilitar."
    if (!selectedContestExamLabel) return "Concurso sem data de prova definida."
    if (isExamDatePast) return "A data da prova já passou."
    return `Prova em ${selectedContestExamLabel}.`
  }, [isExamDatePast, selectedContestExamLabel, selectedContestName])

  const summaryItems = useMemo(() => {
    const items: Array<{
      id: string
      label: string
      title: string
      imageUrl?: string | null
      step: ConfigStep
    }> = []
    if (selectedCareerName) {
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
        step: 2,
      })
    }
    if (selectedSubjectName) {
      items.push({
        id: "subject",
        label: "Matéria",
        title: selectedSubjectName,
        imageUrl: null,
        step: 3,
      })
    }
    return items
  }, [
    selectedCareerImage,
    selectedCareerName,
    selectedContestImage,
    selectedContestName,
    selectedSubjectName,
  ])

  const planOptions = useMemo(() => {
    if (plans.length) return plans
    if (plan) return [plan]
    return []
  }, [plan, plans])

  const planSchema = useMemo(() => {
    return z
      .object({
        name: z.string().trim().min(1, "Informe o nome do cronograma."),
        timezone: z.string().trim().min(1, "Informe o fuso horário."),
        cycle: z.enum(["daily", "monthly", "quarterly", "four-monthly", "semiannual", "annual"]),
        cycle_days: z.array(z.number().int().min(0).max(6)).min(1, "Selecione os dias do ciclo."),
        color: z
          .string()
          .trim()
          .regex(/^#[0-9a-fA-F]{6}$/, "Selecione uma cor valida."),
      })
      .superRefine((data, ctx) => {
        const normalized = normalizeColor(data.color)
        const conflict = plans.find(
          (entry) => normalizeColor(entry.color) === normalized && entry.id !== plan?.id,
        )
        if (conflict) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Já existe um cronograma com essa cor.",
            path: ["color"],
          })
        }
      })
  }, [plans, plan?.id])

  const isColorTaken = (color: string) =>
    plans.some(
      (entry) => normalizeColor(entry.color) === normalizeColor(color) && entry.id !== plan?.id,
    )

  const isCustomColor = !PLAN_COLOR_VALUES.some(
    (color) => normalizeColor(color) === normalizeColor(planColor),
  )

  const filteredPlans = useMemo(() => {
    const query = planSearch.trim().toLowerCase()
    if (!query) return planOptions
    return planOptions.filter((entry) => entry.name.toLowerCase().includes(query))
  }, [planOptions, planSearch])

  const hasCareerSelection = Boolean(selectedCareerId)
  const hasContestSelection = Boolean(selectedContestId)
  const comboLoading = careersLoading || contestsLoading || subjectsLoading
  const activeConfigStep = pendingConfigStep ?? currentConfigStep
  const isStepTransitioning = !isConfigStepVisible
  const isFinalStep = activeConfigStep === 4

  const goToConfigStep = (nextStep: ConfigStep) => {
    if (nextStep === currentConfigStep) return
    if (configStepTransitionRef.current) window.clearTimeout(configStepTransitionRef.current)
    setPendingConfigStep(nextStep)
    setIsConfigStepVisible(false)
    configStepTransitionRef.current = window.setTimeout(() => {
      setCurrentConfigStep(nextStep)
      setPendingConfigStep(null)
      setIsConfigStepVisible(true)
    }, CONFIG_STEP_FADE_MS)
  }

  const cycleRange = useMemo(() => {
    if (studyCycle === "daily") return null
    const months = cycleMonthsMap[studyCycle]
    const start = startOfMonth(currentDate)
    const end = addMonths(start, months)
    return { start, end }
  }, [currentDate, studyCycle])

  const plannedForDate = (date: Date) => {
    const plannedItems: CronogramaItem[] = []
    const normalizedDate = startOfDay(date)
    const goalCycleAnchor = startOfMonth(currentDate)

    if (activeStudyPlan) {
      if (Array.isArray(activeStudyPlan.sessions) && activeStudyPlan.sessions.length) {
        plannedItems.push(...buildPlannedItemsFromSessions(activeStudyPlan, normalizedDate))
      } else {
        for (const subject of activeStudyPlan.subjects) {
          for (const goal of subject.goals) {
            if (
              goal.limit_to_exam_date &&
              activeStudyPlanEndDate &&
              normalizedDate > activeStudyPlanEndDate
            ) {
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
            const hasGoalTime =
              goal.type === "horarios" && Boolean(goal.start_time) && Boolean(goal.end_time)
            plannedItems.push({
              id: `study-plan-${subject.id}-${goal.id}-${formatDateInput(normalizedDate)}`,
              day_of_week: normalizedDate.getDay(),
              start_time: hasGoalTime ? goal.start_time : "",
              end_time: hasGoalTime ? goal.end_time : "",
              label: subject.name,
              type: mapStudyGoalToCronogramaType(goal.type),
              subject: subject.name,
              subject_id: subject.id,
              career_id: activeStudyPlan.career_id ?? null,
              contest_id: activeStudyPlan.contest_id ?? null,
              color: subject.color,
              target_questions:
                goal.type === "questoes" && goal.target && Number.isFinite(Number(goal.target))
                  ? Number(goal.target)
                  : undefined,
            })
          }
        }
      }
    }

    if (scheduleEndDate && normalizedDate > scheduleEndDate) {
      return dedupePlannedItems(plannedItems).sort((a, b) =>
        a.start_time.localeCompare(b.start_time),
      )
    }
    if (studyCycle !== "daily") {
      if (cycleRange) {
        if (date < cycleRange.start || date >= cycleRange.end) {
          return dedupePlannedItems(plannedItems).sort((a, b) =>
            a.start_time.localeCompare(b.start_time),
          )
        }
      }
      if (studyDays.length && !studyDays.includes(date.getDay())) {
        return dedupePlannedItems(plannedItems).sort((a, b) =>
          a.start_time.localeCompare(b.start_time),
        )
      }
      return dedupePlannedItems([...plannedItems, ...scopedCronogramaItems]).sort((a, b) =>
        a.start_time.localeCompare(b.start_time),
      )
    }
    const dailyItems = scopedCronogramaItems
      .filter((item) => item.day_of_week === date.getDay())
      .slice()
    return dedupePlannedItems([...plannedItems, ...dailyItems]).sort((a, b) =>
      a.start_time.localeCompare(b.start_time),
    )
  }

  const plannedWeekSummary = useMemo(() => {
    const totals = Array.from({ length: 7 }).map((_, index) => ({
      day_of_week: index,
      total_minutes: 0,
      total_questions: 0,
      total_items: 0,
    }))
    const weekStart = startOfWeek(currentDate)
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(weekStart, offset)
      const plannedItems = plannedForDate(dayDate)
      const totalMinutes = plannedItems.reduce((acc, item) => {
        const duration = Math.max(
          0,
          parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time),
        )
        return acc + duration
      }, 0)
      const totalQuestions = plannedItems.reduce((acc, item) => {
        const targetQuestions = Number(item.target_questions ?? 0)
        if (!Number.isFinite(targetQuestions) || targetQuestions <= 0) return acc
        return acc + Math.floor(targetQuestions)
      }, 0)
      const dayOfWeek = dayDate.getDay()
      totals[dayOfWeek] = {
        day_of_week: dayOfWeek,
        total_minutes: totalMinutes,
        total_questions: totalQuestions,
        total_items: plannedItems.length,
      }
    }
    const plannedWeek = totals.reduce((acc, day) => acc + day.total_minutes, 0)
    const plannedWeekQuestions = totals.reduce((acc, day) => acc + day.total_questions, 0)
    const today = totals[todayDow] ?? { total_minutes: 0, total_items: 0 }
    return {
      planned_week_minutes: plannedWeek,
      planned_week_questions: plannedWeekQuestions,
      planned_today_minutes: today.total_minutes,
      planned_today_questions: today.total_questions ?? 0,
      planned_today_items: today.total_items,
      days: totals,
    }
  }, [
    activeStudyPlan,
    activeStudyPlanEndDate,
    currentDate,
    scopedCronogramaItems,
    scheduleEndDate,
    cycleRange,
    studyCycle,
    studyDays,
    todayDow,
  ])
  const plannedWeekMinutes = plannedWeekSummary.planned_week_minutes
  const plannedWeekQuestions = plannedWeekSummary.planned_week_questions
  const plannedDayCount = plannedWeekSummary.days.filter((day) => day.total_minutes > 0).length
  const adherencePercent =
    plannedWeekMinutes > 0
      ? Math.min(100, Math.round((achievedWeekMinutes / plannedWeekMinutes) * 100))
      : 0
  const adherenceQuestionsPercent =
    plannedWeekQuestions > 0
      ? Math.min(100, Math.round((achievedWeekQuestions / plannedWeekQuestions) * 100))
      : 0
  const achievedPercent = adherencePercent
  const consistencyPercent =
    plannedDayCount > 0 ? Math.min(100, Math.round((achievedDayCount / plannedDayCount) * 100)) : 0
  const weeklyBars = useMemo(() => {
    const maxMinutes = Math.max(...plannedWeekSummary.days.map((day) => day.total_minutes), 1)
    return WEEK_DAY_CHART_ORDER.map((dayOfWeek) => {
      const day = plannedWeekSummary.days[dayOfWeek] ?? {
        day_of_week: dayOfWeek,
        total_minutes: 0,
        total_questions: 0,
        total_items: 0,
      }
      return {
        ...day,
        day_of_week: dayOfWeek,
        percent: Math.round((day.total_minutes / maxMinutes) * 100),
        label: WEEK_DAYS.find((week) => week.value === dayOfWeek)?.short ?? "",
      }
    })
  }, [plannedWeekSummary.days])
  const plannedWeekSessionValues = useMemo(
    () => weeklyBars.map((day) => day.total_items),
    [weeklyBars],
  )

  const plannedMonthMinutes = useMemo(() => {
    let total = 0
    let cursor = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    while (cursor <= end) {
      const plannedItems = plannedForDate(cursor)
      for (const item of plannedItems) {
        const duration = Math.max(
          0,
          parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time),
        )
        total += duration
      }
      cursor = addDays(cursor, 1)
    }
    return total
  }, [
    monthRange.start,
    monthRange.end,
    scopedCronogramaItems,
    studyCycle,
    studyDays,
    scheduleEndDate,
    cycleRange,
    activeStudyPlan,
    activeStudyPlanEndDate,
    currentDate,
  ])

  const achievedMonthMinutes = useMemo(() => {
    const start = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    return recordsForSummaryMetrics.reduce((acc, record) => {
      const recordDate = startOfDay(new Date(record.started_at))
      if (recordDate >= start && recordDate <= end) {
        return acc + (record.duration_minutes || 0)
      }
      return acc
    }, 0)
  }, [recordsForSummaryMetrics, monthRange.start, monthRange.end])

  const monthlyGoalMinutes = plannedMonthMinutes
  const plannedTodayQuestions = plannedWeekSummary.planned_today_questions
  const plannedMonthQuestions = useMemo(() => {
    let total = 0
    let cursor = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    while (cursor <= end) {
      const plannedItems = plannedForDate(cursor)
      for (const item of plannedItems) {
        const targetQuestions = Number(item.target_questions ?? 0)
        if (Number.isFinite(targetQuestions) && targetQuestions > 0) {
          total += Math.floor(targetQuestions)
        }
      }
      cursor = addDays(cursor, 1)
    }
    return total
  }, [
    monthRange.start,
    monthRange.end,
    scopedCronogramaItems,
    studyCycle,
    studyDays,
    scheduleEndDate,
    cycleRange,
    activeStudyPlan,
    activeStudyPlanEndDate,
    currentDate,
  ])

  const achievedMonthPercent = monthlyGoalMinutes
    ? Math.min(100, Math.round((achievedMonthMinutes / monthlyGoalMinutes) * 100))
    : 0

  const todayAnchor = useMemo(() => startOfDay(new Date()), [])
  const todayPlannedItems = useMemo(
    () => plannedForDate(new Date()),
    [
      activeStudyPlan,
      activeStudyPlanEndDate,
      currentDate,
      scopedCronogramaItems,
      scheduleEndDate,
      cycleRange,
      studyCycle,
      studyDays,
    ],
  )
  const visibleTodayPlannedItems = useMemo(
    () => todayPlannedItems.slice(0, todayScheduleVisibleCount),
    [todayPlannedItems, todayScheduleVisibleCount],
  )
  const hasMoreTodayPlannedItems = todayScheduleVisibleCount < todayPlannedItems.length

  useEffect(() => {
    setTodayScheduleVisibleCount(TODAY_SCHEDULE_PAGE_SIZE)
  }, [todayPlannedItems.length])

  const todayRecords = useMemo(
    () =>
      recordsForSummaryMetrics.filter((record) =>
        isSameDay(new Date(record.started_at), todayAnchor),
      ),
    [recordsForSummaryMetrics, todayAnchor],
  )
  const todayStudyMinutes = useMemo(
    () => todayRecords.reduce((acc, record) => acc + (record.duration_minutes || 0), 0),
    [todayRecords],
  )
  const todayQuestionsDone = useMemo(
    () =>
      todayRecords.reduce(
        (acc, record) => acc + Math.max(0, Number(record.questions_count ?? 0)),
        0,
      ),
    [todayRecords],
  )
  const weekSequenceDays = useMemo(() => {
    const entries = Array.from({ length: 7 }, (_, offset) => {
      const date = addDays(weekProgressRange.start, offset)
      const dayKey = formatDateInput(date)
      return {
        plannedCount: plannedForDate(date).length,
        records: recordsByDate.get(dayKey) ?? [],
      }
    })

    return countStudySequenceDays(entries)
  }, [plannedForDate, recordsByDate, weekProgressRange.start])
  const monthRecords = useMemo(() => {
    const start = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)
    return recordsForSummaryMetrics.filter((record) => {
      const recordDate = startOfDay(new Date(record.started_at))
      return recordDate >= start && recordDate <= end
    })
  }, [recordsForSummaryMetrics, monthRange.start, monthRange.end])
  const monthSequenceDays = useMemo(() => {
    const entries: Array<{ plannedCount: number; records: CronogramaRecord[] }> = []
    let cursor = startOfDay(monthRange.start)
    const end = startOfDay(monthRange.end)

    while (cursor <= end) {
      const dayKey = formatDateInput(cursor)
      entries.push({
        plannedCount: plannedForDate(cursor).length,
        records: recordsByDate.get(dayKey) ?? [],
      })
      cursor = addDays(cursor, 1)
    }

    return countStudySequenceDays(entries)
  }, [monthRange.start, monthRange.end, plannedForDate, recordsByDate])
  const achievedMonthQuestions = useMemo(
    () =>
      monthRecords.reduce(
        (acc, record) => acc + Math.max(0, Number(record.questions_count ?? 0)),
        0,
      ),
    [monthRecords],
  )
  const monthSubjectsCount = useMemo(() => {
    const subjects = new Set(
      monthRecords
        .map((record) => record.subject?.trim())
        .filter((value): value is string => Boolean(value)),
    )
    return subjects.size
  }, [monthRecords])
  const plannedSubjectsCount = useMemo(() => {
    const subjects = new Set(
      scopedCronogramaItems
        .map((item) => item.subject?.trim())
        .filter((value): value is string => Boolean(value)),
    )
    return subjects.size
  }, [scopedCronogramaItems])
  const activeSubjectsCount = Math.max(monthSubjectsCount, plannedSubjectsCount)
  const plannedTodayMinutes = plannedWeekSummary.planned_today_minutes
  const todayProgressPercent =
    plannedTodayMinutes > 0
      ? Math.min(100, Math.round((todayStudyMinutes / plannedTodayMinutes) * 100))
      : 0
  const todayQuestionsProgressPercent =
    plannedTodayQuestions > 0
      ? Math.min(100, Math.round((todayQuestionsDone / plannedTodayQuestions) * 100))
      : 0
  const remainingTodayMinutes = Math.max(0, plannedTodayMinutes - todayStudyMinutes)
  const remainingWeekMinutes = Math.max(0, plannedWeekMinutes - achievedWeekMinutes)
  const remainingMonthMinutes = Math.max(0, monthlyGoalMinutes - achievedMonthMinutes)
  const remainingTodayQuestions = Math.max(0, plannedTodayQuestions - todayQuestionsDone)
  const remainingWeekQuestions = Math.max(0, plannedWeekQuestions - achievedWeekQuestions)
  const remainingMonthQuestions = Math.max(0, plannedMonthQuestions - achievedMonthQuestions)
  const weekQuestionsProgressPercent = adherenceQuestionsPercent
  const monthQuestionsProgressPercent =
    plannedMonthQuestions > 0
      ? Math.min(100, Math.round((achievedMonthQuestions / plannedMonthQuestions) * 100))
      : 0
  const lastRecordAt = useMemo(() => {
    if (!recordsForSummaryMetrics.length) return null
    return recordsForSummaryMetrics
      .map((record) => new Date(record.started_at))
      .reduce((latest, value) => (value > latest ? value : latest))
  }, [recordsForSummaryMetrics])
  const lastRecordLabel = useMemo(() => {
    if (!lastRecordAt) return "Sem registros ainda."
    return `Atualizado em ${lastRecordAt.toLocaleDateString("pt-BR")} ${lastRecordAt.toLocaleTimeString(
      "pt-BR",
      {
        hour: "2-digit",
        minute: "2-digit",
      },
    )}`
  }, [lastRecordAt])

  const weekOverviewTitle = useMemo(() => {
    const weekStart = startOfWeek(currentDate)
    const weekEnd = endOfWeek(currentDate)
    const startMonth = weekStart.toLocaleDateString("pt-BR", { month: "long" })
    const endMonth = weekEnd.toLocaleDateString("pt-BR", { month: "long" })

    if (startMonth === endMonth) {
      return `${weekStart.getDate()} — ${weekEnd.getDate()} de ${startMonth}`
    }

    return `${weekStart.getDate()} de ${startMonth} — ${weekEnd.getDate()} de ${endMonth}`
  }, [currentDate])

  const weekOverviewMonthLabel = useMemo(() => {
    const weekStart = startOfWeek(currentDate)
    const monthLabel = weekStart.toLocaleDateString("pt-BR", { month: "long" })
    return `${capitalize(monthLabel)} ${weekStart.getFullYear()}`
  }, [currentDate])

  const weekPlannedSessions = useMemo(
    () => plannedWeekSummary.days.reduce((acc, day) => acc + day.total_items, 0),
    [plannedWeekSummary.days],
  )

  const weekStudyProgress = plannedWeekMinutes > 0 ? achievedWeekMinutes / plannedWeekMinutes : 0
  const weekQuestionsProgress =
    plannedWeekQuestions > 0 ? achievedWeekQuestions / plannedWeekQuestions : 0

  const weekStudyDoneLabel = useMemo(
    () => formatCompactHours(achievedWeekMinutes),
    [achievedWeekMinutes],
  )
  const weekPlannedHoursLabel = useMemo(
    () => `${formatCompactHours(plannedWeekMinutes)}h`,
    [plannedWeekMinutes],
  )
  const weekStudyGoalLabel = useMemo(
    () => `/${formatCompactHours(plannedWeekMinutes)}h`,
    [plannedWeekMinutes],
  )
  const weekQuestionsDoneLabel = useMemo(
    () => achievedWeekQuestions.toLocaleString("pt-BR"),
    [achievedWeekQuestions],
  )
  const weekPlannedQuestionsLabel = useMemo(
    () => plannedWeekQuestions.toLocaleString("pt-BR"),
    [plannedWeekQuestions],
  )
  const weekQuestionsGoalLabel = useMemo(
    () => `/${plannedWeekQuestions.toLocaleString("pt-BR")}`,
    [plannedWeekQuestions],
  )

  const weekColumnBuckets = useMemo(
    () =>
      viewMode === "week"
        ? calendarDays.map((date) => {
            const id = formatDateInput(date)
            const plannedItems = plannedForDate(date)
            const dayRecordGroups = recordGroupsByDate.get(id) ?? []
            return {
              id,
              date,
              plannedItems,
              dayRecordGroups,
            }
          })
        : [],
    [viewMode, calendarDays, plannedForDate, recordGroupsByDate],
  )

  const weekColumnDays = useMemo<CronogramaWeekColumnDay[]>(
    () =>
      weekColumnBuckets.map((bucket) => {
        const dayRecords = recordsByDate.get(bucket.id) ?? []
        const matchedRecordIds = new Set<string>()
        for (const plannedItem of bucket.plannedItems) {
          for (const record of getMatchingRecordsForPlannedItem(
            dayRecords,
            bucket.id,
            plannedItem,
          )) {
            matchedRecordIds.add(record.id)
          }
        }
        const unplannedRecordGroups = bucket.dayRecordGroups.filter(
          (group) => !matchedRecordIds.has(group.record.id),
        )

        const items = [
          ...bucket.plannedItems.map((item, index) => {
            const itemKey = getDayPlanItemKey(item)
            const completion = getPlannedItemCompletion(dayRecords, bucket.id, item)
            const normalizedLabel = normalizeSubjectName(item.label)
            const rawSubject = (item.subject ?? extractSubjectFromLabel(item.label)).trim()
            const normalizedSubject = normalizeSubjectName(rawSubject)
            const title = formatConsumedDisplayValue(rawSubject || item.label)
            const normalizedType = normalizeRecordType(item.type, "teoria")
            const subtitleFromLabel =
              normalizedLabel && normalizedLabel !== normalizedSubject
                ? formatConsumedDisplayValue(item.label)
                : ""
            const targetQuestions = Math.max(0, Math.floor(Number(item.target_questions ?? 0)))
            const isQuestionLike =
              normalizedType === "questoes" || normalizedType === "simulado" || targetQuestions > 0
            const shouldHideRepeatedQuestionSubtitle =
              normalizedType === "questoes" || (targetQuestions > 0 && normalizedType !== "simulado")
            const subtitle =
              subtitleFromLabel || (targetQuestions > 0 ? `${targetQuestions} questões` : "")
            const resolvedSubtitle =
              !shouldHideRepeatedQuestionSubtitle && subtitleFromLabel
                ? subtitle
                : targetQuestions > 0
                  ? `${targetQuestions} questoes`
                  : ""
            const shouldHideQuestionDuration = isQuestionLike && item.session_type !== "simulado"
            const itemDuration = Math.max(0, Math.floor(Number(item.duration_minutes ?? 0)))
            const rangeDuration = Math.max(
              0,
              parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time),
            )
            const durationMinutes = itemDuration > 0 ? itemDuration : rangeDuration
            const detail =
              !shouldHideQuestionDuration && durationMinutes > 0
                ? `${durationMinutes}min`
                : undefined
            const color = resolvePlannedItemColor(
              item,
              studyPlanSubjectColors,
              studyPlanSubjectColorsById,
            )

            return {
              id: `${bucket.id}-planned-${item.id}-${index}`,
              sessionId: itemKey,
              title,
              subtitle: resolvedSubtitle || undefined,
              detail,
              color,
              kind: isQuestionLike ? ("questions" as const) : ("study" as const),
              sessionType: item.session_type ?? undefined,
              isBiweekly: item.interval_weeks === 2,
              isCompleted: Boolean(completion?.completed),
            }
          }),
          ...unplannedRecordGroups.map((group, index) => {
            const recordTitle = group.record.title.trim()
            const recordSubject = (group.record.subject ?? "").trim()
            const title = formatConsumedDisplayValue(recordSubject || recordTitle || "Registro")
            const normalizedType = normalizeRecordType(group.record.type, "teoria")
            const subtitle =
              recordSubject &&
              recordTitle &&
              normalizeSubjectName(recordSubject) !== normalizeSubjectName(recordTitle)
                ? formatConsumedDisplayValue(recordTitle)
                : undefined
            const totalQuestions = Math.max(0, Math.floor(Number(group.totalQuestions ?? 0)))
            const isQuestionLike =
              normalizedType === "questoes" || normalizedType === "simulado" || totalQuestions > 0
            const shouldHideRepeatedQuestionSubtitle =
              normalizedType === "questoes" || (totalQuestions > 0 && normalizedType !== "simulado")
            const resolvedSubtitle = shouldHideRepeatedQuestionSubtitle ? undefined : subtitle
            const durationMinutes = Math.max(
              0,
              Math.floor(Number(group.record.duration_minutes ?? 0)),
            )
            const detail =
              totalQuestions > 0
                ? `${totalQuestions} questões`
                : durationMinutes > 0
                  ? `${durationMinutes}min`
                  : undefined
            const color = resolveRecordColor(group.record)
            return {
              id: `${bucket.id}-record-${group.record.id}-${index}`,
              title,
              subtitle: resolvedSubtitle,
              detail,
              color,
              kind: isQuestionLike ? ("questions" as const) : ("study" as const),
              isCompleted: true,
            }
          }),
        ]

        return {
          id: bucket.id,
          weekdayLabel: formatWeekdayLabel(bucket.date),
          dayNumber: bucket.date.getDate(),
          plannedCount: bucket.plannedItems.length,
          totalMinutes: bucket.plannedItems.reduce((acc, item) => {
            const itemDuration = Math.max(0, Math.floor(Number(item.duration_minutes ?? 0)))
            if (itemDuration > 0) return acc + itemDuration
            return (
              acc +
              Math.max(0, parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time))
            )
          }, 0),
          isToday: isSameDay(bucket.date, new Date()),
          isSelected: isDayPlansModalOpen && dayPlansModalDateKey === bucket.id,
          emptyLabel: "Livre",
          items,
        }
      }),
    [
      weekColumnBuckets,
      studyPlanSubjectColors,
      studyPlanSubjectColorsById,
      isDayPlansModalOpen,
      dayPlansModalDateKey,
      resolveRecordColor,
      recordsByDate,
    ],
  )

  const weekColumnBucketById = useMemo(
    () => new Map(weekColumnBuckets.map((bucket) => [bucket.id, bucket])),
    [weekColumnBuckets],
  )

  const dayAnchorDate = useMemo(() => startOfDay(currentDate), [currentDate])
  const dayAnchorDateKey = useMemo(() => formatDateInput(dayAnchorDate), [dayAnchorDate])
  const dayRecords = useMemo(
    () => recordsByDate.get(dayAnchorDateKey) ?? [],
    [recordsByDate, dayAnchorDateKey],
  )
  const dayPlannedItems = useMemo(
    () => (viewMode === "day" ? plannedForDate(dayAnchorDate) : []),
    [viewMode, dayAnchorDate, plannedForDate],
  )

  const dayPlannedCompletionByKey = useMemo(() => {
    const map = new Map<string, PlannedItemCompletion>()
    for (const item of dayPlannedItems) {
      map.set(getDayPlanItemKey(item), getPlannedItemCompletion(dayRecords, dayAnchorDateKey, item))
    }
    return map
  }, [dayPlannedItems, dayRecords, dayAnchorDateKey])

  const dayWeekStripDateById = useMemo(() => {
    const map = new Map<string, Date>()
    const start = startOfWeek(dayAnchorDate)
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(start, offset)
      map.set(formatDateInput(dayDate), dayDate)
    }
    return map
  }, [dayAnchorDate])

  const dayWeekStrip = useMemo<CronogramaDayStripItem[]>(() => {
    const start = startOfWeek(dayAnchorDate)
    const days: CronogramaDayStripItem[] = []
    for (let offset = 0; offset < 7; offset += 1) {
      const dayDate = addDays(start, offset)
      const plannedCount = plannedForDate(dayDate).length
      days.push({
        id: formatDateInput(dayDate),
        weekdayLabel: formatWeekdayLabel(dayDate),
        dayNumber: dayDate.getDate(),
        hasSessions: plannedCount > 0,
        isToday: isSameDay(dayDate, new Date()),
        isSelected: isSameDay(dayDate, dayAnchorDate),
      })
    }
    return days
  }, [dayAnchorDate, plannedForDate])

  const dayPlannedMinutes = useMemo(
    () =>
      dayPlannedItems.reduce((acc, item) => {
        const itemDuration = Math.max(0, Math.floor(Number(item.duration_minutes ?? 0)))
        if (itemDuration > 0) return acc + itemDuration
        const rangeDuration = Math.max(
          0,
          parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time),
        )
        return acc + rangeDuration
      }, 0),
    [dayPlannedItems],
  )

  const dayAchievedMinutes = useMemo(
    () =>
      dayRecords.reduce(
        (acc, record) => acc + Math.max(0, Number(record.duration_minutes ?? 0)),
        0,
      ),
    [dayRecords],
  )

  const daySummaryPercent =
    dayPlannedMinutes > 0
      ? Math.min(100, Math.round((dayAchievedMinutes / dayPlannedMinutes) * 100))
      : 0

  const dayTimelineBaseSessions = useMemo<CronogramaDaySessionItem[]>(
    () =>
      dayPlannedItems.map((item) => {
        const itemKey = getDayPlanItemKey(item)
        const completion = dayPlannedCompletionByKey.get(itemKey)
        const rawSubject = (item.subject ?? extractSubjectFromLabel(item.label)).trim()
        const normalizedSubject = normalizeSubjectName(rawSubject)
        const normalizedLabel = normalizeSubjectName(item.label)
        const subjectLabel = formatConsumedDisplayValue(rawSubject || item.label)
        const title =
          rawSubject && normalizedSubject !== normalizedLabel
            ? formatConsumedDisplayValue(item.label)
            : formatConsumedDisplayValue(rawSubject || item.label)
        const isQuestionLike = isQuestionLikePlannedItem(item)
        const itemDuration = Math.max(0, Math.floor(Number(item.duration_minutes ?? 0)))
        const rangeDuration = Math.max(
          0,
          parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time),
        )
        const durationMinutes = itemDuration > 0 ? itemDuration : rangeDuration
        const detailLabel = `${durationMinutes} min · ${isQuestionLike ? "questões" : "estudo"}`
        const color = resolvePlannedItemColor(
          item,
          studyPlanSubjectColors,
          studyPlanSubjectColorsById,
        )

        return {
          id: itemKey,
          timeLabel: item.start_time || "--:--",
          subjectLabel,
          title,
          detailLabel,
          color,
          isQuestionLike,
          isCompleted: Boolean(completion?.completed),
        }
      }),
    [
      dayPlannedItems,
      dayPlannedCompletionByKey,
      studyPlanSubjectColors,
      studyPlanSubjectColorsById,
    ],
  )

  const dayStartableSessionId = useMemo(() => {
    if (!dayTimelineBaseSessions.length) return null
    const firstPending = dayTimelineBaseSessions.find((session) => !session.isCompleted)
    return firstPending?.id ?? dayTimelineBaseSessions[0]?.id ?? null
  }, [dayTimelineBaseSessions])

  const dayTimelineSessions = useMemo<CronogramaDaySessionItem[]>(
    () =>
      dayTimelineBaseSessions.map((session) => ({
        ...session,
        isStartable: session.id === dayStartableSessionId,
      })),
    [dayTimelineBaseSessions, dayStartableSessionId],
  )

  const dayPlannedItemBySessionId = useMemo(
    () => new Map(dayPlannedItems.map((item) => [getDayPlanItemKey(item), item])),
    [dayPlannedItems],
  )

  const dayDisplayEyebrow = useMemo(
    () => (isSameDay(dayAnchorDate, new Date()) ? "hoje" : formatWeekdayReadable(dayAnchorDate)),
    [dayAnchorDate],
  )

  const dayDisplayLabel = useMemo(() => {
    const weekday = formatWeekdayReadable(dayAnchorDate)
    const month = dayAnchorDate.toLocaleDateString("pt-BR", { month: "long" })
    return `${weekday} · ${month} de ${dayAnchorDate.getFullYear()}`
  }, [dayAnchorDate])

  const daySummarySessionsLabel = useMemo(() => {
    const total = dayPlannedItems.length
    return `${total.toLocaleString("pt-BR")} ${total === 1 ? "sessão planejada" : "sessões planejadas"}`
  }, [dayPlannedItems.length])

  const dayHeadlineLabel = useMemo(() => {
    if (!dayTimelineSessions.length) return "Sem sessões planejadas"
    const nextSession =
      dayTimelineSessions.find((session) => session.id === dayStartableSessionId) ??
      dayTimelineSessions[0]
    return `Próxima agora · ${nextSession.subjectLabel}`
  }, [dayTimelineSessions, dayStartableSessionId])

  const monthStudyProgress = monthlyGoalMinutes > 0 ? achievedMonthMinutes / monthlyGoalMinutes : 0
  const monthQuestionsProgress =
    plannedMonthQuestions > 0 ? achievedMonthQuestions / plannedMonthQuestions : 0
  const monthStudyDoneLabel = useMemo(
    () => formatCompactHours(achievedMonthMinutes),
    [achievedMonthMinutes],
  )
  const monthStudyGoalLabel = useMemo(
    () => `/${formatCompactHours(monthlyGoalMinutes)}h`,
    [monthlyGoalMinutes],
  )
  const monthQuestionsDoneLabel = useMemo(
    () => achievedMonthQuestions.toLocaleString("pt-BR"),
    [achievedMonthQuestions],
  )
  const monthQuestionsGoalLabel = useMemo(
    () => `/${plannedMonthQuestions.toLocaleString("pt-BR")}`,
    [plannedMonthQuestions],
  )

  const monthOverviewTitle = useMemo(() => {
    const monthLabel = currentDate.toLocaleDateString("pt-BR", { month: "long" })
    return `${capitalize(monthLabel)} ${currentDate.getFullYear()}`
  }, [currentDate])

  const desktopPeriodLabel = useMemo(() => {
    if (viewMode === "day") {
      return capitalize(
        dayAnchorDate
          .toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })
          .replace(".", ""),
      )
    }

    if (viewMode === "week") {
      return capitalize(weekOverviewTitle)
    }

    return monthOverviewTitle
  }, [dayAnchorDate, monthOverviewTitle, viewMode, weekOverviewTitle])

  const desktopPeriodPrevLabel =
    viewMode === "day" ? "Dia anterior" : viewMode === "week" ? "Semana anterior" : "Mês anterior"

  const desktopPeriodNextLabel =
    viewMode === "day" ? "Próximo dia" : viewMode === "week" ? "Próxima semana" : "Próximo mês"

  const desktopTodayLabel =
    viewMode === "day"
      ? "Ir para hoje"
      : viewMode === "week"
        ? "Ir para semana atual"
        : "Ir para mês atual"

  const isDesktopPeriodOnToday = useMemo(() => {
    const today = new Date()
    if (viewMode === "day") return isSameDay(dayAnchorDate, today)
    if (viewMode === "week") {
      return isSameDay(startOfWeek(currentDate), startOfWeek(today))
    }
    return (
      currentDate.getFullYear() === today.getFullYear() &&
      currentDate.getMonth() === today.getMonth()
    )
  }, [currentDate, dayAnchorDate, viewMode])

  const handleNavigateDesktopPeriod = (direction: -1 | 1) => {
    setCurrentDate((value) => {
      if (viewMode === "day") return addDays(value, direction)
      if (viewMode === "week") return addDays(value, direction * 7)
      return addMonths(value, direction)
    })
  }

  const handleNavigateDesktopToday = () => {
    setCurrentDate(new Date())
  }

  const monthDaysInCurrentMonth = useMemo(() => endOfMonth(currentDate).getDate(), [currentDate])

  const monthDayDateById = useMemo(
    () => new Map(calendarDays.map((date) => [formatDateInput(date), date])),
    [calendarDays],
  )

  const monthViewDays = useMemo<CronogramaMonthDay[]>(
    () =>
      viewMode === "month"
        ? calendarDays.map((date) => {
            const dayId = formatDateInput(date)
            const plannedItems = plannedForDate(date)
            const dayRecords = recordsByDate.get(dayId) ?? []
            const sessions = plannedItems.map((item, index) => {
              const itemKey = getDayPlanItemKey(item)
              const completion = getPlannedItemCompletion(dayRecords, dayId, item)
              const rawSubject = (item.subject ?? extractSubjectFromLabel(item.label)).trim()
              const normalizedSubject = normalizeSubjectName(rawSubject)
              const normalizedLabel = normalizeSubjectName(item.label)
              const isQuestionLike = isQuestionLikePlannedItem(item)
              const baseLabel =
                rawSubject && normalizedSubject !== normalizedLabel
                  ? rawSubject
                  : (rawSubject || item.label).trim()
              const label = formatConsumedDisplayValue(
                baseLabel
                  .replace(/^Legislação\s+/i, "Leg. ")
                .replace(/\s*-\s*Quiz$/i, "")
              )
              const color = resolvePlannedItemColor(
                item,
                studyPlanSubjectColors,
                studyPlanSubjectColorsById,
              )

              return {
                id: `${dayId}-planned-${item.id}-${index}`,
                sessionId: itemKey,
                label,
                color,
                kind: isQuestionLike ? ("questions" as const) : ("study" as const),
                isCompleted: Boolean(completion?.completed),
              }
            })

            return {
              id: dayId,
              weekdayLabel: formatWeekdayLabel(date),
              dayNumber: date.getDate(),
              isCurrentMonth: date.getMonth() === currentDate.getMonth(),
              isToday: isSameDay(date, new Date()),
              isSelected: isDayPlansModalOpen && dayPlansModalDateKey === dayId,
              sessionCount: plannedItems.length,
              sessions,
            }
          })
        : [],
    [
      viewMode,
      calendarDays,
      currentDate,
      plannedForDate,
      recordsByDate,
      studyPlanSubjectColors,
      studyPlanSubjectColorsById,
      isDayPlansModalOpen,
      dayPlansModalDateKey,
    ],
  )

  const rangePlannedItemBySessionId = useMemo(() => {
    const map = new Map<string, { dateKey: string; item: CronogramaItem }>()
    for (const date of calendarDays) {
      const dateKey = formatDateInput(date)
      for (const item of plannedForDate(date)) {
        map.set(getDayPlanItemKey(item), { dateKey, item })
      }
    }
    return map
  }, [calendarDays, plannedForDate])

  const mobileQuickCompletingSessionId =
    quickCompleteSaving && quickCompleteRequest
      ? getDayPlanItemKey(quickCompleteRequest.item)
      : null

  const monthPlannedSessions = useMemo(
    () =>
      monthViewDays.reduce(
        (total, day) => (day.isCurrentMonth ? total + day.sessionCount : total),
        0,
      ),
    [monthViewDays],
  )

  const handleSelectStudyPlan = (planId: string | null) => {
    const nextPlanId = (planId ?? "").trim() || null
    const currentPlanId = selectedStudyPlanOptionId.trim() || null
    if (nextPlanId === currentPlanId) return
    const nextStudyPlan = nextPlanId
      ? (studyPlans.find((entry) => entry.id === nextPlanId) ?? null)
      : null
    setPlanLoading(true)
    setRecordsLoading(true)
    setRecordsInitialized(false)
    setRecords([])
    setSelectedStudyPlanId(nextPlanId)
    if (nextStudyPlan) {
      setSelectedCareerId(nextStudyPlan.career_id ?? null)
      setSelectedContestId(nextStudyPlan.contest_id ?? null)
      setSelectedSubjectId(null)
    }
  }

  const handleOpenContestSwitchModal = () => {
    setContestSwitchSearch("")
    setContestSwitchPlans(studyPlans)
    setContestSwitchSelectingPlanId(null)
    setIsContestSwitchModalOpen(true)
  }

  const handleCloseContestSwitchModal = () => {
    if (contestSwitchSelectingPlanId) return
    setIsContestSwitchModalOpen(false)
    setContestSwitchSearch("")
    setContestSwitchSelectingPlanId(null)
  }

  const handleSwitchContestPlanSelect = (planId: string) => {
    const normalizedPlanId = normalizeOptionalId(planId)
    if (!normalizedPlanId) return
    if (contestSwitchSelectingPlanId) return
    if (normalizedPlanId === normalizeOptionalId(selectedStudyPlanOptionId)) {
      handleCloseContestSwitchModal()
      return
    }
    setContestSwitchSelectingPlanId(normalizedPlanId)
    setIsContestSwitchModalOpen(false)
    setContestSwitchSearch("")
    handleSelectStudyPlan(normalizedPlanId)
  }

  const handleQuickAddStudyPlan = () => {
    // Atalho: abre direto na criacao, sem passar pela lista.
    handleStartStudyPlanCreation()
    setIsStudyPlanModalOpen(true)
    setConfirmDeleteStudyPlan(null)
  }

  const handleCreatePlanningFromContestSwitch = () => {
    handleCloseContestSwitchModal()
    handleQuickAddStudyPlan()
  }

  const handleCloseStudyPlanModal = () => {
    if (deletingStudyPlanId) return
    setIsStudyPlanModalOpen(false)
    setStudyPlanView("list")
    setEditingStudyPlanId(null)
    setConfirmDeleteStudyPlan(null)
  }

  const handleRequestDeleteStudyPlan = (planId: string) => {
    if (deletingStudyPlanId) return
    const planEntry = studyPlans.find((planItem) => planItem.id === planId)
    if (!planEntry) return
    setConfirmDeleteStudyPlan(planEntry)
  }

  const handleConfirmDeleteStudyPlan = async () => {
    if (deletingStudyPlanId) return
    const planEntry = confirmDeleteStudyPlan
    if (!planEntry) return
    const planId = planEntry.id
    const studyPlansSnapshot = studyPlans
    const remainingBlueprintsAfterDelete = studyPlansSnapshot.filter((entry) => entry.id !== planId)
    setDeletingStudyPlanId(planId)
    try {
      await deleteStudyPlan(planId)
      setStudyPlans((prev) => prev.filter((planItem) => planItem.id !== planId))
      setPlans((prev) => prev.filter((planItem) => planItem.id !== planId))
      if (selectedStudyPlanId === planId) {
        setSelectedStudyPlanId(null)
      }
      if (remainingBlueprintsAfterDelete.length === 0) {
        applyPlanResponse(EMPTY_CRONOGRAMA_RESPONSE)
        setRecords([])
        setRecordsInitialized(true)
        setRecordsLoading(false)
      }
      setConfirmDeleteStudyPlan(null)
      setStudyPlansInitialized(true)
      setEditingStudyPlanId(null)
      resetStudyPlanWizard()
      setStudyPlanView("list")
      await Promise.all([loadPlansList(), loadStudyPlans({ silent: true })])
      toast.success("Planejamento excluído.")
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setStudyPlans((prev) => prev.filter((planItem) => planItem.id !== planId))
        if (selectedStudyPlanId === planId) {
          setSelectedStudyPlanId(null)
        }
        setConfirmDeleteStudyPlan(null)
        await Promise.all([loadPlansList(), loadStudyPlans({ silent: true })])
        toast.success("Planejamento já estava excluído. Lista atualizada.")
      } else {
        await loadStudyPlans({ silent: true })
        toast.error(getErrorMessage(error, "Não foi possível excluir o planejamento."))
      }
    } finally {
      setDeletingStudyPlanId(null)
    }
  }

  useEffect(() => {
    if (!isRecordOpen) return
    if (recordContext?.subjectName) return
    if (!selectedSubjectName) return
    setRecordSubject(selectedSubjectName)
  }, [isRecordOpen, selectedSubjectName, recordContext?.subjectName])

  useEffect(() => {
    if (!isRecordOpen) return
    if (recordContext?.subjectName) return
    if (!selectedSubjectName) return
    if (recordTitle.trim()) return
    setRecordTitle(selectedSubjectName)
  }, [isRecordOpen, recordTitle, selectedSubjectName, recordContext?.subjectName])

  useEffect(() => {
    if (!isRecordOpen) return
    if (!recordContext) return
    const needsCareer =
      Boolean(recordContext.careerId) &&
      (!recordContext.careerName || !recordContext.careerImageUrl)
    const needsContest =
      Boolean(recordContext.contestId) &&
      (!recordContext.contestName || !recordContext.contestImageUrl)
    if (!needsCareer && !needsContest) return

    let cancelled = false
    const loadContext = async () => {
      setRecordContextLoading(true)
      let next = { ...recordContext }
      try {
        if (needsCareer && recordContext.careerId) {
          const response = await fetchCareers(undefined, { cache: "no-store" })
          const list = Array.isArray(response.careers) ? response.careers : []
          const match = list.find((career) => career.id === recordContext.careerId)
          if (match) {
            next = {
              ...next,
              careerName: match.name ?? next.careerName,
              careerImageUrl:
                resolveImageUrl(match.image_url ?? match.imageUrl) || next.careerImageUrl,
            }
          }
        }
        if (needsContest && recordContext.contestId && recordContext.careerId) {
          const response = await fetchPublicContests(
            { career_id: recordContext.careerId },
            { cache: "no-store" },
          )
          const list = response.data ?? response.contests ?? []
          const match = list.find((contest) => contest.id === recordContext.contestId)
          if (match) {
            next = {
              ...next,
              contestName: match.nome ?? match.title ?? next.contestName,
              contestImageUrl:
                resolveImageUrl(match.image_url ?? match.imageUrl) || next.contestImageUrl,
            }
          }
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(getErrorMessage(error, "Não foi possível carregar os dados do estudo."))
        }
      } finally {
        if (!cancelled) {
          setRecordContext(next)
          setRecordContextLoading(false)
        }
      }
    }
    void loadContext()
    return () => {
      cancelled = true
    }
  }, [isRecordOpen, recordContext])

  useEffect(() => {
    if (isConfigOpen && !configOpenRef.current) {
      captureConfigSnapshot()
      setIsConfigStepVisible(true)
      setPendingConfigStep(null)
    }
    configOpenRef.current = isConfigOpen
  }, [isConfigOpen])

  useEffect(() => {
    if (configWasOpenRef.current && !isConfigOpen) {
      const preferences = getStoredUserPreferences()
      const autoFiltersEnabled = preferences.autoFiltersEnabled !== false
      if (!autoFiltersEnabled) {
        setSelectedCareerId(null)
        setSelectedContestId(null)
        setSelectedSubjectId(null)
        setCareerSearch("")
        setContestSearch("")
        setSubjectSearch("")
        setPreferredCareerId(null)
        setPreferredContestId(null)
        setAutoJumpEnabled(false)
        setCurrentConfigStep(1)
        setIsConfigStepVisible(true)
      }
    }
    configWasOpenRef.current = isConfigOpen
  }, [isConfigOpen])

  useEffect(() => {
    if (!isConfigOpen) return
    if (!autoJumpEnabled) return
    if (!selectedCareerId || !selectedContestId) return
    if (selectedSubjectId) return
    if (currentConfigStep === 3) return
    goToConfigStep(3)
  }, [
    autoJumpEnabled,
    currentConfigStep,
    isConfigOpen,
    selectedCareerId,
    selectedContestId,
    selectedSubjectId,
  ])

  useEffect(() => {
    if (currentConfigStep === 2 && !hasCareerSelection) {
      setCurrentConfigStep(1)
      return
    }
    if (currentConfigStep >= 3 && !hasContestSelection) {
      setCurrentConfigStep(hasCareerSelection ? 2 : 1)
    }
  }, [currentConfigStep, hasCareerSelection, hasContestSelection])

  useEffect(() => {
    if (!isConfigOpen) return
    if (currentConfigStep !== 4) return
    if (!selectedSubjectName) return
    setDraft((prev) => {
      if (prev.subject.trim()) return prev
      return { ...prev, subject: selectedSubjectName }
    })
  }, [currentConfigStep, isConfigOpen, selectedSubjectName])

  useEffect(() => {
    if (!isConfigOpen || !isCreatingPlan || !autoJumpEnabled) return
    const desiredStep: ConfigStep = selectedSubjectId
      ? 4
      : selectedContestId
        ? 3
        : selectedCareerId
          ? 2
          : 1
    if (desiredStep <= currentConfigStep) return
    setCurrentConfigStep(desiredStep)
    setIsConfigStepVisible(true)
  }, [
    isConfigOpen,
    isCreatingPlan,
    autoJumpEnabled,
    selectedCareerId,
    selectedContestId,
    selectedSubjectId,
    currentConfigStep,
  ])

  useEffect(() => {
    return () => {
      if (configStepTransitionRef.current) {
        window.clearTimeout(configStepTransitionRef.current)
      }
    }
  }, [])

  const clearPlanError = (field: string) => {
    setPlanFormErrors((prev) => {
      if (!(field in prev)) return prev
      const { [field]: _removed, ...rest } = prev
      return rest
    })
  }

  const handleDraftChange = (key: keyof ItemDraft, value: ItemDraft[keyof ItemDraft]) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const resetDraft = () => {
    setDraft(emptyDraft)
  }

  const persistStudyPlanSubjectColor = async (
    planId: string,
    subjectId: string,
    nextColor: string,
    previousColor: string,
  ) => {
    const normalizedNextColor = normalizeHexColor(nextColor)
    const normalizedPreviousColor = normalizeHexColor(previousColor)
    if (!normalizedNextColor) return
    if (normalizedNextColor === normalizedPreviousColor) return

    const planEntry = studyPlansRef.current.find((entry) => entry.id === planId)
    if (!planEntry) return

    const payload = buildStudyPlanColorUpdatePayload(
      applySubjectColorToStudyPlan(planEntry, subjectId, normalizedNextColor),
    )
    if (payload.build_mode === "automatic" && !payload.auto_config) {
      setStudyPlans((prev) =>
        applySubjectColorToStudyPlans(
          prev,
          planId,
          subjectId,
          normalizedPreviousColor ?? nextColor,
        ),
      )
      toast.error("Não foi possível atualizar a cor desta matéria no momento.")
      return
    }

    setSubjectColorSavingKey(`${planId}:${subjectId}`)
    try {
      const response = await saveStudyPlan(payload)
      const persistedPlan = response?.data ? normalizeStudyPlanSubjectPalette(response.data) : null
      if (persistedPlan) {
        setStudyPlans((prev) => {
          if (!prev.some((entry) => entry.id === persistedPlan.id)) {
            return [persistedPlan, ...prev]
          }
          return prev.map((entry) => (entry.id === persistedPlan.id ? persistedPlan : entry))
        })
      }
    } catch (error) {
      setStudyPlans((prev) =>
        applySubjectColorToStudyPlans(
          prev,
          planId,
          subjectId,
          normalizedPreviousColor ?? nextColor,
        ),
      )
      toast.error(getErrorMessage(error, "Não foi possível atualizar a cor da matéria."))
    } finally {
      setSubjectColorSavingKey((current) => (current === `${planId}:${subjectId}` ? null : current))
    }
  }

  const commitSubjectColorPicker = () => {
    subjectColorPickerTriggerRef.current = null
    setSubjectColorPicker((current) => {
      if (!current) return null
      const normalizedInitial = normalizeHexColor(current.initialColor)
      const normalizedCurrent = normalizeHexColor(current.currentColor)
      if (normalizedCurrent && normalizedInitial !== normalizedCurrent) {
        void persistStudyPlanSubjectColor(
          current.planId,
          current.subjectId,
          normalizedCurrent,
          normalizedInitial ?? current.initialColor,
        )
      }
      return null
    })
  }

  const handleSubjectColorChange = (planId: string, subjectId: string, nextColor: string) => {
    const normalizedColor = normalizeHexColor(nextColor)
    if (!normalizedColor) return
    setStudyPlans((prev) => applySubjectColorToStudyPlans(prev, planId, subjectId, normalizedColor))
    setSubjectColorPicker((current) =>
      current ? { ...current, currentColor: normalizedColor } : current,
    )
  }

  const handleOpenSubjectColorPicker = (
    event: ReactMouseEvent<HTMLButtonElement>,
    payload: {
      itemKey: string
      planId: string
      subjectId: string
      subjectName: string
      color: string
    },
  ) => {
    event.preventDefault()
    event.stopPropagation()

    subjectColorPickerTriggerRef.current = event.currentTarget
    const normalizedColor = normalizeHexColor(payload.color) ?? PLAN_COLOR_VALUES[0]

    setSubjectColorPicker((current) => {
      if (
        current &&
        current.itemKey === payload.itemKey &&
        current.subjectId === payload.subjectId
      ) {
        const normalizedInitial = normalizeHexColor(current.initialColor)
        const normalizedCurrent = normalizeHexColor(current.currentColor)
        if (normalizedCurrent && normalizedCurrent !== normalizedInitial) {
          void persistStudyPlanSubjectColor(
            current.planId,
            current.subjectId,
            normalizedCurrent,
            normalizedInitial ?? current.initialColor,
          )
        }
        return null
      }

      if (current) {
        const normalizedInitial = normalizeHexColor(current.initialColor)
        const normalizedCurrent = normalizeHexColor(current.currentColor)
        if (normalizedCurrent && normalizedCurrent !== normalizedInitial) {
          void persistStudyPlanSubjectColor(
            current.planId,
            current.subjectId,
            normalizedCurrent,
            normalizedInitial ?? current.initialColor,
          )
        }
      }

      return {
        itemKey: payload.itemKey,
        planId: payload.planId,
        subjectId: payload.subjectId,
        subjectName: payload.subjectName,
        initialColor: normalizedColor,
        currentColor: normalizedColor,
      }
    })
  }

  useEffect(() => {
    if (!subjectColorPicker) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (subjectColorPickerPopoverRef.current?.contains(target)) return
      if (subjectColorPickerTriggerRef.current?.contains(target)) return
      commitSubjectColorPicker()
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      commitSubjectColorPicker()
    }

    document.addEventListener("pointerdown", handlePointerDown)
    window.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      window.removeEventListener("keydown", handleEscape)
    }
  }, [subjectColorPicker, commitSubjectColorPicker])

  const handleOpenRecordModal = (date: Date, item: CronogramaItem) => {
    const resolvedCareerId =
      item.career_id ?? activeStudyPlan?.career_id ?? selectedCareerId ?? plan?.career_id ?? null
    const resolvedContestId =
      item.contest_id ??
      activeStudyPlan?.contest_id ??
      selectedContestId ??
      plan?.contest_id ??
      null
    const resolvedSubjectId = item.subject_id ?? null
    const careerFromCatalog = resolvedCareerId
      ? careers.find((career) => career.id === resolvedCareerId)
      : null
    const contestFromCatalog = resolvedContestId
      ? contests.find((contest) => contest.id === resolvedContestId)
      : null
    const resolvedCareerImage = resolveImageUrl(
      item.career_image_url ??
        activeStudyPlan?.career_image_url ??
        careerFromCatalog?.imageUrl ??
        selectedCareerImage ??
        plan?.career_image_url,
    )
    const resolvedContestImage = resolveImageUrl(
      item.contest_image_url ??
        activeStudyPlan?.contest_image_url ??
        contestFromCatalog?.imageUrl ??
        selectedContestImage ??
        plan?.contest_image_url,
    )
    const resolvedCareerName =
      item.career_name ??
      activeStudyPlan?.career_name ??
      careerFromCatalog?.name ??
      selectedCareerName ??
      plan?.career_name ??
      null
    const resolvedContestName =
      item.contest_name ??
      activeStudyPlan?.contest_name ??
      contestFromCatalog?.name ??
      selectedContestName ??
      plan?.contest_name ??
      null
    const resolvedSubjectName = item.subject ?? selectedSubjectName ?? null

    const nextDate = formatDateInput(date)
    // If the planning item has no time window (e.g. question goals), keep a safe default.
    const nextStart = item.start_time || "07:30"
    const nextEnd = item.end_time || "09:00"
    const nextType = normalizeRecordType(item.type)
    const nextTitle = item.label
    const nextSubject = item.subject ?? ""
    const nextTarget = item.target_questions ? String(item.target_questions) : ""
    const nextQuestions = "0"
    const nextNotes = ""
    const nextContext: RecordContext = {
      careerId: resolvedCareerId,
      contestId: resolvedContestId,
      subjectId: resolvedSubjectId,
      careerName: resolvedCareerName,
      contestName: resolvedContestName,
      subjectName: resolvedSubjectName,
      careerImageUrl: resolvedCareerImage ?? null,
      contestImageUrl: resolvedContestImage ?? null,
    }

    setRecordDate(nextDate)
    setRecordStart(nextStart)
    setRecordEnd(nextEnd)
    setRecordType(nextType)
    setRecordTitle(nextTitle)
    setRecordSubject(nextSubject)
    setRecordTarget(nextTarget)
    setRecordQuestions(nextQuestions)
    setRecordNotes(nextNotes)
    setRecordContext(nextContext)
    setRecordContextLoading(false)
    setEditingRecordId(null)
    setRecordPlannedContext({ dateKey: nextDate, item })
    recordSeedRef.current = {
      date: nextDate,
      start: nextStart,
      end: nextEnd,
      type: nextType,
      title: nextTitle,
      subject: nextSubject,
      target: nextTarget,
      questions: nextQuestions,
      notes: nextNotes,
      context: nextContext,
    }
    setRecordSeedKey(`${nextType}|${nextSubject}|${nextTitle}`)
    setIsRecordOpen(true)
  }

  useEffect(() => {
    const seed = quickRecordSeedRef.current
    if (!seed) return
    if (!plan && !activeStudyPlan) return
    const seedDate = seed.date ? new Date(`${seed.date}T00:00:00`) : new Date()
    handleOpenRecordModal(seedDate, seed.item)
    quickRecordSeedRef.current = null
  }, [plan, activeStudyPlan])

  const resetRecordForm = () => {
    const seed = recordSeedRef.current
    if (!seed) return
    setRecordDate(seed.date)
    setRecordStart(seed.start)
    setRecordEnd(seed.end)
    setRecordType(normalizeRecordType(seed.type))
    setRecordTitle(seed.title)
    setRecordSubject(seed.subject)
    setRecordTarget(seed.target)
    setRecordQuestions(seed.questions)
    setRecordNotes(seed.notes)
    setRecordContext(seed.context)
    setRecordContextLoading(false)
  }

  const handleEditRecord = (record: CronogramaRecord) => {
    const start = new Date(record.started_at)
    const end = new Date(record.ended_at)
    setRecordDate(formatDateInput(start))
    setRecordStart(formatTime(start))
    setRecordEnd(formatTime(end))
    setRecordType(normalizeRecordType(record.type))
    setRecordTitle(record.title)
    setRecordSubject(record.subject ?? "")
    setRecordQuestions(record.questions_count != null ? String(record.questions_count) : "")
    setRecordNotes(record.notes ?? "")
    setEditingRecordId(record.id)
  }

  const handleCancelEditRecord = () => {
    setEditingRecordId(null)
    resetRecordForm()
  }

  const handleDeleteRecord = (record: CronogramaRecord) => {
    if (recordDeletingId) return
    setConfirmDeleteRecord(record)
  }

  const handleConfirmDeleteRecord = async () => {
    if (!confirmDeleteRecord) return
    if (recordDeletingId) return
    setRecordDeletingId(confirmDeleteRecord.id)
    try {
      await deleteCronogramaRecord(confirmDeleteRecord.id)
      setRecords((prev) => prev.filter((entry) => entry.id !== confirmDeleteRecord.id))
      if (editingRecordId === confirmDeleteRecord.id) {
        setEditingRecordId(null)
        resetRecordForm()
      }
      setConfirmDeleteRecord(null)
      toast.success("Registro removido.")
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível remover o registro."))
    } finally {
      setRecordDeletingId(null)
    }
  }

  useEffect(() => {
    if (isRecordOpen) return
    setEditingRecordId(null)
    setRecordPlannedContext(null)
    recordSeedRef.current = null
    setRecordSeedKey("")
    setConfirmDeleteRecord(null)
  }, [isRecordOpen])

  const handleOpenDayPlansModal = (
    date: Date,
    dayItems: CronogramaItem[],
    dayRecordGroups: CronogramaRecordGroup[] = [],
  ) => {
    commitSubjectColorPicker()
    subjectColorPickerTriggerRef.current = null
    setDayPlansModalDate(date)
    setDayPlansModalItems(dayItems)
    setDayPlansModalRecordGroups(dayRecordGroups)
    setIsDayPlansModalOpen(true)
  }

  const handleCloseDayPlansModal = () => {
    commitSubjectColorPicker()
    subjectColorPickerTriggerRef.current = null
    setIsDayPlansModalOpen(false)
    setDayPlansModalDate(null)
    setDayPlansModalItems([])
    setDayPlansModalRecordGroups([])
    setIsQuickCompleteModalOpen(false)
    setQuickCompleteRequest(null)
  }

  const handleSelectCareer = (careerId: string) => {
    setAutoJumpEnabled(false)
    setPreferredCareerId(null)
    setPreferredContestId(null)
    setContests([])
    setSubjects([])
    setSelectedCareerId(careerId)
    setSelectedContestId(null)
    setSelectedSubjectId(null)
    setContestSearch("")
    setSubjectSearch("")
    goToConfigStep(2)
  }

  const handleSelectContest = (contestId: string) => {
    setAutoJumpEnabled(false)
    setSubjects([])
    setSelectedContestId(contestId)
    setSelectedSubjectId(null)
    setSubjectSearch("")
    goToConfigStep(3)
  }

  const handleSelectSubject = (subjectId: string, subjectName?: string) => {
    setSelectedSubjectId(subjectId)
    if (subjectName) {
      setDraft((prev) => ({ ...prev, subject: subjectName }))
    }
    goToConfigStep(4)
  }

  const handleSelectPlan = async (planId: string): Promise<CronogramaResponse | undefined> => {
    if (!planId) return
    if (plan?.id === planId) {
      setIsPlanPickerOpen(false)
      return
    }
    setErrorMessage(null)
    try {
      const response = await activateCronogramaPlan(planId, { is_active: true })
      applyPlanResponse(response)
      setIsPlanPickerOpen(false)
      void loadPlansList()
      return response
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível carregar o cronograma."))
    }
  }

  const handleDeletePlan = async (planId: string) => {
    if (!planId) return
    if (!window.confirm("Deseja realmente excluir este cronograma e seus registros?")) return
    setDeletingPlanId(planId)
    try {
      const response = await deleteCronogramaPlan(planId, { plan_id: planId })
      applyPlanResponse(response)
      setIsPlanPickerOpen(false)
      setIsPlannerFlipped(false)
      void loadPlansList()
      toast.success("Cronograma removido.")
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível remover o cronograma."))
    } finally {
      setDeletingPlanId(null)
    }
  }

  const handleCloseConfig = (options?: { restore?: boolean }) => {
    const shouldRestore = options?.restore !== false
    setPendingConfigStep(null)
    setIsConfigStepVisible(true)
    if (shouldRestore) {
      restoreConfigSnapshot()
    }
    configSnapshotRef.current = null
    isCreatingPlanRef.current = false
    setIsConfigOpen(false)
    setIsCreatingPlan(false)
    setPlanFormErrors({})
    resetDraft()
  }

  const handleSaveCronograma = async () => {
    const resolvedTimezone = timezone.trim() || "America/Sao_Paulo"
    const resolvedCycleDays = studyDays.length ? studyDays : [1, 2, 3, 4, 5]
    const planResult = planSchema.safeParse({
      name: planName,
      timezone: resolvedTimezone,
      cycle: studyCycle,
      cycle_days: resolvedCycleDays,
      color: planColor,
    })
    if (!planResult.success) {
      setPlanFormErrors(mapZodErrors(planResult.error.issues))
      toast.error("Corrija os campos destacados.")
      return
    }
    setPlanFormErrors({})
    const shouldIncludeDraft =
      draft.label.trim() || draft.subject.trim() || draft.target_questions.trim()
    const itemsBase = isCreatingPlan ? [] : items
    const payloadItems = buildPayloadItems(itemsBase)
    if (shouldIncludeDraft) {
      const result = routineSchema.safeParse(draft)
      if (!result.success) {
        toast.error(result.error.issues[0]?.message ?? "Confira os campos da rotina.")
        return
      }
      const data = result.data
      payloadItems.push({
        id: undefined,
        day_of_week: data.day_of_week,
        start_time: data.start_time,
        end_time: data.end_time,
        label: data.label,
        type: data.type,
        subject: data.subject,
        target_questions: Math.floor(Number(data.target_questions)),
        is_optional: data.is_optional,
      })
    }
    const payload = {
      name: planResult.data.name.trim(),
      timezone: planResult.data.timezone.trim(),
      cycle: planResult.data.cycle,
      cycle_days: planResult.data.cycle_days,
      color: planResult.data.color,
      career_id: selectedCareerId ?? undefined,
      contest_id: selectedContestId ?? undefined,
      subject_id: selectedSubjectId ?? undefined,
      items: payloadItems,
    }

    setIsSaving(true)
    try {
      const response = isCreatingPlan
        ? await createCronograma(payload)
        : await updateCronograma(payload, plan?.id)
      applyPlanResponse(response)
      resetDraft()
      handleCloseConfig({ restore: false })
      void loadPlansList()
      toast.success("Cronograma salvo.")
    } catch (error) {
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        const message = error.message || "Confira os campos e tente novamente."
        if (message.toLowerCase().includes("cor")) {
          setPlanFormErrors((prev) => ({ ...prev, color: message }))
        }
        toast.error(message)
      } else {
        toast.error(getErrorMessage(error, "Não foi possível salvar o cronograma."))
      }
    } finally {
      setIsSaving(false)
    }
  }

  const ensureActiveRecordPlanId = async () => {
    let recordPlanId =
      normalizeOptionalId(recordsPlanId) ??
      normalizeOptionalId(selectedStudyPlanId) ??
      normalizeOptionalId(plan?.id)
    if (recordPlanId) return recordPlanId

    const contextContestId =
      normalizeOptionalId(activeStudyPlan?.contest_id) ??
      normalizeOptionalId(selectedContestId) ??
      normalizeOptionalId(plan?.contest_id) ??
      null
    const contextCareerId =
      normalizeOptionalId(activeStudyPlan?.career_id) ??
      normalizeOptionalId(selectedCareerId) ??
      normalizeOptionalId(plan?.career_id) ??
      null

    const exactContextPlan = plans.find(
      (entry) =>
        normalizeOptionalId(entry.contest_id) === contextContestId &&
        normalizeOptionalId(entry.career_id) === contextCareerId,
    )
    if (exactContextPlan?.id) return exactContextPlan.id

    if (contextContestId) {
      const contestPlan = plans.find(
        (entry) => normalizeOptionalId(entry.contest_id) === contextContestId,
      )
      if (contestPlan?.id) return contestPlan.id
    }

    if (contextCareerId) {
      const careerPlan = plans.find(
        (entry) => normalizeOptionalId(entry.career_id) === contextCareerId,
      )
      if (careerPlan?.id) return careerPlan.id
    }

    const activePlanId = plans.find((entry) => entry.is_active)?.id ?? null
    if (activePlanId) return activePlanId

    recordPlanId = plans[0]?.id ?? null
    if (recordPlanId) return recordPlanId

    const response = await createCronograma({
      name: activeStudyPlan?.name ?? planName,
      timezone,
      weekly_goal_minutes: weeklyGoalMinutes || undefined,
      cycle: studyCycle,
      cycle_days: studyDays.length ? studyDays : undefined,
      color: planColor,
      career_id: activeStudyPlan?.career_id ?? selectedCareerId ?? undefined,
      contest_id: activeStudyPlan?.contest_id ?? selectedContestId ?? undefined,
    })
    applyPlanResponse(response)
    recordPlanId = response.plan?.id ?? null
    return recordPlanId
  }

  const runQuickComplete = async (request: QuickCompleteRequest) => {
    if (quickCompleteSaving) return
    const { item, dateKey } = request
    const completion = getPlannedItemCompletion(recordsByDate.get(dateKey) ?? [], dateKey, item)
    if (completion.completed) {
      setQuickCompleteRequest(null)
      setIsQuickCompleteModalOpen(false)
      toast.message("Essa meta já foi concluída.")
      return
    }

    const normalizedRecordType = normalizeRecordType(item.type, "livre", true)
    const isQuestionRecord = normalizedRecordType === "questoes"
    const fallbackStart = "07:30"
    const fallbackEnd = "09:00"
    const preferredStart = item.start_time || fallbackStart
    const preferredEnd = item.end_time || fallbackEnd
    let startedAt = new Date(`${dateKey}T${preferredStart}:00`)
    let endedAt = new Date(`${dateKey}T${preferredEnd}:00`)
    if (
      !Number.isFinite(startedAt.getTime()) ||
      !Number.isFinite(endedAt.getTime()) ||
      endedAt <= startedAt
    ) {
      startedAt = new Date(`${dateKey}T${fallbackStart}:00`)
      endedAt = new Date(`${dateKey}T${fallbackEnd}:00`)
    }
    if (isQuestionRecord) {
      if (!Number.isFinite(startedAt.getTime())) {
        startedAt = new Date(`${dateKey}T${fallbackStart}:00`)
      }
      endedAt = new Date(startedAt.getTime())
    }

    const shouldTrackQuestions = item.type === "questoes" || completion.targetQuestions !== null
    const remainingQuestions =
      completion.targetQuestions !== null
        ? completion.remainingQuestions
        : Number(item.target_questions ?? 0)
    if (shouldTrackQuestions && (!Number.isFinite(remainingQuestions) || remainingQuestions <= 0)) {
      setQuickCompleteRequest(null)
      setIsQuickCompleteModalOpen(false)
      toast.error("Não foi possível calcular a quantidade da meta.")
      return
    }

    const payload = {
      title: item.label.trim(),
      type: normalizedRecordType,
      subject: item.subject?.trim() || selectedSubjectName || undefined,
      questions_count: shouldTrackQuestions ? Math.floor(remainingQuestions) : undefined,
      started_at: startedAt.toISOString(),
      ended_at: endedAt.toISOString(),
      notes: "Meta completa registrada via conclusão rápida.",
    }

    setQuickCompleteSaving(true)
    try {
      const recordPlanId = await ensureActiveRecordPlanId()
      if (!recordPlanId) {
        toast.error("Cronograma não encontrado.")
        return
      }

      const response = await createCronogramaRecord({ ...payload, plan_id: recordPlanId })
      setRecords((prev) => {
        if (startedAt >= recordsRange.from && startedAt < recordsRange.to) {
          return [...prev, response].sort((a, b) => a.started_at.localeCompare(b.started_at))
        }
        return prev
      })
      setQuickCompleteRequest(null)
      setIsQuickCompleteModalOpen(false)
      toast.success("Meta concluída e registrada.")
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível registrar a meta completa."))
    } finally {
      setQuickCompleteSaving(false)
    }
  }

  const handleQuickCompleteSession = (dateKey: string, item: CronogramaItem) => {
    if (quickCompleteSaving) return
    const request = { dateKey, item }
    setQuickCompleteRequest(request)
    setIsQuickCompleteModalOpen(false)
    void runQuickComplete(request)
  }

  const handleNavigateDayPlansModal = (offset: -1 | 1) => {
    if (!dayPlansModalDate) return
    const nextDate = startOfDay(addDays(dayPlansModalDate, offset))
    const nextDateKey = formatDateInput(nextDate)
    setCurrentDate(nextDate)
    handleOpenDayPlansModal(
      nextDate,
      plannedForDate(nextDate),
      recordGroupsByDate.get(nextDateKey) ?? [],
    )
  }

  const handleRequestQuickCompleteAll = async () => {
    if (!dayPlansModalDateKey || quickCompleteSaving) return
    const pendingItems = dayPlansModalItems.filter((item) => {
      const completion = dayPlanCompletionByKey.get(getDayPlanItemKey(item))
      return !completion?.completed
    })
    if (!pendingItems.length) {
      toast.message("Todas as metas desse dia já foram concluídas.")
      return
    }

    const firstPending = pendingItems[0]
    setQuickCompleteRequest({ dateKey: dayPlansModalDateKey, item: firstPending })
    setIsQuickCompleteModalOpen(true)
  }

  const handleConfirmQuickComplete = async () => {
    if (!quickCompleteRequest || quickCompleteSaving) return
    setIsQuickCompleteModalOpen(false)
    await runQuickComplete(quickCompleteRequest)
    return
    /*
    const { item, dateKey } = quickCompleteRequest
    const itemKey = getDayPlanItemKey(item)
    const completion =
      dayPlanCompletionByKey.get(itemKey) ??
      getPlannedItemCompletion(recordsByDate.get(dateKey) ?? [], dateKey, item)
    if (completion.completed) {
      setQuickCompleteRequest(null)
      toast.message("Essa meta já foi concluída.")
      return
    }

    const normalizedRecordType = normalizeRecordType(item.type, "livre", true)
    const isQuestionRecord = normalizedRecordType === "questoes"
    const fallbackStart = "07:30"
    const fallbackEnd = "09:00"
    const preferredStart = item.start_time || fallbackStart
    const preferredEnd = item.end_time || fallbackEnd
    let startedAt = new Date(`${dateKey}T${preferredStart}:00`)
    let endedAt = new Date(`${dateKey}T${preferredEnd}:00`)
    if (
      !Number.isFinite(startedAt.getTime()) ||
      !Number.isFinite(endedAt.getTime()) ||
      endedAt <= startedAt
    ) {
      startedAt = new Date(`${dateKey}T${fallbackStart}:00`)
      endedAt = new Date(`${dateKey}T${fallbackEnd}:00`)
    }
    if (isQuestionRecord) {
      if (!Number.isFinite(startedAt.getTime())) {
        startedAt = new Date(`${dateKey}T${fallbackStart}:00`)
      }
      endedAt = new Date(startedAt.getTime())
    }

    const shouldTrackQuestions = item.type === "questoes" || completion.targetQuestions !== null
    const remainingQuestions =
      completion.targetQuestions !== null
        ? completion.remainingQuestions
        : Number(item.target_questions ?? 0)
    if (shouldTrackQuestions && (!Number.isFinite(remainingQuestions) || remainingQuestions <= 0)) {
      toast.error("Não foi possível calcular a quantidade da meta.")
      return
    }

    const payload = {
      title: item.label.trim(),
      type: normalizedRecordType,
      subject: item.subject?.trim() || selectedSubjectName || undefined,
      questions_count: shouldTrackQuestions ? Math.floor(remainingQuestions) : undefined,
      started_at: startedAt.toISOString(),
      ended_at: endedAt.toISOString(),
      notes: "Meta completa registrada via atalho.",
    }

    setQuickCompleteSaving(true)
    try {
      const recordPlanId = await ensureActiveRecordPlanId()
      if (!recordPlanId) {
        toast.error("Cronograma não encontrado.")
        return
      }

      const response = await createCronogramaRecord({ ...payload, plan_id: recordPlanId })
      setRecords((prev) => {
        if (startedAt >= recordsRange.from && startedAt < recordsRange.to) {
          return [...prev, response].sort((a, b) => a.started_at.localeCompare(b.started_at))
        }
        return prev
      })
      setQuickCompleteRequest(null)
      toast.success("Meta concluída e registrada.")
    } catch (error) {
      toast.error(getErrorMessage(error, "Não foi possível registrar a meta completa."))
    } finally {
      setQuickCompleteSaving(false)
    }
    */
  }

  const handleSaveRecord = async () => {
    if (recordSaving) return
    if (!editingRecordId && recordLaunchCompleted) {
      toast.message("Essa meta já foi concluída.")
      return
    }
    if (!recordTitle.trim()) {
      toast.error("Informe o título do estudo.")
      return
    }
    if (!recordDate) {
      toast.error("Informe a data.")
      return
    }
    const normalizedRecordType = normalizeRecordType(recordType, "teoria")
    const isQuestionRecord = normalizedRecordType === "questoes"
    let startedAt = new Date(`${recordDate}T${recordStart}:00`)
    let endedAt = new Date(`${recordDate}T${recordEnd}:00`)
    if (isQuestionRecord) {
      if (!Number.isFinite(startedAt.getTime())) {
        toast.error("Data inválida.")
        return
      }
      endedAt = new Date(startedAt.getTime())
    } else {
      if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime())) {
        toast.error("Horário inválido.")
        return
      }
      if (endedAt <= startedAt) {
        toast.error("Horário final deve ser maior que o inicial.")
        return
      }
    }
    const trimmedQuestions = recordQuestions.trim()
    const parsedQuestions = trimmedQuestions ? Number(trimmedQuestions) : 0
    const requiresQuantity = Boolean(recordTarget) || recordType === "questoes"
    if (requiresQuantity && (!Number.isFinite(parsedQuestions) || parsedQuestions <= 0)) {
      toast.error("Informe a quantidade realizada.")
      return
    }

    setRecordSaving(true)
    try {
      const trimmedSubject = recordSubject.trim()
      const subjectForPayload = editingRecordId
        ? trimmedSubject || undefined
        : trimmedSubject || selectedSubjectName || undefined
      const payload = {
        title: recordTitle.trim(),
        type: normalizedRecordType,
        subject: subjectForPayload,
        questions_count:
          trimmedQuestions && Number.isFinite(parsedQuestions) && parsedQuestions > 0
            ? Math.floor(parsedQuestions)
            : undefined,
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        notes: recordNotes.trim() ? recordNotes.trim() : undefined,
      }

      if (editingRecordId) {
        const response = await updateCronogramaRecord(editingRecordId, payload)
        setRecords((prev) =>
          prev
            .map((entry) => (entry.id === response.id ? response : entry))
            .sort((a, b) => a.started_at.localeCompare(b.started_at)),
        )
        setEditingRecordId(null)
        resetRecordForm()
        toast.success("Registro atualizado.")
        return
      }

      const recordPlanId = await ensureActiveRecordPlanId()
      if (!recordPlanId) {
        toast.error("Cronograma não encontrado.")
        return
      }

      const response = await createCronogramaRecord({ ...payload, plan_id: recordPlanId })
      setRecords((prev) => {
        if (startedAt >= recordsRange.from && startedAt < recordsRange.to) {
          return [...prev, response].sort((a, b) => a.started_at.localeCompare(b.started_at))
        }
        return prev
      })
      setRecordTitle("")
      setRecordNotes("")
      setRecordQuestions("")
      setRecordTarget("")
      setIsRecordOpen(false)
      toast.success("Estudo registrado.")
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          editingRecordId
            ? "Não foi possível atualizar o registro."
            : "Não foi possível registrar o estudo.",
        ),
      )
    } finally {
      setRecordSaving(false)
    }
  }

  const availableWeekDays = useMemo(() => {
    if (studyCycle !== "daily") return WEEK_DAYS
    if (studyDays.length === 0) return WEEK_DAYS
    return WEEK_DAYS.filter((day) => studyDays.includes(day.value))
  }, [studyCycle, studyDays])

  const hasAnyPlanningData = Boolean(activeStudyPlan || studyPlans.length)
  const isInitialPlannerValidationPending =
    !errorMessage && (!planInitialized || !studyPlansInitialized)
  const shouldShowMainCreatePlanningState =
    !errorMessage &&
    planInitialized &&
    studyPlansInitialized &&
    !planLoading &&
    !studyPlansLoading &&
    !isCreatingPlan &&
    !hasAnyPlanningData
  const handleWizardRailStepSelect = (step: StudyPlanWizardStep) => {
    if (wizardNavigationLocked) return
    if (step === wizardStep) return
    const hasContestSelection = Boolean(wizardSelectedContestId)
    const hasSubjectSelection = wizardSelectedSubjectIds.length > 0
    const hasPlanModeSelection = Boolean(wizardPlanMode)
    const canNavigate =
      step === 2
        ? true
        : step === 3
          ? hasContestSelection
          : step === 4
            ? hasContestSelection && hasSubjectSelection
            : step === 5
              ? hasContestSelection &&
                hasSubjectSelection &&
                hasPlanModeSelection &&
                wizardPlanMode === "automatic"
              : step === 6
                ? hasContestSelection &&
                  hasSubjectSelection &&
                  hasPlanModeSelection &&
                  (wizardPlanMode === "manual" || wizardAvailabilityReady)
                : false
    if (!canNavigate) return
    setWizardStep(step)
  }

  return (
    <div className="w-full px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-6">
        {errorMessage ? (
          <Card>
            <CardContent className="p-6 text-sm text-rose-600">{errorMessage}</CardContent>
          </Card>
        ) : null}

        {isInitialPlannerValidationPending ? (
          <section className="rounded-[20px] border border-border bg-surface px-6 py-10 sm:px-8 sm:py-12">
            <div className="mx-auto max-w-3xl animate-pulse space-y-4">
              <div className="h-3 w-32 rounded bg-[color:var(--ds-surface-2)]" />
              <div className="h-8 w-2/3 rounded bg-[color:var(--ds-surface-2)]" />
              <div className="h-5 w-1/2 rounded bg-[color:var(--ds-surface-2)]" />
              <div className="mt-6 h-12 w-56 rounded-full bg-[color:var(--ds-surface-2)]" />
            </div>
          </section>
        ) : shouldShowMainCreatePlanningState ? (
          <section className="relative overflow-hidden rounded-[20px] border border-[rgba(122,77,255,0.2)] px-6 py-12 sm:px-8 sm:py-14">
            <div className="relative mx-auto flex max-w-2xl flex-col items-center text-center">
              <h2 className="font-display text-h3 text-text">
                {PLANNER_EMPTY_COPY.mainNoPlanTitle}
              </h2>
              <p className="mt-3 max-w-xl text-ui text-muted">
                {PLANNER_EMPTY_COPY.mainNoPlanDescription}
              </p>

              <Button
                type="button"
                className="mt-6 h-12 rounded-full px-8 text-body font-semibold shadow-[0_16px_32px_rgba(92,71,255,0.35)]"
                onClick={handleQuickAddStudyPlan}
              >
                <Plus className="h-4 w-4" />
                {PLANNER_EMPTY_COPY.createPlanActionLabel}
              </Button>
            </div>
          </section>
        ) : shouldShowContestSwitchPageLoader ? (
          <section className="flex min-h-[60vh] items-center justify-center px-6 py-12 sm:px-8 sm:py-16">
            <Loader2 className="h-8 w-8 animate-spin text-brand-blue" />
          </section>
        ) : (
          <div className="space-y-6">
            {shouldShowContestCardInfoLoader ? (
              <div className="space-y-2 xl:flex xl:flex-row xl:items-center xl:justify-between xl:space-y-0 xl:gap-3">
                <div className="flex items-center gap-2">
                  <div className="h-12 flex-1 animate-pulse rounded-full bg-[color:var(--ds-surface-2)] xl:flex-none xl:max-w-[420px]" />
                  <div className="h-9 w-9 animate-pulse rounded-full bg-[color:var(--ds-surface-2)]" />
                  <div className="h-9 w-9 animate-pulse rounded-full bg-[color:var(--ds-surface-2)]" />
                </div>
                <div className="h-11 w-full animate-pulse rounded-[9px] bg-[color:var(--ds-surface-2)] xl:hidden" />
                <div className="hidden xl:block h-11 w-[460px] animate-pulse rounded-full bg-[color:var(--ds-surface-2)]" />
              </div>
            ) : (
              <div
                className="rounded-[12px] px-2 py-2 xl:px-4 xl:py-3"
                style={{
                  background: "var(--bg-secondary)",
                  backdropFilter: "saturate(180%) blur(20px)",
                  WebkitBackdropFilter: "saturate(180%) blur(20px)",
                }}
              >
                {/* Row 1: plan selector + action icons */}
                <div className="flex min-w-0 items-center gap-1.5 xl:gap-2">
                  <button
                    type="button"
                    onClick={handleOpenContestSwitchModal}
                    className={cn(
                      "group flex min-w-0 flex-1 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left transition xl:gap-3 xl:py-1.5 xl:pl-1.5 xl:pr-4",
                      "bg-[var(--bg-elevated)] shadow-[var(--shadow-1)]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30",
                      "xl:flex-none xl:max-w-[420px]",
                    )}
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--fill-quaternary)] text-[11px] font-semibold uppercase text-[var(--label-secondary)] xl:h-9 xl:w-9 xl:text-xs">
                      {canRenderPlannerTopbarContestImage ? (
                        <img
                          src={plannerTopbarContestImageSrc}
                          alt={plannerTopbarTitle}
                          className="h-full w-full object-cover"
                          loading="lazy"
                          onError={() => markContestImageAsBroken(plannerTopbarContestImageSrc)}
                        />
                      ) : (
                        contestCardInitials
                      )}
                    </span>
                    <span className="min-w-0 flex-1" style={{ lineHeight: 1.15 }}>
                      <span
                        className="block truncate text-text"
                        style={{ fontSize: 13, fontWeight: 600, letterSpacing: -0.1 }}
                      >
                        {plannerTopbarTitle}
                      </span>
                      <span
                        className="block truncate text-muted"
                        style={{ fontSize: 11, marginTop: 1 }}
                      >
                        {plannerTopbarSubtitle}
                      </span>
                    </span>
                    <ChevronDown className="h-[13px] w-[13px] shrink-0 text-muted transition group-hover:text-text xl:h-[14px] xl:w-[14px]" />
                  </button>

                  {/* Desktop spacer */}
                  <div className="hidden xl:flex xl:flex-1 xl:items-center xl:justify-end xl:pr-3">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleNavigateDesktopToday}
                        disabled={isDesktopPeriodOnToday}
                        className="inline-flex h-10 items-center justify-center rounded-full px-4 text-[13px] font-semibold text-[var(--label-secondary)] shadow-[var(--shadow-1)] transition hover:text-text disabled:cursor-default disabled:opacity-45"
                        style={{ background: "var(--bg-elevated)" }}
                        aria-label={desktopTodayLabel}
                        title={desktopTodayLabel}
                      >
                        Hoje
                      </button>
                      <div
                        className="inline-flex items-center rounded-full px-1.5 py-1 shadow-[var(--shadow-1)]"
                        style={{ background: "var(--bg-elevated)" }}
                      >
                        <button
                          type="button"
                          onClick={() => handleNavigateDesktopPeriod(-1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--label-secondary)] transition hover:bg-[var(--fill-quaternary)] hover:text-text"
                          aria-label={desktopPeriodPrevLabel}
                          title={desktopPeriodPrevLabel}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="min-w-[170px] max-w-[240px] px-2 text-center text-[13px] font-medium text-text">
                          {desktopPeriodLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleNavigateDesktopPeriod(1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--label-secondary)] transition hover:bg-[var(--fill-quaternary)] hover:text-text"
                          aria-label={desktopPeriodNextLabel}
                          title={desktopPeriodNextLabel}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Desktop-only segmented control (inside row 1) */}
                  <div
                    className="hidden xl:inline-flex items-center rounded-[9px]"
                    style={{ background: "var(--fill-quaternary)", padding: 6, gap: 2 }}
                  >
                    {[
                      { value: "day", label: "Dia" },
                      { value: "week", label: "Semana" },
                      { value: "month", label: "Mês" },
                    ].map((view) => (
                      <button
                        key={view.value}
                        type="button"
                        onClick={() => setViewMode(view.value as "day" | "week" | "month")}
                        className={cn(
                          "rounded-[8px] px-4 py-2 text-[14px] transition",
                          viewMode === view.value
                            ? "bg-[color:var(--bg-elevated)] font-semibold text-text shadow-[var(--shadow-1)]"
                            : "font-medium text-[var(--label)] hover:text-text",
                        )}
                      >
                        {view.label}
                      </button>
                    ))}
                  </div>

                  {/* Stats icon — always visible */}
                  <button
                    type="button"
                    onClick={() => setIsPlannerFlipped((current) => !current)}
                    className={cn(
                      "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition",
                      "bg-transparent text-[var(--label-secondary)]",
                      isPlannerFlipped && "bg-[rgba(79,107,255,0.1)] text-brand-blue",
                    )}
                    aria-label="Desempenho"
                    title="Desempenho"
                  >
                    <BarChart3 className="h-4 w-4" />
                  </button>

                  {/* Search — desktop only */}
                  {/*
                  Search - desktop only
                  <button
                    type="button"
                    className="hidden xl:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-transparent text-[var(--label-secondary)] transition hover:bg-[var(--fill-quaternary)]"
                    aria-label="Buscar"
                    title="Buscar"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                  */}

                  {/* + button: circle on mobile, pill with label on desktop */}
                  <button
                    type="button"
                    className={cn(
                      "inline-flex shrink-0 items-center justify-center rounded-full text-white transition",
                      "h-9 w-9 xl:h-auto xl:w-auto xl:gap-1.5 xl:px-5 xl:py-2.5 xl:text-[14px] xl:font-semibold",
                      "shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.06)]",
                    )}
                    style={{ background: "var(--accent)" }}
                    onClick={handleQuickAddStudyPlan}
                  >
                    <Plus className="h-[15px] w-[15px] shrink-0" />
                    <span className="hidden xl:inline">Novo</span>
                  </button>
                </div>

                {/* Row 2: mobile-only segmented control (full width, equal tabs) */}
                <div className="mt-1.5 xl:hidden">
                  <div
                    className="flex items-center rounded-[8px]"
                    style={{ background: "var(--fill-quaternary)", padding: 4, gap: 2 }}
                  >
                    {[
                      { value: "day", label: "Dia" },
                      { value: "week", label: "Semana" },
                      { value: "month", label: "Mês" },
                    ].map((view) => (
                      <button
                        key={view.value}
                        type="button"
                        onClick={() => setViewMode(view.value as "day" | "week" | "month")}
                        className={cn(
                          "flex-1 rounded-[6px] py-1.5 text-center text-[13px] transition",
                          viewMode === view.value
                            ? "bg-[color:var(--bg-elevated)] font-semibold text-text shadow-[var(--shadow-1)]"
                            : "font-medium text-[var(--label)] hover:text-text",
                        )}
                      >
                        {view.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="relative">
              <div className="relative min-h-[560px] md:min-h-[620px]">
                {shouldShowMobileViewLoader ? (
                  <div className="absolute inset-0 z-20 bg-surface sm:hidden">
                    <CronogramaMobileViewLoader className="min-h-full" />
                  </div>
                ) : null}
                <div
                  className={cn(
                    "transition-opacity duration-300",
                    isPlannerFlipped
                      ? "pointer-events-none opacity-0 absolute inset-0"
                      : "opacity-100",
                  )}
                >
                  {viewMode === "week" ? (
                    <CronogramaWeekOverview
                      className="mt-4 hidden sm:block"
                      title={weekOverviewTitle}
                      monthLabel={weekOverviewMonthLabel}
                      plannedSessions={weekPlannedSessions}
                      studyDoneLabel={weekStudyDoneLabel}
                      studyGoalLabel={weekStudyGoalLabel}
                      studyProgress={weekStudyProgress}
                      questionsDoneLabel={weekQuestionsDoneLabel}
                      questionsGoalLabel={weekQuestionsGoalLabel}
                      questionsProgress={weekQuestionsProgress}
                      streakDays={weekSequenceDays}
                    />
                  ) : null}

                  <div className={cn(viewMode === "week" ? "mt-5" : "mt-4")}>
                    {viewMode === "week" ? (
                      shouldShowRangeSkeletons ? (
                        <div
                          aria-busy="true"
                          aria-label="Carregando grade semanal"
                          className="overflow-hidden rounded-2xl border border-border bg-surface p-2 sm:p-3"
                        >
                          <div className="overflow-x-auto [scrollbar-width:thin]">
                            <div className="grid min-w-[1200px] grid-cols-7 gap-3">
                              {Array.from({ length: 7 }).map((_, index) => (
                                <div
                                  key={`week-column-skeleton-${index}`}
                                  className="min-h-[560px] overflow-hidden rounded-[20px] border border-border bg-surface p-3"
                                >
                                  <div className="h-full w-full animate-pulse rounded-2xl bg-[color:var(--ds-surface-2)]" />
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <CronogramaWeekColumns
                          days={weekColumnDays}
                          studyTotalLabel={weekPlannedHoursLabel}
                          questionsTotalLabel={weekPlannedQuestionsLabel}
                          streakDays={weekSequenceDays}
                          onNavigatePrev={() => setCurrentDate((d) => addDays(d, -7))}
                          onNavigateNext={() => setCurrentDate((d) => addDays(d, 7))}
                          onGoToday={handleNavigateDesktopToday}
                          isOnCurrentWeek={isDesktopPeriodOnToday}
                          onSelectDay={(dayId) => {
                            const bucket = weekColumnBucketById.get(dayId)
                            if (!bucket) return
                            handleOpenDayPlansModal(
                              bucket.date,
                              bucket.plannedItems,
                              bucket.dayRecordGroups,
                            )
                          }}
                          completingSessionId={mobileQuickCompletingSessionId}
                          onQuickCompleteSession={(sessionId) => {
                            const entry = rangePlannedItemBySessionId.get(sessionId)
                            if (!entry) return
                            handleQuickCompleteSession(entry.dateKey, entry.item)
                          }}
                        />
                      )
                    ) : viewMode === "day" ? (
                      shouldShowCalendarSkeletons ? (
                        <div
                          aria-busy="true"
                          aria-label="Carregando visão diária"
                          className="overflow-hidden rounded-2xl border border-border bg-surface"
                        >
                          <div className="grid gap-3 p-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:p-6">
                            <div className="min-h-[420px] overflow-hidden rounded-2xl border border-border bg-surface p-3">
                              <div className="h-full w-full animate-pulse rounded-xl bg-[color:var(--ds-surface-2)]" />
                            </div>
                            <div className="min-h-[420px] overflow-hidden rounded-2xl border border-border bg-surface p-3">
                              <div className="h-full w-full animate-pulse rounded-xl bg-[color:var(--ds-surface-2)]" />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <CronogramaDayView
                          date={dayAnchorDate}
                          dayEyebrow={dayDisplayEyebrow}
                          dayNumber={dayAnchorDate.getDate()}
                          dayLabel={dayDisplayLabel}
                          weekStrip={dayWeekStrip}
                          summaryPercent={daySummaryPercent}
                          summaryTotalLabel={formatMinutes(dayPlannedMinutes)}
                          summarySessionsLabel={daySummarySessionsLabel}
                          monthStudyDoneLabel={monthStudyDoneLabel}
                          monthStudyGoalLabel={monthStudyGoalLabel}
                          monthStudyProgress={monthStudyProgress}
                          monthQuestionsDoneLabel={monthQuestionsDoneLabel}
                          monthQuestionsGoalLabel={monthQuestionsGoalLabel}
                          monthQuestionsProgress={monthQuestionsProgress}
                          streakDays={monthSequenceDays}
                          headlineLabel={dayHeadlineLabel}
                          sessions={dayTimelineSessions}
                          sessionsLoading={shouldShowDaySessionsSpinner}
                          onSelectStripDay={(dayId) => {
                            const nextDate = dayWeekStripDateById.get(dayId)
                            if (!nextDate) return
                            setCurrentDate(nextDate)
                          }}
                          onNavigatePrev={() => setCurrentDate((d) => addDays(d, -1))}
                          onNavigateNext={() => setCurrentDate((d) => addDays(d, 1))}
                          onGoToday={handleNavigateDesktopToday}
                          isOnToday={isDesktopPeriodOnToday}
                          onEditDay={() =>
                            handleOpenDayPlansModal(
                              dayAnchorDate,
                              dayPlannedItems,
                              recordGroupsByDate.get(dayAnchorDateKey) ?? [],
                            )
                          }
                          onOpenSession={(sessionId) => {
                            const item = dayPlannedItemBySessionId.get(sessionId)
                            if (!item) return
                            handleOpenRecordModal(dayAnchorDate, item)
                          }}
                          completingSessionId={
                            quickCompleteSaving && quickCompleteRequest
                              ? getDayPlanItemKey(quickCompleteRequest.item)
                              : null
                          }
                          onQuickCompleteSession={(sessionId) => {
                            const item = dayPlannedItemBySessionId.get(sessionId)
                            if (!item) return
                            handleQuickCompleteSession(dayAnchorDateKey, item)
                          }}
                        />
                      )
                    ) : shouldShowRangeSkeletons ? (
                      <CronogramaMonthViewSkeleton daySlots={Math.max(35, calendarDays.length)} />
                    ) : (
                      <CronogramaMonthView
                        title={monthOverviewTitle}
                        plannedSessions={monthPlannedSessions}
                        daysInMonth={monthDaysInCurrentMonth}
                        studyDoneLabel={monthStudyDoneLabel}
                        studyGoalLabel={monthStudyGoalLabel}
                        studyProgress={monthStudyProgress}
                        questionsDoneLabel={monthQuestionsDoneLabel}
                        questionsGoalLabel={monthQuestionsGoalLabel}
                        questionsProgress={monthQuestionsProgress}
                        streakDays={monthSequenceDays}
                        days={monthViewDays}
                        onSelectDay={(dayId) => {
                          const nextDate = monthDayDateById.get(dayId)
                          if (!nextDate) return
                          const plannedItems = plannedForDate(nextDate)
                          const dayRecordGroups = recordGroupsByDate.get(dayId) ?? []
                          handleOpenDayPlansModal(nextDate, plannedItems, dayRecordGroups)
                        }}
                        onNavigatePrev={() => setCurrentDate((d) => addMonths(d, -1))}
                        onNavigateNext={() => setCurrentDate((d) => addMonths(d, 1))}
                        onGoToday={handleNavigateDesktopToday}
                        isOnCurrentMonth={isDesktopPeriodOnToday}
                        completingSessionId={mobileQuickCompletingSessionId}
                        onQuickCompleteSession={(sessionId) => {
                          const entry = rangePlannedItemBySessionId.get(sessionId)
                          if (!entry) return
                          handleQuickCompleteSession(entry.dateKey, entry.item)
                        }}
                      />
                    )}
                  </div>
                </div>
                <div
                  className={cn(
                    "transition-opacity duration-300 overflow-y-auto",
                    isPlannerFlipped
                      ? "opacity-100"
                      : "pointer-events-none opacity-0 absolute inset-0",
                  )}
                >
                  <div className="space-y-6 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                          Visão geral
                        </div>
                        <div className="text-lg font-semibold text-text">Resumo do cronograma</div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(BACK_BUTTON_CLASSNAME, "gap-2")}
                        onClick={() => setIsPlannerFlipped(false)}
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Voltar ao calendário
                      </Button>
                    </div>
                    <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
                      <div className="h-1 bg-brand-gradient" />
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-display text-h5 text-text flex items-center gap-2">
                            <i className="fas fa-bolt text-brand-blue" aria-hidden="true" />{" "}
                            Panorama do cronograma
                          </h2>
                          <span className="text-small text-muted">{lastRecordLabel}</span>
                        </div>

                        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
                              <i className="fas fa-calendar" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Planejado hoje
                              </div>
                              <div className="text-xl font-bold text-text">
                                {formatMinutes(plannedTodayMinutes)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {formatQuestions(plannedTodayQuestions)}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(16,185,129,0.14)] text-emerald-600 flex items-center justify-center">
                              <i className="fas fa-check-circle" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Realizado hoje
                              </div>
                              <div className="text-xl font-bold text-text">
                                {formatMinutes(todayStudyMinutes)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {formatQuestions(todayQuestionsDone)}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
                              <i className="fas fa-chart-bar" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Planejado na semana
                              </div>
                              <div className="text-xl font-bold text-text">
                                {formatMinutes(plannedWeekMinutes)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {formatQuestions(plannedWeekQuestions)}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
                              <i className="fas fa-clock" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Realizado na semana
                              </div>
                              <div className="text-xl font-bold text-text">
                                {formatMinutes(achievedWeekMinutes)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {formatQuestions(achievedWeekQuestions)}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(122,77,255,0.14)] text-[color:var(--brand-purple)] flex items-center justify-center">
                              <i className="fas fa-link" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Aderência ao plano
                              </div>
                              <div className="text-xl font-bold text-text">{adherencePercent}%</div>
                              <div className="text-[11px] text-muted">
                                {formatMinutes(achievedWeekMinutes)} de{" "}
                                {formatMinutes(plannedWeekMinutes)}
                              </div>
                              <div className="text-[11px] text-muted">
                                {achievedWeekQuestions} de {plannedWeekQuestions} questões (
                                {adherenceQuestionsPercent}%)
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[rgba(245,158,11,0.14)] text-amber-500 flex items-center justify-center">
                              <i className="fas fa-fire" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                Consistência
                              </div>
                              <div className="text-xl font-bold text-text">
                                {consistencyPercent}%
                              </div>
                              <div className="text-[11px] text-muted">
                                {achievedDayCount}/{plannedDayCount} dias com estudo
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="text-xs text-muted">
                              <span className="font-semibold text-text">Planejado na semana</span>
                            </div>
                            <div className="mt-3">
                              <MiniBars
                                values={plannedWeekSessionValues}
                                activeIndex={weeklyActiveIndex}
                                className="h-16"
                              />
                              <div className="mt-2 grid grid-cols-7 text-[10px] text-muted">
                                {weeklyBars.map((day) => (
                                  <span
                                    key={`planned-label-${day.day_of_week}`}
                                    className="text-center"
                                  >
                                    {day.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-center justify-between text-xs text-muted">
                              <span className="font-semibold text-text">Realizado na semana</span>
                              <span>
                                {formatMinutes(achievedWeekMinutes)} +{" "}
                                {formatQuestions(achievedWeekQuestions)}
                              </span>
                            </div>
                            <div className="mt-3">
                              <MiniBars
                                values={achievedWeekValues}
                                activeIndex={weeklyActiveIndex}
                                className="h-16"
                                barClassName="bg-emerald-500"
                                activeClassName="bg-emerald-500"
                              />
                              <div className="mt-2 grid grid-cols-7 text-[10px] text-muted">
                                {weeklyBars.map((day) => (
                                  <span
                                    key={`achieved-label-${day.day_of_week}`}
                                    className="text-center"
                                  >
                                    {day.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-xs text-muted">
                              <span className="font-semibold text-text">Aderência ao plano</span>
                              <span>{adherencePercent}%</span>
                            </div>
                            <div className="mt-4 flex items-center justify-between">
                              <div className="text-[11px] text-muted">
                                {formatMinutes(achievedWeekMinutes)} de{" "}
                                {formatMinutes(plannedWeekMinutes)}
                                <div>
                                  {achievedWeekQuestions} de {plannedWeekQuestions} questões
                                </div>
                                <div className="text-[10px] text-muted">Semana atual</div>
                              </div>
                              <MiniDonut percent={adherencePercent} className="h-16 w-16" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>

                    <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
                      <div className="h-1 bg-brand-gradient" />
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-display text-h5 text-text flex items-center gap-2">
                            <i className="fas fa-bullseye text-brand-blue" aria-hidden="true" />{" "}
                            Metas e ritmo
                          </h2>
                        </div>

                        <div className="mt-5 grid gap-3 lg:grid-cols-3">
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-center justify-between text-xs font-semibold text-muted">
                              <span>Meta do dia</span>
                              <span className="text-text">
                                {formatMinutes(plannedTodayMinutes)} +{" "}
                                {formatQuestions(plannedTodayQuestions)}
                              </span>
                            </div>
                            {plannedTodayMinutes > 0 ? (
                              <>
                                <Progress className="mt-2" value={todayProgressPercent} />
                                <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                                  <span>Concluído {formatMinutes(todayStudyMinutes)}</span>
                                  <span>Faltam {formatMinutes(remainingTodayMinutes)}</span>
                                </div>
                                {plannedTodayQuestions > 0 ? (
                                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                                    <span>Concluído {formatQuestions(todayQuestionsDone)}</span>
                                    <span>
                                      Faltam {formatQuestions(remainingTodayQuestions)} (
                                      {todayQuestionsProgressPercent}%)
                                    </span>
                                  </div>
                                ) : (
                                  <PlannerEmptyState
                                    variant="compact"
                                    title={PLANNER_EMPTY_COPY.compactNoRecords}
                                    description="Sem meta de questoes para hoje."
                                    className="mt-1"
                                  />
                                )}
                              </>
                            ) : (
                              <PlannerEmptyState
                                variant="compact"
                                title={PLANNER_EMPTY_COPY.metaDayNoPlan}
                                className="mt-2"
                              />
                            )}
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-center justify-between text-xs font-semibold text-muted">
                              <span>Meta semanal</span>
                              <span className="text-text">
                                {formatMinutes(plannedWeekMinutes)} +{" "}
                                {formatQuestions(plannedWeekQuestions)}
                              </span>
                            </div>
                            {plannedWeekMinutes > 0 ? (
                              <>
                                <Progress className="mt-2" value={achievedPercent} />
                                <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                                  <span>Concluído {formatMinutes(achievedWeekMinutes)}</span>
                                  <span>Faltam {formatMinutes(remainingWeekMinutes)}</span>
                                </div>
                                {plannedWeekQuestions > 0 ? (
                                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                                    <span>Concluído {formatQuestions(achievedWeekQuestions)}</span>
                                    <span>
                                      Faltam {formatQuestions(remainingWeekQuestions)} (
                                      {weekQuestionsProgressPercent}%)
                                    </span>
                                  </div>
                                ) : (
                                  <PlannerEmptyState
                                    variant="compact"
                                    title={PLANNER_EMPTY_COPY.compactNoRecords}
                                    description="Sem meta de questões na semana."
                                    className="mt-1"
                                  />
                                )}
                              </>
                            ) : (
                              <PlannerEmptyState
                                variant="compact"
                                title={PLANNER_EMPTY_COPY.metaWeekNoPlan}
                                className="mt-2"
                              />
                            )}
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-center justify-between text-xs font-semibold text-muted">
                              <span>Meta do mês</span>
                              <span className="text-text">
                                {formatMinutes(monthlyGoalMinutes)} +{" "}
                                {formatQuestions(plannedMonthQuestions)}
                              </span>
                            </div>
                            {monthlyGoalMinutes > 0 ? (
                              <>
                                <Progress className="mt-2" value={achievedMonthPercent} />
                                <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                                  <span>Concluído {formatMinutes(achievedMonthMinutes)}</span>
                                  <span>Faltam {formatMinutes(remainingMonthMinutes)}</span>
                                </div>
                                {plannedMonthQuestions > 0 ? (
                                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                                    <span>Concluído {formatQuestions(achievedMonthQuestions)}</span>
                                    <span>
                                      Faltam {formatQuestions(remainingMonthQuestions)} (
                                      {monthQuestionsProgressPercent}%)
                                    </span>
                                  </div>
                                ) : (
                                  <PlannerEmptyState
                                    variant="compact"
                                    title={PLANNER_EMPTY_COPY.compactNoRecords}
                                    description="Sem meta de questões no mês."
                                    className="mt-1"
                                  />
                                )}
                              </>
                            ) : (
                              <PlannerEmptyState
                                variant="compact"
                                title={PLANNER_EMPTY_COPY.metaMonthNoPlan}
                                className="mt-2"
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </section>

                    <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
                      <div className="h-1 bg-brand-gradient" />
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-display text-h5 text-text flex items-center gap-2">
                            <i className="fas fa-chart-bar text-brand-blue" aria-hidden="true" />{" "}
                            Planejado x realizado
                          </h2>
                          <span className="text-small text-muted">Semana atual</span>
                        </div>

                        <div className="mt-5 grid gap-3">
                          {weeklyBars.map((day) => {
                            const achieved = achievedBars.find(
                              (item) => item.day_of_week === day.day_of_week,
                            ) ?? {
                              total_minutes: 0,
                              total_questions: 0,
                              percent: 0,
                            }
                            return (
                              <div
                                key={`week-bar-${day.day_of_week}`}
                                className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3"
                              >
                                <div className="flex items-center justify-between text-xs text-muted">
                                  <span className="font-semibold text-text">{day.label}</span>
                                  <span>
                                    Planejado {formatMinutes(day.total_minutes)} - Realizado{" "}
                                    {formatMinutes(achieved.total_minutes)}
                                  </span>
                                </div>
                                <div className="mt-1 text-[11px] text-muted">
                                  Questões: planejado {formatQuestions(day.total_questions ?? 0)} -
                                  realizado {formatQuestions(achieved.total_questions ?? 0)}
                                </div>
                                <div className="mt-2 space-y-2">
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                                    <div
                                      className="h-full bg-brand-gradient"
                                      style={{ width: `${day.percent}%` }}
                                    />
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                                    <div
                                      className="h-full bg-emerald-500"
                                      style={{ width: `${achieved.percent}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </section>

                    <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
                      <div className="h-1 bg-brand-gradient" />
                      <div className="p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h2 className="font-display text-h5 text-text flex items-center gap-2">
                            <i className="fas fa-calendar-day text-brand-blue" aria-hidden="true" />{" "}
                            Horários do dia
                          </h2>
                          <span className="text-small text-muted">
                            {todayAnchor.toLocaleDateString("pt-BR")} -{" "}
                            {formatMinutes(todayStudyMinutes)} +{" "}
                            {formatQuestions(todayQuestionsDone)} registrados
                          </span>
                        </div>

                        <div className="mt-5">
                          {todayPlannedItems.length ? (
                            <>
                              <div
                                className="max-h-[460px] overflow-y-auto pr-1"
                                onScroll={(event) =>
                                  handleGridScroll(
                                    event,
                                    hasMoreTodayPlannedItems,
                                    setTodayScheduleVisibleCount,
                                    todayPlannedItems.length,
                                    TODAY_SCHEDULE_PAGE_SIZE,
                                  )
                                }
                              >
                                <div className="grid gap-3">
                                  {visibleTodayPlannedItems.map((item) => {
                                    const typeLabel =
                                      TYPE_OPTIONS.find((option) => option.value === item.type)
                                        ?.label ?? "Livre"

                                    return (
                                      <div
                                        key={item.id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3"
                                      >
                                        <div>
                                          {item.start_time && item.end_time ? (
                                            <div className="text-sm font-semibold text-text">
                                              {item.start_time} - {item.end_time}
                                            </div>
                                          ) : null}
                                          <div className="text-xs text-muted">
                                            {formatConsumedDisplayValue(item.label)}
                                            {item.subject
                                              ? ` - ${formatConsumedDisplayValue(item.subject)}`
                                              : ""}
                                          </div>
                                        </div>
                                        <span
                                          className={cn(
                                            "rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wide",
                                            TYPE_PILL_CLASS[item.type] ?? TYPE_PILL_CLASS.livre,
                                          )}
                                        >
                                          {typeLabel}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                              <div className="mt-3 text-xs text-muted">
                                Exibindo {visibleTodayPlannedItems.length} de{" "}
                                {todayPlannedItems.length} itens.
                              </div>
                            </>
                          ) : (
                            <PlannerEmptyState
                              title={PLANNER_EMPTY_COPY.todayScheduleNoDataTitle}
                              description={PLANNER_EMPTY_COPY.todayScheduleNoDataDescription}
                              actionLabel={PLANNER_EMPTY_COPY.createPlanActionLabel}
                              onAction={handleQuickAddStudyPlan}
                            />
                          )}
                        </div>
                      </div>
                    </section>

                    <section className="rounded-lg border border-border bg-surface shadow-sm overflow-hidden">
                      <div className="h-1 bg-brand-gradient" />
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-display text-h5 text-text flex items-center gap-2">
                            <i
                              className="fas fa-flag-checkered text-brand-blue"
                              aria-hidden="true"
                            />{" "}
                            Prova e matérias
                          </h2>
                        </div>

                        <div className="mt-5 grid gap-3 lg:grid-cols-2">
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                  Concurso
                                </div>
                                <div className="text-lg font-bold text-text">
                                  {selectedContestName ?? "Sem concurso selecionado"}
                                </div>
                                <div className="mt-1 text-xs text-muted">{examDateHint}</div>
                              </div>
                              <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
                                <i className="fas fa-flag-checkered" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-label font-semibold text-muted uppercase tracking-wide">
                                  Matérias ativas
                                </div>
                                <div className="text-lg font-bold text-text">
                                  {activeSubjectsCount}
                                </div>
                                <div className="mt-1 text-xs text-muted">
                                  {plannedSubjectsCount} planejadas - {monthSubjectsCount}{" "}
                                  registradas no mês
                                </div>
                              </div>
                              <div className="w-10 h-10 rounded-xl bg-[rgba(79,107,255,0.12)] text-brand-blue flex items-center justify-center">
                                <i className="fas fa-book" aria-hidden="true" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {isStudyPlanModalOpen ? (
          <StudyPlanModal
            studyPlanView={studyPlanView}
            deletingStudyPlanId={deletingStudyPlanId}
            onClose={handleCloseStudyPlanModal}
            onGridScroll={handleGridScroll}
            studyPlanSearch={studyPlanSearch}
            studyPlansLoading={studyPlansLoading}
            filteredStudyPlans={filteredStudyPlans}
            contestCardMetaById={contestCardMetaById}
            contests={contests}
            brokenContestImageSrcMap={brokenContestImageSrcMap}
            selectedStudyPlanOptionId={selectedStudyPlanOptionId}
            setStudyPlanSearch={setStudyPlanSearch}
            onSelectStudyPlan={handleSelectStudyPlan}
            onEditStudyPlan={handleEditStudyPlan}
            onRequestDeleteStudyPlan={handleRequestDeleteStudyPlan}
            onMarkImageBroken={markContestImageAsBroken}
            wizardStep={wizardStep}
            wizardVisitedSteps={wizardVisitedSteps}
            wizardSearchMode={wizardSearchMode}
            wizardModeSelectionDone={wizardModeSelectionDone}
            wizardNavigationLocked={wizardNavigationLocked}
            wizardAvailabilityReady={wizardAvailabilityReady}
            wizardShowSearchModeSelector={wizardShowSearchModeSelector}
            wizardVisibleStepLabel={wizardVisibleStepLabel}
            wizardStepLoadingLabel={wizardStepLoadingLabel}
            wizardSearchModeCarouselRef={wizardSearchModeCarouselRef}
            wizardSearchModeCarouselIndex={wizardSearchModeCarouselIndex}
            wizardStrategyCarouselRef={wizardStrategyCarouselRef}
            wizardStrategyCarouselIndex={wizardStrategyCarouselIndex}
            wizardCareerSearch={wizardCareerSearch}
            wizardCareersLoading={wizardCareersLoading}
            wizardFilteredCareers={wizardFilteredCareers}
            wizardVisibleCareers={wizardVisibleCareers}
            wizardHasMoreCareers={wizardHasMoreCareers}
            wizardSelectedCareerId={wizardSelectedCareerId}
            wizardSelectedCareerName={wizardSelectedCareerName}
            setWizardCareerVisibleCount={setWizardCareerVisibleCount}
            setWizardCareerSearch={setWizardCareerSearch}
            onWizardCareerSelect={handleWizardCareerSelect}
            wizardContestSearch={wizardContestSearch}
            wizardContestsLoading={wizardContestsLoading}
            wizardFilteredContests={wizardFilteredContests}
            wizardVisibleContests={wizardVisibleContests}
            wizardHasMoreContests={wizardHasMoreContests}
            wizardSelectedContestId={wizardSelectedContestId}
            wizardSelectedContestName={wizardSelectedContestName}
            setWizardContestVisibleCount={setWizardContestVisibleCount}
            setWizardContestSearch={setWizardContestSearch}
            onWizardContestSelect={handleWizardContestSelect}
            wizardSubjectSearch={wizardSubjectSearch}
            wizardSubjectsLoading={wizardSubjectsLoading}
            wizardFilteredSubjects={wizardFilteredSubjects}
            wizardVisibleSubjects={wizardVisibleSubjects}
            wizardHasMoreSubjects={wizardHasMoreSubjects}
            wizardSelectedSubjectIds={wizardSelectedSubjectIds}
            wizardSelectAllSubjects={wizardSelectAllSubjects}
            wizardSelectAllSubjectsLoading={wizardSelectAllSubjectsLoading}
            wizardSelectedSubjectsPreview={wizardSelectedSubjectsPreview}
            setWizardSubjectVisibleCount={setWizardSubjectVisibleCount}
            setWizardSubjectSearch={setWizardSubjectSearch}
            onToggleWizardSubject={toggleWizardSubject}
            onSelectAllWizardSubjects={handleSelectAllWizardSubjects}
            wizardPlanMode={wizardPlanMode}
            setWizardPlanMode={setWizardPlanMode}
            wizardAvailabilityHoursPerDay={wizardAvailabilityHoursPerDay}
            wizardAvailabilityDayHours={wizardAvailabilityDayHours}
            wizardSelectedAvailabilityDays={wizardSelectedAvailabilityDays}
            wizardAvailabilityPreferredWindow={wizardAvailabilityPreferredWindow}
            wizardAvailabilityBlockDuration={wizardAvailabilityBlockDuration}
            wizardAutoSpacedReviewsEnabled={wizardAutoSpacedReviewsEnabled}
            wizardAutoBiweeklyMockExamsEnabled={wizardAutoBiweeklyMockExamsEnabled}
            automaticPreviewPlan={automaticPreviewPlan}
            automaticPreviewLoading={automaticPreviewLoading}
            automaticPreviewError={automaticPreviewError}
            automaticRealWeekHours={automaticRealWeekHours}
            onWizardAvailabilityChange={handleWizardAvailabilityChange}
            wizardSubjectPlans={wizardSubjectPlans}
            expandedSubjectPlanIds={expandedSubjectPlanIds}
            wizardCanLimitToExamDate={wizardCanLimitToExamDate}
            wizardExamDateHint={wizardExamDateHint}
            wizardPrioritySubjects={wizardPrioritySubjects}
            wizardSubjectPriorityDefaults={wizardSubjectPriorityDefaults}
            onToggleSubjectPlanCollapse={toggleSubjectPlanCollapse}
            onUpdateWizardSubjectColor={updateWizardSubjectColor}
            onUpdateWizardGoal={updateWizardGoal}
            onRemoveWizardGoal={handleRemoveWizardGoal}
            onAddWizardGoal={handleAddWizardGoal}
            onToggleWizardGoalDay={toggleWizardGoalDay}
            onWizardSubjectPrioritiesChange={handleWizardSubjectPrioritiesChange}
            wizardFooterPrimaryLabel={wizardFooterPrimaryLabel}
            wizardFooterBackLabel={wizardFooterBackLabel}
            wizardFooterPrimaryDisabled={wizardFooterPrimaryDisabled}
            onWizardRailStepSelect={handleWizardRailStepSelect}
            onWizardFooterBack={handleWizardFooterBack}
            onWizardFooterPrimary={handleWizardFooterPrimary}
            onWizardSearchModeChange={handleWizardSearchModeChange}
            contestCardMetaHydrating={contestCardMetaHydrating}
          />
        ) : null}
        {isContestSwitchModalOpen ? (
          <ContestSwitchModal
            plans={filteredContestSwitchPlans}
            search={contestSwitchSearch}
            busy={contestSwitchBusy}
            initialLoading={contestSwitchInitialLoading}
            hasResults={contestSwitchHasResults}
            selectedPlanOptionId={selectedStudyPlanOptionId}
            selectingPlanId={contestSwitchSelectingPlanId}
            deletingPlanId={deletingStudyPlanId}
            contestCardMetaById={contestCardMetaById}
            contests={contests}
            brokenContestImageSrcMap={brokenContestImageSrcMap}
            onSearch={setContestSwitchSearch}
            onSelectPlan={handleSwitchContestPlanSelect}
            onRequestDeletePlan={handleRequestDeleteStudyPlan}
            onClose={handleCloseContestSwitchModal}
            onCreatePlan={handleCreatePlanningFromContestSwitch}
            onMarkImageBroken={markContestImageAsBroken}
          />
        ) : null}

        {isPlanPickerOpen ? (
          <PlanPickerModal
            plans={filteredPlans}
            activePlan={plan}
            planColor={planColor}
            planSearch={planSearch}
            plansLoading={plansLoading}
            deletingPlanId={deletingPlanId}
            onSearch={setPlanSearch}
            onSelectPlan={handleSelectPlan}
            onDeletePlan={(id) => void handleDeletePlan(id)}
            onClose={() => setIsPlanPickerOpen(false)}
          />
        ) : null}

        {isConfigOpen ? (
          <ConfigModal
            comboLoading={comboLoading}
            isFinalStep={isFinalStep}
            isStepTransitioning={isStepTransitioning}
            activeConfigStep={activeConfigStep}
            summaryItems={summaryItems}
            careerSearch={careerSearch}
            careersLoading={careersLoading}
            filteredCareers={filteredCareers}
            visibleCareers={visibleCareers}
            hasMoreCareers={hasMoreCareers}
            selectedCareerId={selectedCareerId}
            selectedCareerName={selectedCareerName}
            hasCareerSelection={hasCareerSelection}
            setCareerVisibleCount={setCareerVisibleCount}
            onSearch={setCareerSearch}
            onSelectCareer={handleSelectCareer}
            contestSearch={contestSearch}
            contestsLoading={contestsLoading}
            filteredContests={filteredContests}
            visibleContests={visibleContests}
            hasMoreContests={hasMoreContests}
            selectedContestId={selectedContestId}
            selectedContestName={selectedContestName}
            hasContestSelection={hasContestSelection}
            setContestVisibleCount={setContestVisibleCount}
            onContestSearch={setContestSearch}
            onSelectContest={handleSelectContest}
            subjectSearch={subjectSearch}
            subjectsLoading={subjectsLoading}
            filteredSubjects={filteredSubjects}
            visibleSubjects={visibleSubjects}
            hasMoreSubjects={hasMoreSubjects}
            selectedSubjectId={selectedSubjectId}
            selectedSubjectName={selectedSubjectName}
            subjectSearchQuery={subjectSearchQuery}
            setSubjectVisibleCount={setSubjectVisibleCount}
            onSubjectSearch={setSubjectSearch}
            onSelectSubject={handleSelectSubject}
            planName={planName}
            planColor={planColor}
            isCustomColor={isCustomColor}
            planFormErrors={planFormErrors}
            studyCycle={studyCycle}
            studyDays={studyDays}
            limitToExamDate={limitToExamDate}
            canLimitToExamDate={canLimitToExamDate}
            examDateHint={examDateHint}
            availableWeekDays={availableWeekDays}
            draft={draft}
            isSaving={isSaving}
            isColorTaken={isColorTaken}
            setPlanName={setPlanName}
            setPlanColor={setPlanColor}
            setStudyCycle={setStudyCycle}
            setStudyDays={setStudyDays}
            setLimitToExamDate={setLimitToExamDate}
            setAutoJumpEnabled={setAutoJumpEnabled}
            setSelectedSubjectId={setSelectedSubjectId}
            setDraft={setDraft}
            clearPlanError={clearPlanError}
            onDraftChange={handleDraftChange}
            onResetDraft={resetDraft}
            onClose={handleCloseConfig}
            onSave={handleSaveCronograma}
            onGoToStep={goToConfigStep}
            onGridScroll={handleGridScroll}
          />
        ) : null}
        {isDayPlansModalOpen ? (
          <DayPlansModal
            dayPlansModalDate={dayPlansModalDate}
            dayPlansModalContestName={dayPlansModalContestName}
            dayPlansModalHasContent={dayPlansModalHasContent}
            dayPlansModalItems={dayPlansModalItems}
            subjectColorPicker={subjectColorPicker}
            subjectColorPickerPopoverRef={subjectColorPickerPopoverRef}
            studyPlanSubjectColors={studyPlanSubjectColors}
            studyPlanSubjectColorsById={studyPlanSubjectColorsById}
            subjectColorSavingKey={subjectColorSavingKey}
            dayPlanCompletionByKey={dayPlanCompletionByKey}
            quickCompleteSaving={quickCompleteSaving}
            quickCompleteRequest={quickCompleteRequest}
            onClose={handleCloseDayPlansModal}
            onNavigatePrevDay={() => handleNavigateDayPlansModal(-1)}
            onNavigateNextDay={() => handleNavigateDayPlansModal(1)}
            onOpenSubjectColorPicker={handleOpenSubjectColorPicker}
            onSubjectColorChange={handleSubjectColorChange}
            onOpenRecordModal={handleOpenRecordModal}
            onQuickCompleteSession={(item) => {
              if (!dayPlansModalDateKey) return
              handleQuickCompleteSession(dayPlansModalDateKey, item)
            }}
            onRequestQuickCompleteAll={handleRequestQuickCompleteAll}
          />
        ) : null}

        {isRecordOpen ? (
          <RecordModal
            recordDate={recordDate}
            recordStart={recordStart}
            recordEnd={recordEnd}
            recordTitle={recordTitle}
            recordType={recordType}
            recordTarget={recordTarget}
            recordQuestions={recordQuestions}
            recordNotes={recordNotes}
            recordSaving={recordSaving}
            recordDeletingId={recordDeletingId}
            editingRecordId={editingRecordId}
            recordRequiresQuantity={recordRequiresQuantity}
            recordDurationMinutes={recordDurationMinutes}
            recordLaunchCompleted={recordLaunchCompleted}
            recordSubmitDisabled={recordSubmitDisabled}
            recordSlotRecords={recordSlotRecords}
            recordsLoading={recordsLoading}
            recordContextLoading={recordContextLoading}
            recordContext={recordContext}
            recordPlannedCompletion={recordPlannedCompletion}
            selectedCareerName={selectedCareerName}
            selectedCareerImage={selectedCareerImage}
            selectedContestName={selectedContestName}
            selectedContestImage={selectedContestImage}
            selectedSubjectName={selectedSubjectName}
            onSetQuestions={setRecordQuestions}
            onSetNotes={setRecordNotes}
            onClose={() => setIsRecordOpen(false)}
            onSave={handleSaveRecord}
            onEditRecord={handleEditRecord}
            onDeleteRecord={handleDeleteRecord}
            onCancelEdit={handleCancelEditRecord}
          />
        ) : null}

        {quickCompleteRequest && isQuickCompleteModalOpen ? (
          <QuickCompleteModal
            request={quickCompleteRequest}
            saving={quickCompleteSaving}
            dayPlanCompletionByKey={dayPlanCompletionByKey}
            onCancel={() => {
              setIsQuickCompleteModalOpen(false)
              setQuickCompleteRequest(null)
            }}
            onConfirm={() => void handleConfirmQuickComplete()}
          />
        ) : null}

        {confirmDeleteStudyPlan ? (
          <ConfirmDeleteStudyPlanModal
            plan={confirmDeleteStudyPlan}
            deletingPlanId={deletingStudyPlanId}
            onCancel={() => setConfirmDeleteStudyPlan(null)}
            onConfirm={() => void handleConfirmDeleteStudyPlan()}
          />
        ) : null}

        {confirmDeleteRecord ? (
          <ConfirmDeleteRecordModal
            record={confirmDeleteRecord}
            deletingId={recordDeletingId}
            onCancel={() => setConfirmDeleteRecord(null)}
            onConfirm={() => void handleConfirmDeleteRecord()}
          />
        ) : null}
      </div>
    </div>
  )
}
