"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { ApiError, apiFetch } from "@/lib/http"
import { cn } from "@/lib/cn"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import { Button } from "@/components/ui/button"
import { AvailabilityPicker, type AvailabilityDayKey } from "@/components/availability-picker"
import { getStoredSession, isSessionValid, logoutToLogin } from "@/lib/session"
import { updateStoredUserPreferences } from "@/lib/user-preferences"

type Step = 2 | 4

type Contest = {
  id: string
  name: string
  imageUrl?: string | null
  examDate?: string | null
  subjectCount?: number | null
}

type Subject = {
  id: string
  name: string
  color?: string | null
}

type AutoConfig = {
  daily_hours: number
  weekly_hours: number
  study_days: number[]
}

type AutoSubject = {
  id: string
  name: string
  color?: string | null
  difficulty: number
  weight: number
}

type PreviewPlan = {
  subjects?: Array<Record<string, unknown>>
  sessions?: Array<Record<string, unknown>>
  planner_summary?: {
    normalized_week_minutes?: number
    rotation_subjects?: number
    warnings?: string[]
  } | null
  rotation_subjects?: Array<Record<string, unknown>>
}

type StudyPlanSaveResponse = {
  data?:
    | {
        id?: string | null
        plan_id?: string | null
        plan?: { id?: string | null } | null
      }
    | null
  id?: string | null
  plan_id?: string | null
  plan?: { id?: string | null } | null
}

const USER_KEY = "qs_user_profile_v1"
const ONBOARDING_DONE_KEY = "qs_onboarding_completed"
const TOUR_KEY = "qs_onboarding_tour_pending"
const AUTH_EVENT = "qs-auth-change"

const AUTO_DEFAULT_DAILY_HOURS = 3
const AUTO_DEFAULT_STUDY_DAYS = [1, 2, 3, 4, 5] as const
const GRID_PAGE_SIZE = 6
const AUTO_SUBJECT_NAME_MAX_LENGTH = 160
const PAGINATION_CTA_CLASSNAME =
  "rounded-full border border-slate-300 !bg-transparent !text-slate-600 !shadow-none hover:!bg-transparent hover:!text-slate-700 active:!bg-transparent disabled:border-slate-200 disabled:!bg-transparent disabled:!text-slate-400 disabled:opacity-100"

const stepImages: Record<Step, string> = {
  2: "/images/boneco 1.webp",
  4: "/images/boneco 3.png",
}

const WEEKDAY_TO_AVAILABILITY_DAY: Record<number, AvailabilityDayKey> = {
  1: "seg",
  2: "ter",
  3: "qua",
  4: "qui",
  5: "sex",
  6: "sab",
  0: "dom",
}

const AVAILABILITY_DAY_TO_WEEKDAY: Record<AvailabilityDayKey, number> = {
  seg: 1,
  ter: 2,
  qua: 3,
  qui: 4,
  sex: 5,
  sab: 6,
  dom: 0,
}

const stepCopy: Record<Step, { title: string; subtitle: string }> = {
  2: {
    title: "Selecione um concurso",
    subtitle: "As materias do concurso serao selecionadas automaticamente para o seu cronograma.",
  },
  4: {
    title: "Defina disponibilidade",
    subtitle: "Informe horas e dias disponiveis para montar sua rotina.",
  },
}

const ONBOARDING_STEPS: Step[] = [2, 4]

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const normalizeHexColor = (value?: string | null) => {
  const raw = (value ?? "").trim()
  if (!raw) return null
  const withoutHash = raw.startsWith("#") ? raw.slice(1) : raw
  const expanded = withoutHash.length === 3 ? withoutHash.split("").map((char) => `${char}${char}`).join("") : withoutHash
  if (!/^[0-9A-Fa-f]{6}$/.test(expanded)) return null
  return `#${expanded.toUpperCase()}`
}

const sanitizeAutoSubjectName = (value?: string | null) => {
  const normalized = (value ?? "").trim()
  if (!normalized) return "Matéria"
  return normalized.slice(0, AUTO_SUBJECT_NAME_MAX_LENGTH)
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    if (error.code === "VALIDATION_ERROR") return "Confira os campos e tente novamente."
    return error.message || fallback
  }
  if (error instanceof Error) {
    if (error.message.toLowerCase().includes("failed to fetch")) {
      return "Não foi possível conectar ao servidor."
    }
    return error.message || fallback
  }
  return fallback
}

const firstNonEmptyId = (...values: Array<string | null | undefined>) => {
  for (const value of values) {
    const normalized = (value ?? "").trim()
    if (normalized) return normalized
  }
  return ""
}

const updateLocalFirstAccess = () => {
  if (typeof window === "undefined") return
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    window.localStorage.setItem(USER_KEY, JSON.stringify({ ...parsed, firstAccess: false }))
    window.dispatchEvent(new CustomEvent(AUTH_EVENT))
  } catch {
    return
  }
}

const markTourPending = () => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(TOUR_KEY, "1")
}

const markOnboardingCompleted = () => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ONBOARDING_DONE_KEY, "1")
}

export default function ContestOnboardingPage() {
  const searchParams = useSearchParams()
  const isEditMode = searchParams.get("mode") === "edit"
  const returnTo = searchParams.get("return")

  const [step, setStep] = useState<Step>(2)

  const [contests, setContests] = useState<Contest[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])

  const [selectedContestId, setSelectedContestId] = useState("")

  const [contestSearch, setContestSearch] = useState("")

  const [isLoadingContests, setIsLoadingContests] = useState(false)
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false)

  const [contestError, setContestError] = useState<string | null>(null)
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [autoDailyHours, setAutoDailyHours] = useState(AUTO_DEFAULT_DAILY_HOURS)
  const [autoStudyDays, setAutoStudyDays] = useState<number[]>([...AUTO_DEFAULT_STUDY_DAYS])

  const [previewPlan, setPreviewPlan] = useState<PreviewPlan | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [savedPlanId, setSavedPlanId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [contestPage, setContestPage] = useState(1)

  const buildSignatureRef = useRef("")

  const filteredContests = useMemo(() => {
    const query = contestSearch.trim().toLowerCase()
    if (!query) return contests
    return contests.filter((contest) => contest.name.toLowerCase().includes(query))
  }, [contests, contestSearch])

  const contestTotalPages = Math.max(1, Math.ceil(filteredContests.length / GRID_PAGE_SIZE))

  const clampedContestPage = Math.min(contestPage, contestTotalPages)

  const contestPageItems = useMemo(() => {
    const start = (clampedContestPage - 1) * GRID_PAGE_SIZE
    return filteredContests.slice(start, start + GRID_PAGE_SIZE)
  }, [clampedContestPage, filteredContests])

  const selectedContest = useMemo(
    () => contests.find((contest) => contest.id === selectedContestId) ?? null,
    [contests, selectedContestId],
  )

  const visibleSteps = useMemo<Step[]>(() => ONBOARDING_STEPS, [])
  const visibleStepIndex = useMemo(() => {
    const index = visibleSteps.findIndex((value) => value === step)
    return index >= 0 ? index : 0
  }, [step, visibleSteps])
  const previousStep = useMemo<Step | null>(() => {
    if (visibleStepIndex <= 0) return null
    return visibleSteps[visibleStepIndex - 1] ?? null
  }, [visibleStepIndex, visibleSteps])
  const nextStep = useMemo<Step | null>(() => {
    if (visibleStepIndex < 0 || visibleStepIndex >= visibleSteps.length - 1) return null
    return visibleSteps[visibleStepIndex + 1] ?? null
  }, [visibleStepIndex, visibleSteps])

  const selectedSubjects = useMemo(() => subjects, [subjects])

  useEffect(() => {
    setContestPage(1)
  }, [contestSearch, contests.length])

  const safeDailyHours = useMemo(() => clamp(autoDailyHours, 1, 12), [autoDailyHours])

  const realWeekHours = useMemo(() => {
    if (!autoStudyDays.length) return 0
    return Math.round(safeDailyHours * autoStudyDays.length * 10) / 10
  }, [safeDailyHours, autoStudyDays])

  const availabilityReady = useMemo(
    () => Boolean(autoStudyDays.length > 0 && safeDailyHours > 0 && realWeekHours > 0),
    [safeDailyHours, autoStudyDays, realWeekHours],
  )

  const selectedAvailabilityDays = useMemo<AvailabilityDayKey[]>(
    () =>
      autoStudyDays
        .map((day) => WEEKDAY_TO_AVAILABILITY_DAY[day])
        .filter((day): day is AvailabilityDayKey => Boolean(day)),
    [autoStudyDays],
  )

  const handleAvailabilityChange = useCallback(
    (data: { hoursPerDay: number; selectedDays: AvailabilityDayKey[]; totalWeeklyHours: number }) => {
      setAutoDailyHours((prev) => (prev === data.hoursPerDay ? prev : data.hoursPerDay))

      const mappedDays = data.selectedDays.map((day) => AVAILABILITY_DAY_TO_WEEKDAY[day]).sort((a, b) => a - b)
      setAutoStudyDays((prev) => {
        if (prev.length === mappedDays.length && prev.every((entry, index) => entry === mappedDays[index])) {
          return prev
        }
        return mappedDays
      })
      setFormError(null)
    },
    [],
  )

  const autoConfig = useMemo<AutoConfig | null>(() => {
    if (!autoStudyDays.length || !realWeekHours) return null
    return {
      daily_hours: safeDailyHours,
      weekly_hours: realWeekHours,
      study_days: [...autoStudyDays].sort((a, b) => a - b),
    }
  }, [safeDailyHours, autoStudyDays, realWeekHours])

  const autoSubjects = useMemo<AutoSubject[]>(() => {
    return selectedSubjects.map((subject) => {
      return {
        id: subject.id,
        name: sanitizeAutoSubjectName(subject.name),
        color: normalizeHexColor(subject.color) ?? null,
        difficulty: 3,
        weight: 3,
      }
    })
  }, [selectedSubjects])

  const buildSignature = useMemo(
    () =>
      JSON.stringify({
        selectedContestId,
        selectedSubjectIds: subjects.map((subject) => subject.id).sort((a, b) => a.localeCompare(b)),
        autoConfig,
        autoSubjects: autoSubjects.map((subject) => ({
          id: subject.id,
          difficulty: subject.difficulty,
          weight: subject.weight,
        })),
      }),
    [selectedContestId, subjects, autoConfig, autoSubjects],
  )

  const previewSubjects = previewPlan?.subjects ?? []

  const canContinue = useMemo(() => {
    if (step === 2) {
      return Boolean(selectedContestId) && !isLoadingContests && !contestError && !isLoadingSubjects && !subjectError && subjects.length > 0
    }
    if (step === 4) return availabilityReady
    return false
  }, [
    step,
    selectedContestId,
    isLoadingContests,
    contestError,
    isLoadingSubjects,
    subjectError,
    subjects.length,
    availabilityReady,
  ])

  const previewPending = useMemo(() => {
    if (savedPlanId) return false
    if (previewError) return false
    return previewLoading || !previewSubjects.length
  }, [savedPlanId, previewError, previewLoading, previewSubjects.length])

  const submitDisabled = useMemo(() => {
    return isSubmitting || previewPending
  }, [isSubmitting, previewPending])

  const submitLabel = useMemo(() => {
    if (isSubmitting) return "Criando cronograma..."
    return isEditMode ? "Salvar cronograma" : "Criar cronograma"
  }, [isSubmitting, isEditMode])

  useEffect(() => {
    const session = getStoredSession()
    if (!isSessionValid(session)) logoutToLogin("/onboarding/contests")
  }, [])

  useEffect(() => {
    let isActive = true
    setIsLoadingContests(true)
    setContestError(null)
    setContests([])
    setSelectedContestId("")
    setContestSearch("")

    const params = new URLSearchParams()
    params.set("is_ai_generated", "false")
    params.set("is_generated_ia", "false")
    params.set("with_subjects", "true")
    const endpoint = params.size ? `/public/contests?${params.toString()}` : "/public/contests"

    apiFetch<{ data?: Array<Record<string, unknown>>; contests?: Array<Record<string, unknown>> }>(endpoint)
      .then((response) => {
        if (!isActive) return
        const list = response.data ?? response.contests ?? []
        setContests(
          list
            .map((contest) => ({
              id: String(contest.id ?? ""),
              name: String(contest.nome ?? contest.title ?? "Concurso"),
              imageUrl: resolveImageUrl((contest.image_url as string | null) ?? (contest.imageUrl as string | null) ?? null),
              examDate: (contest.exam_date as string | null) ?? (contest.examDate as string | null) ?? null,
              subjectCount:
                typeof contest.subject_count === "number"
                  ? contest.subject_count
                  : typeof contest.subjectCount === "number"
                    ? contest.subjectCount
                    : null,
            }))
            .filter((contest) => contest.id && contest.name)
            .filter((contest) => contest.subjectCount == null || contest.subjectCount > 0),
        )
      })
      .catch((error) => {
        if (!isActive) return
        setContestError(getErrorMessage(error, "Não foi possível carregar os concursos."))
      })
      .finally(() => {
        if (!isActive) return
        setIsLoadingContests(false)
      })

    return () => {
      isActive = false
    }
  }, [])

  useEffect(() => {
    if (!selectedContestId) {
      setSubjects([])
      return
    }

    let isActive = true
    setIsLoadingSubjects(true)
    setSubjectError(null)
    setSubjects([])

    const params = new URLSearchParams({
      contest_id: selectedContestId,
      all_subjects: "true",
    })

    apiFetch<{ subjects?: Array<{ id: string; name: string; color?: string | null }> }>(
      `/filters/subjects?${params.toString()}`,
      { method: "GET", cache: "no-store" },
    )
      .then((response) => {
        if (!isActive) return
        const list = Array.isArray(response.subjects) ? response.subjects : []
        setSubjects(
          list.map((subject) => ({
            id: subject.id,
            name: subject.name,
            color: normalizeHexColor(subject.color) ?? undefined,
          })),
        )
      })
      .catch((error) => {
        if (!isActive) return
        setSubjectError(getErrorMessage(error, "Não foi possível carregar as matérias."))
      })
      .finally(() => {
        if (!isActive) return
        setIsLoadingSubjects(false)
      })

    return () => {
      isActive = false
    }
  }, [selectedContestId])

  useEffect(() => {
    if (!buildSignatureRef.current) {
      buildSignatureRef.current = buildSignature
      return
    }
    if (buildSignatureRef.current !== buildSignature) {
      buildSignatureRef.current = buildSignature
      setSavedPlanId(null)
    }
  }, [buildSignature])

  useEffect(() => {
    let cancelled = false
    if (step < 4) return

    if (!selectedContestId || !autoConfig || !autoSubjects.length) {
      setPreviewPlan(null)
      setPreviewError(null)
      setPreviewLoading(false)
      return
    }

    const payload = {
      name: selectedContest?.name ?? "Plano de estudos",
      contest_id: selectedContestId,
      auto_config: autoConfig,
      auto_subjects: autoSubjects,
    }

    const timer = window.setTimeout(async () => {
      setPreviewLoading(true)
      setPreviewError(null)
      try {
        const response = await apiFetch<{ data?: PreviewPlan }>("/cronograma/study-plans/preview", {
          method: "POST",
          body: JSON.stringify(payload),
        })
        if (cancelled) return
        if (!response?.data) {
          setPreviewPlan(null)
          setPreviewError("Não foi possível gerar o planejamento automático.")
          return
        }
        setPreviewPlan(response.data)
      } catch (error) {
        if (cancelled) return
        setPreviewPlan(null)
        setPreviewError(getErrorMessage(error, "Não foi possível gerar o planejamento automático."))
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [step, selectedContestId, selectedContest?.name, autoConfig, autoSubjects])

  const handleSelectContest = (contestId: string) => {
    setSelectedContestId(contestId)
    setIsLoadingSubjects(true)
    setSubjectError(null)
    setSubjects([])
    setPreviewPlan(null)
    setPreviewError(null)
    setFormError(null)
  }

  const handlePreviousStep = () => {
    if (!previousStep) return
    setFormError(null)
    setStep(previousStep)
  }

  const handleNextStep = () => {
    if (step === 2 && !selectedContestId) {
      setFormError("Selecione um concurso para continuar.")
      return
    }
    if (step === 2 && !isLoadingSubjects && !subjects.length) {
      setFormError("Esse concurso nao possui materias disponiveis. Escolha outro concurso.")
      return
    }
    if (step === 4 && !availabilityReady) {
      setFormError("Defina horas validas e ao menos um dia disponivel para continuar.")
      return
    }
    if (!nextStep) return
    setFormError(null)
    setStep(nextStep)
  }

  const handleExitEdit = () => {
    if (!isEditMode) return
    if (returnTo) {
      window.location.assign(returnTo)
      return
    }
    window.history.back()
  }

  const handleSubmit = async () => {
    if (isSubmitting) return
    setFormError(null)

    if (!selectedContestId) {
      setFormError("Selecione um concurso para continuar.")
      return
    }
    if (!subjects.length) {
      setFormError("Esse concurso nao possui materias disponiveis. Escolha outro concurso.")
      return
    }
    if (!autoConfig) {
      setFormError("Defina horas e dias disponiveis para continuar.")
      return
    }

    const needsSave = !savedPlanId

    if (needsSave) {
      if (previewError) {
        setFormError(previewError)
        return
      }
      if (previewLoading || !previewSubjects.length) return
    }

    setIsSubmitting(true)

    try {
      const contestsPreferencePayload = {
        concursosInteresseIds: [selectedContestId],
        concursoPreferenciaPrimariaId: selectedContestId,
      }

      await apiFetch("/auth/me/contests", {
        method: "PUT",
        body: JSON.stringify(contestsPreferencePayload),
      })

      if (!savedPlanId) {
        const savePayload = {
          name: selectedContest?.name ?? "Plano de estudos",
          contest_id: selectedContestId,
          subjects: previewPlan?.subjects ?? [],
          build_mode: "automatic",
          auto_config: autoConfig,
          auto_subjects: autoSubjects,
          sessions: previewPlan?.sessions ?? [],
          planner_summary: previewPlan?.planner_summary ?? null,
          rotation_subjects: previewPlan?.rotation_subjects ?? [],
        }

        const saveResponse = await apiFetch<StudyPlanSaveResponse>("/cronograma/study-plans", {
          method: "POST",
          body: JSON.stringify(savePayload),
        })

        const resolvedPlanId = firstNonEmptyId(
          saveResponse?.data?.id,
          saveResponse?.data?.plan_id,
          saveResponse?.data?.plan?.id,
          saveResponse?.id,
          saveResponse?.plan_id,
          saveResponse?.plan?.id,
        )
        if (!resolvedPlanId) {
          setFormError("Planejamento criado sem identificador. Tente novamente.")
          return
        }

        setSavedPlanId(resolvedPlanId)
      }

      updateStoredUserPreferences({
        careerId: null,
        contestId: selectedContestId || null,
      })
      markOnboardingCompleted()
      if (!isEditMode) markTourPending()
      updateLocalFirstAccess()
      window.location.assign("/")
    } catch (error) {
      setFormError(getErrorMessage(error, "Nao foi possivel concluir o onboarding. Tente novamente."))
    } finally {
      setIsSubmitting(false)
    }
  }

  const stepMeta = stepCopy[step]

  return (
    <main
      className="h-[100dvh] overflow-hidden px-3 py-3 sm:px-4 sm:py-4 lg:flex lg:items-center lg:overflow-y-auto lg:px-5 lg:py-10"
      style={{
        background:
          "radial-gradient(1000px 520px at 15% 5%, rgba(59, 130, 246, 0.16), transparent 70%), radial-gradient(900px 520px at 90% 0%, rgba(16, 185, 129, 0.18), transparent 70%), linear-gradient(180deg, rgba(248, 250, 252, 0.98), rgba(241, 245, 249, 0.96))",
      }}
    >
      <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col lg:h-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 lg:mb-5">
          {isEditMode ? (
            <Button variant="outline" onClick={handleExitEdit} className="rounded-full" disabled={isSubmitting}>
              Cancelar edição
            </Button>
          ) : (
            <div />
          )}
          <div className="text-small font-semibold uppercase text-muted">{isEditMode ? "editar onboarding" : "bem-vindo"}</div>
        </div>

        <section className="mb-3 rounded-[28px] border border-white/70 bg-white/90 p-4 shadow-[0_16px_40px_rgba(15,23,42,0.10)] lg:hidden">
          <div className="text-small font-semibold uppercase text-muted">
            Etapa {visibleStepIndex + 1} de {visibleSteps.length}
          </div>
          <h1 className="mt-2 text-h3 font-display text-text">{stepMeta.title}</h1>
          <p className="mt-1 text-small text-muted">{stepMeta.subtitle}</p>
          <div className={cn("mt-4 grid gap-2", visibleSteps.length === 2 ? "grid-cols-2" : visibleSteps.length === 4 ? "grid-cols-4" : "grid-cols-5")}>
            {visibleSteps.map((value, index) => (
              <span
                key={`mobile-progress-${value}`}
                className={cn("h-1.5 rounded-full", index <= visibleStepIndex ? "bg-brand-purple" : "bg-border")}
              />
            ))}
          </div>
        </section>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[0.95fr_1.35fr] lg:gap-6">
          <section className="hidden h-[760px] flex-col overflow-hidden rounded-[32px] border border-white/70 bg-white/85 shadow-[0_30px_90px_rgba(15,23,42,0.12)] lg:flex">
            <div className="flex flex-1 flex-col px-6 py-8">
              <div className="text-small font-semibold uppercase text-muted">
                Etapa {visibleStepIndex + 1} de {visibleSteps.length}
              </div>
              <h1 className="mt-3 font-display text-title text-text">{stepMeta.title}</h1>
              <p className="mt-2 text-body text-muted">{stepMeta.subtitle}</p>

              <div className={cn("mt-6 grid gap-2", visibleSteps.length === 2 ? "grid-cols-2" : visibleSteps.length === 4 ? "grid-cols-4" : "grid-cols-5")}>
                {visibleSteps.map((value, index) => (
                  <span
                    key={`progress-${value}`}
                    className={cn("h-1.5 rounded-full", index <= visibleStepIndex ? "bg-brand-purple" : "bg-border")}
                  />
                ))}
              </div>

              <div className="mt-8 flex flex-1 items-center justify-center px-2 pb-4">
                <div className="relative h-[clamp(18rem,38vh,22rem)] w-full max-w-[420px]">
                  <Image
                    src={stepImages[step]}
                    alt="Ilustração do onboarding"
                    fill
                    sizes="(min-width: 1024px) 420px, 90vw"
                    className="object-contain opacity-95"
                    priority
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/40 via-white/10 to-white/80"
                  />
                </div>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-end gap-3">
                {previousStep ? (
                  <Button variant="outline" onClick={handlePreviousStep} className="rounded-full">
                    <ChevronLeft className="h-4 w-4" />
                    Voltar
                  </Button>
                ) : null}

                {nextStep ? (
                  <Button onClick={handleNextStep} disabled={!canContinue} className="rounded-full">
                    Continuar
                  </Button>
                ) : (
                  <Button onClick={handleSubmit} disabled={submitDisabled} className="rounded-full">
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {submitLabel}
                  </Button>
                )}
              </div>

              {formError ? (
                <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-small font-semibold text-red-700">
                  {formError}
                </div>
              ) : null}
            </div>
          </section>

          <section className="flex min-h-0 flex-1 flex-col overflow-hidden lg:h-[760px]">
            {step === 2 ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 lg:gap-5">
                <div className="rounded-2xl border border-border bg-white/80 px-4 py-3 shadow-sm">
                  <input
                    value={contestSearch}
                    onChange={(event) => setContestSearch(event.target.value)}
                    placeholder="Busque um concurso"
                    className="w-full bg-transparent text-body font-semibold text-text outline-none placeholder:text-muted"
                  />
                </div>

                {contestError ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-small font-semibold text-red-700">{contestError}</div>
                ) : null}
                {selectedContestId && subjectError ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-small font-semibold text-red-700">{subjectError}</div>
                ) : null}
                {selectedContestId && !isLoadingSubjects && !subjectError && subjects.length === 0 ? (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-small font-semibold text-red-700">
                    Esse concurso nao possui materias disponiveis. Escolha outro concurso.
                  </div>
                ) : null}

                {isLoadingContests ? (
                  <div className="flex min-h-0 flex-1 items-center justify-center gap-2 rounded-2xl border border-border bg-white/70 p-8 text-small font-semibold text-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Carregando concursos...
                  </div>
                ) : filteredContests.length ? (
                  <div className="flex min-h-0 flex-1 flex-col gap-3 lg:gap-4">
                    <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 lg:gap-4">
                      {contestPageItems.map((contest) => {
                        const isSelected = selectedContestId === contest.id
                        const imageUrl = resolveImageThumbUrl(contest.imageUrl)
                        const hasImage = Boolean(imageUrl)
                        return (
                          <button
                            key={contest.id}
                            type="button"
                            onClick={() => handleSelectContest(contest.id)}
                            className={cn(
                              "group relative h-64 overflow-hidden rounded-3xl border text-left shadow-sm transition focus:outline-none sm:h-72",
                              isSelected && hasImage && "border-brand-blue/60 bg-white shadow-[0_18px_40px_rgba(37,99,235,0.18)]",
                              isSelected && !hasImage && "border-brand-blue/60 bg-slate-800 shadow-[0_18px_40px_rgba(37,99,235,0.18)]",
                              !isSelected && hasImage && "border-white/70 bg-white/70 hover:-translate-y-1 hover:shadow-lg",
                              !isSelected && !hasImage && "border-slate-500/70 bg-slate-800 hover:-translate-y-1 hover:shadow-lg",
                            )}
                          >
                            {hasImage ? (
                              <img
                                src={imageUrl}
                                alt={contest.name}
                                className={cn(
                                  "absolute inset-0 h-full w-full object-cover object-[center_20%] opacity-95 transition duration-300",
                                  isSelected ? "scale-[1.03] blur-[1.5px]" : "scale-100 blur-0",
                                )}
                              />
                            ) : null}
                            {isSelected && hasImage ? <div className="absolute inset-0 bg-slate-950/40" /> : null}
                            {isSelected ? <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/30 to-transparent" /> : null}
                            <div className="absolute inset-x-0 bottom-0 z-20 max-h-16 overflow-hidden border-t border-white/10 bg-slate-900/90 px-3 py-2 backdrop-blur-[2px] transition-[max-height] duration-300 ease-out group-hover:max-h-full">
                              <div className="line-clamp-2 text-small font-semibold uppercase leading-tight text-white group-hover:line-clamp-none">{contest.name}</div>
                            </div>
                            {isSelected ? (
                              <div className="absolute right-3 top-3 z-10 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white shadow-sm">
                                Selecionado
                              </div>
                            ) : null}
                          </button>
                        )
                      })}
                      </div>
                    </div>
                    {contestTotalPages > 1 ? (
                      <div className="flex items-center justify-center gap-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={PAGINATION_CTA_CLASSNAME}
                          onClick={() => setContestPage((prev) => Math.max(1, prev - 1))}
                          disabled={clampedContestPage === 1}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="rounded-full border border-brand-blue/30 bg-brand-blue/10 px-3 py-1 text-small font-semibold text-brand-blue-dark">
                          {clampedContestPage} / {contestTotalPages}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={PAGINATION_CTA_CLASSNAME}
                          onClick={() => setContestPage((prev) => Math.min(contestTotalPages, prev + 1))}
                          disabled={clampedContestPage === contestTotalPages}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border border-border bg-white/70 p-6 text-center text-small font-semibold text-muted">
                    {contestSearch.trim()
                      ? "Nenhum concurso com materias associadas encontrado para esta busca."
                      : "Nenhum concurso com materias associadas esta disponivel no momento."}
                  </div>
                )}
              </div>
            ) : null}

            {step === 4 ? (
              <div className="min-h-0 flex-1">
                <AvailabilityPicker
                  defaultHoursPerDay={safeDailyHours}
                  defaultSelectedDays={selectedAvailabilityDays}
                  className="h-full"
                  onAvailabilityChange={handleAvailabilityChange}
                />
              </div>
            ) : null}
          </section>
        </div>

        <div className="mt-3 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-sm lg:hidden">
          {formError ? (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-small font-semibold text-red-700">
              {formError}
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            {previousStep ? (
              <Button variant="outline" onClick={handlePreviousStep} className="h-11 flex-1 rounded-full">
                <ChevronLeft className="h-4 w-4" />
                Voltar
              </Button>
            ) : null}
            {nextStep ? (
              <Button onClick={handleNextStep} disabled={!canContinue} className="h-11 flex-1 rounded-full">
                Continuar
              </Button>
            ) : (
              <Button onClick={handleSubmit} disabled={submitDisabled} className="h-11 flex-1 rounded-full">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitLabel}
              </Button>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
