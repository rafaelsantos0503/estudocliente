"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { apiFetch } from "@/lib/http"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/cn"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Timer,
  X,
} from "lucide-react"

type SimulationStatus = "active" | "completed" | "finished" | "stopped" | "abandoned"

type SimulationDetail = {
  id: string
  status: SimulationStatus
  started_at: string
  ends_at: string
  total_questions: number
  duration_min: number
  answered_count?: number | null
  correct_count?: number | null
  wrong_count?: number | null
  career?: { id: string; name: string } | null
  contest?: { id: string; title: string } | null
  exam_board?: { id: string; name: string } | null
}

type SimulationDetailResponse = SimulationDetail | { simulation: SimulationDetail | null }

type QuestionOption = {
  id: string
  label?: string | null
  text?: string | null
  image_url?: string | null
}

type SimulationQuestion = {
  id: string
  type?: string | null
  text: string
  image_url?: string | null
  difficulty?: string | null
  answer_format?: string | null
  sequence_length?: number | null
  options: QuestionOption[]
  subject?: { id: string; name: string } | null
  exam_board?: { id: string; name: string } | null
}

type SimulationQuestionPayload = {
  position: number
  question: SimulationQuestion
}

type SimulationNextResponse = {
  next: SimulationQuestionPayload | null
}

type SimulationAnswerAttempt = {
  is_correct: boolean
  correct_option_id?: string | null
  explanation?: string | null
}

type SimulationProgressPayload = {
  status?: SimulationStatus
  answered_count?: number
  correct_count?: number
  wrong_count?: number
}

type SimulationAnswerResponse = {
  attempt?: SimulationAnswerAttempt
  next?: SimulationQuestionPayload | null
  simulation?: SimulationProgressPayload
  session?: SimulationProgressPayload
  progress?: SimulationProgressPayload
}

type SimulationFinishResponse = {
  summary?: {
    total_questions: number
    total_correct: number
    total_wrong: number
  }
  simulation?: SimulationProgressPayload
  session?: SimulationProgressPayload
}

const formatDateTime = (value?: string | null) => {
  if (!value) return "-"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "-"
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

const toSecondsLabel = (totalSec: number) => {
  const clamped = Math.max(0, Math.floor(totalSec))
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

const difficultyLabel = (difficulty?: string | null) => {
  const raw = (difficulty ?? "").toLowerCase()
  if (raw === "easy" || raw === "facil") return "Facil"
  if (raw === "medium" || raw === "medio") return "Media"
  if (raw === "hard" || raw === "dificil") return "Dificil"
  if (raw === "very_hard" || raw === "very-hard") return "Muito dificil"
  return "N/D"
}

type SequenceValue = "V" | "F"

type SequenceConfig = {
  length: number
  byOptionId: Map<string, SequenceValue[]>
}

const SEQUENCE_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]

const expandSequenceToken = (token: string): SequenceValue[] => {
  if (token === "V" || token === "T" || token === "TRUE" || token === "VERDADEIRO") return ["V"]
  if (token === "F" || token === "FALSE" || token === "FALSO") return ["F"]
  if (/^[VFT]+$/.test(token)) {
    return token.split("").map((char) => (char === "F" ? "F" : "V"))
  }
  return []
}

const normalizeSequenceTokens = (text?: string | null): SequenceValue[] | null => {
  if (!text?.trim()) return null
  const tokens = text
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  const sequence: SequenceValue[] = []
  for (const token of tokens) {
    sequence.push(...expandSequenceToken(token))
  }

  return sequence.length >= 2 ? sequence : null
}

const getSequenceConfig = (options: QuestionOption[]): SequenceConfig | null => {
  if (!options.length) return null
  const sequences = options.map((option) => normalizeSequenceTokens(option.text ?? null))
  if (sequences.some((seq) => !seq)) return null
  const length = sequences[0]?.length ?? 0
  if (!length) return null
  if (sequences.some((seq) => (seq ?? []).length !== length)) return null

  const byOptionId = new Map<string, SequenceValue[]>()
  options.forEach((option, index) => {
    const sequence = sequences[index]
    if (sequence) byOptionId.set(option.id, sequence)
  })
  return { length, byOptionId }
}

const getSequenceLabel = (index: number) => SEQUENCE_LABELS[index] ?? String(index + 1)

const extractQuestionPayload = (
  response: SimulationQuestionPayload | SimulationNextResponse | null,
): SimulationQuestionPayload | null => {
  if (!response) return null
  if ("next" in response) return response.next ?? null
  if ("question" in response && typeof response.position === "number") return response
  return null
}

const extractProgress = (response: SimulationAnswerResponse | SimulationFinishResponse | null) => {
  if (!response) return null
  if ("progress" in response && response.progress) return response.progress
  return response.simulation ?? response.session ?? null
}

export default function SimuladoExecucaoPage() {
  const params = useParams()
  const router = useRouter()
  const simulationId = typeof params?.id === "string" ? params.id : ""

  const [simulation, setSimulation] = useState<SimulationDetail | null>(null)
  const [questionPayload, setQuestionPayload] = useState<SimulationQuestionPayload | null>(null)
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [sequenceSelection, setSequenceSelection] = useState<Array<SequenceValue | null>>([])
  const [attempt, setAttempt] = useState<SimulationAnswerAttempt | null>(null)
  const [pendingNext, setPendingNext] = useState<SimulationQuestionPayload | null>(null)

  const [answeredCount, setAnsweredCount] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCount, setWrongCount] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [isQuestionLoading, setIsQuestionLoading] = useState(true)
  const [isAnswering, setIsAnswering] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [summary, setSummary] = useState<SimulationFinishResponse["summary"] | null>(null)
  const [isFinishModalOpen, setIsFinishModalOpen] = useState(false)
  const [isSummaryOpen, setIsSummaryOpen] = useState(false)

  const questionStartedAtRef = useRef<number>(Date.now())
  const timeoutHandledRef = useRef(false)

  useEffect(() => {
    timeoutHandledRef.current = false
  }, [simulation?.id])

  useEffect(() => {
    if (!simulationId) return
    let cancelled = false
    const loadSimulation = async () => {
      setIsLoading(true)
      setError(null)
      try {
        const response = await apiFetch<SimulationDetailResponse>(`/simulations/${simulationId}`)
        if (cancelled) return
        const payload = "simulation" in response ? response.simulation : response
        if (!payload) {
          setError("Simulado nao encontrado.")
          setSimulation(null)
          return
        }
        setSimulation(payload)
        setAnsweredCount(payload.answered_count ?? 0)
        setCorrectCount(payload.correct_count ?? 0)
        setWrongCount(payload.wrong_count ?? 0)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : "Falha ao carregar simulado.")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadSimulation()
    return () => {
      cancelled = true
    }
  }, [simulationId])

  const loadQuestion = async (position?: number) => {
    if (!simulationId) return
    setIsQuestionLoading(true)
    setError(null)
    try {
      const endpoint =
        typeof position === "number"
          ? `/simulations/${simulationId}/question?position=${position}`
          : `/simulations/${simulationId}/next`
      const response = await apiFetch<SimulationQuestionPayload | SimulationNextResponse>(endpoint)
      const payload = extractQuestionPayload(response)
      setQuestionPayload(payload)
      setSelectedOptionId(null)
      setAttempt(null)
      setPendingNext(null)
      questionStartedAtRef.current = Date.now()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar questao.")
    } finally {
      setIsQuestionLoading(false)
    }
  }

  useEffect(() => {
    if (!simulationId) return
    if (!simulation) return
    if (simulation.status !== "active") {
      setIsQuestionLoading(false)
      return
    }
    void loadQuestion()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulation?.id, simulation?.status])

  const totalQuestions = simulation?.total_questions ?? 0
  const currentPosition = questionPayload?.position ?? 0
  const progressValue = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0

  const [nowMs, setNowMs] = useState(() => Date.now())
  const endsAtMs = useMemo(() => (simulation ? Date.parse(simulation.ends_at) : NaN), [simulation])
  const timeLeftSec = useMemo(() => {
    if (!simulation) return 0
    if (!Number.isFinite(endsAtMs)) return 0
    return Math.max(0, Math.floor((endsAtMs - nowMs) / 1000))
  }, [endsAtMs, nowMs, simulation])

  useEffect(() => {
    if (!simulation || simulation.status !== "active" || isSummaryOpen) return
    setNowMs(Date.now())
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [simulation, isSummaryOpen])

  const derivedSummary = useMemo(() => {
    if (summary) return summary
    if (!simulation || simulation.status === "active") return null
    return {
      total_questions: totalQuestions,
      total_correct: correctCount,
      total_wrong: wrongCount,
    }
  }, [summary, simulation, totalQuestions, correctCount, wrongCount])

  const isReadOnly = simulation ? simulation.status !== "active" : false
  const isLocked = isReadOnly || isAnswering || isQuestionLoading || isFinishing

  const handleAnswer = async () => {
    if (!simulation || !questionPayload || !selectedOptionId || isAnswering || isReadOnly) return
    setIsAnswering(true)
    setError(null)
    try {
      const timeSpentSec = Math.max(1, Math.floor((Date.now() - questionStartedAtRef.current) / 1000))
      const response = await apiFetch<SimulationAnswerResponse>(`/simulations/${simulation.id}/answer`, {
        method: "POST",
        body: JSON.stringify({
          question_id: questionPayload.question.id,
          chosen_option_id: selectedOptionId,
          time_spent_sec: timeSpentSec,
        }),
      })

      const attemptPayload = response.attempt ?? { is_correct: false }
      setAttempt(attemptPayload)
      setPendingNext(response.next ?? null)
      if (attemptPayload.is_correct) setCorrectCount((value) => value + 1)
      else setWrongCount((value) => value + 1)

      const progress = extractProgress(response)
      if (progress?.answered_count !== undefined) setAnsweredCount(progress.answered_count)
      else setAnsweredCount((value) => value + 1)
      if (progress?.correct_count !== undefined) setCorrectCount(progress.correct_count)
      if (progress?.wrong_count !== undefined) setWrongCount(progress.wrong_count)
      if (progress?.status) {
        const nextStatus = progress.status
        setSimulation((current) => (current ? { ...current, status: nextStatus } : current))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao confirmar resposta.")
    } finally {
      setIsAnswering(false)
    }
  }

  const handleGoNext = async () => {
    if (!simulation || !questionPayload || isQuestionLoading) return
    if (pendingNext) {
      setQuestionPayload(pendingNext)
      setSelectedOptionId(null)
      setAttempt(null)
      setPendingNext(null)
      questionStartedAtRef.current = Date.now()
      return
    }
    if (currentPosition >= totalQuestions) return
    await loadQuestion(currentPosition + 1)
  }

  const handleGoPrev = async () => {
    if (!simulation || !questionPayload || isQuestionLoading) return
    if (currentPosition <= 1) return
    await loadQuestion(currentPosition - 1)
  }

  const handleFinish = async (reason: "MANUAL" | "TIMEOUT") => {
    if (!simulation || isFinishing) return
    setIsFinishing(true)
    setError(null)
    try {
      const response = await apiFetch<SimulationFinishResponse>(`/simulations/${simulation.id}/finish`, {
        method: "POST",
        body: JSON.stringify({
          reason,
          mark_unanswered_as_wrong: true,
        }),
      })
      const progress = extractProgress(response)
      if (progress?.status) {
        const nextStatus = progress.status
        setSimulation((current) => (current ? { ...current, status: nextStatus } : current))
      } else {
        setSimulation((current) => (current ? { ...current, status: "completed" } : current))
      }
      if (progress?.answered_count !== undefined) setAnsweredCount(progress.answered_count)
      if (progress?.correct_count !== undefined) setCorrectCount(progress.correct_count)
      if (progress?.wrong_count !== undefined) setWrongCount(progress.wrong_count)
      setSummary(response.summary ?? null)
      setIsSummaryOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao finalizar simulado.")
    } finally {
      setIsFinishing(false)
    }
  }

  useEffect(() => {
    if (!simulation || simulation.status !== "active") return
    if (timeLeftSec > 0) return
    if (timeoutHandledRef.current) return
    timeoutHandledRef.current = true
    void handleFinish("TIMEOUT")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeftSec, simulation?.status])

  const questionOptions = questionPayload?.question?.options ?? []
  const sequenceConfig = useMemo(() => getSequenceConfig(questionOptions), [questionOptions])
  const answerMode = useMemo(() => {
    const question = questionPayload?.question
    if (!question) return "single_choice"
    const rawFormat = question.answer_format?.toLowerCase()
    if (rawFormat === "true_false") return "true_false"
    if (rawFormat === "true_false_sequence") return sequenceConfig ? "sequence" : "single_choice"
    if (rawFormat === "single_choice") return "single_choice"

    const type = question.type?.toUpperCase()
    if (type === "TF" || type === "TRUE_FALSE_ITEMS") return "true_false"
    if (sequenceConfig) return "sequence"
    return "single_choice"
  }, [questionPayload?.question, sequenceConfig])
  const showAnswer = Boolean(attempt)
  const correctOptionId = attempt?.correct_option_id ?? null
  const selectedSequence = useMemo(() => {
    if (!sequenceConfig || !selectedOptionId) return null
    return sequenceConfig.byOptionId.get(selectedOptionId) ?? null
  }, [sequenceConfig, selectedOptionId])
  const correctSequence = useMemo(() => {
    if (!sequenceConfig || !correctOptionId) return null
    return sequenceConfig.byOptionId.get(correctOptionId) ?? null
  }, [sequenceConfig, correctOptionId])

  useEffect(() => {
    if (answerMode !== "sequence" || !sequenceConfig) {
      setSequenceSelection([])
      return
    }
    setSequenceSelection(Array.from({ length: sequenceConfig.length }, () => null))
    setSelectedOptionId(null)
  }, [answerMode, sequenceConfig?.length, questionPayload?.question?.id])

  const handleSequencePick = (index: number, value: SequenceValue) => {
    if (showAnswer || isReadOnly || !sequenceConfig) return
    setSequenceSelection((current) => {
      const next =
        current.length === sequenceConfig.length
          ? [...current]
          : Array.from({ length: sequenceConfig.length }, () => null)
      next[index] = value

      const filled = next.every((entry) => entry)
      if (!filled) {
        setSelectedOptionId(null)
        return next
      }

      const selectedKey = (next as SequenceValue[]).join("-")
      let matchedOptionId: string | null = null
      for (const [optionId, sequence] of sequenceConfig.byOptionId.entries()) {
        if (sequence.join("-") === selectedKey) {
          matchedOptionId = optionId
          break
        }
      }
      setSelectedOptionId(matchedOptionId)
      return next
    })
  }

  const getSequenceButtonClass = (index: number, value: SequenceValue) => {
    const base = "h-9 w-9 rounded-full border text-sm font-semibold flex items-center justify-center transition"
    const activeSequence = showAnswer && selectedSequence ? selectedSequence : sequenceSelection
    const isSelected = activeSequence[index] === value
    const isCorrectValue = !!correctSequence && correctSequence[index] === value
    const isWrongSelected =
      showAnswer && selectedSequence && selectedSequence[index] === value && !isCorrectValue

    if (showAnswer && isCorrectValue) return `${base} bg-emerald-500 text-white border-emerald-500`
    if (showAnswer && isWrongSelected) return `${base} bg-red-500 text-white border-red-500`
    if (!showAnswer && isSelected) return `${base} bg-brand-gradient text-white border-[rgba(79,107,255,0.4)]`
    return `${base} bg-[color:var(--ds-surface-2)] text-muted border-border`
  }

  const optionsWrapperClass = answerMode === "true_false" ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"
  const isSequenceComplete =
    answerMode === "sequence" && sequenceConfig
      ? sequenceSelection.length === sequenceConfig.length && sequenceSelection.every(Boolean)
      : true
  const canConfirm = Boolean(selectedOptionId) && (answerMode !== "sequence" || isSequenceComplete)

  const questionTitle = questionPayload?.question?.exam_board?.name ?? simulation?.exam_board?.name ?? "Banca"
  const subjectTitle = questionPayload?.question?.subject?.name ?? "Conteudo"
  const questionImageUrl = questionPayload?.question?.image_url?.trim()
    ? questionPayload.question.image_url.trim()
    : null

  const timeBadgeClass =
    timeLeftSec <= 60
      ? "bg-red-100 text-red-700"
      : timeLeftSec <= 5 * 60
        ? "bg-amber-100 text-amber-800"
        : "bg-[color:var(--ds-surface-2)] text-muted"

  const summaryPercent =
    derivedSummary && derivedSummary.total_questions > 0
      ? Math.round((derivedSummary.total_correct / derivedSummary.total_questions) * 100)
      : 0

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      <header className="rounded-2xl border border-border bg-[linear-gradient(120deg,rgba(79,107,255,0.10),rgba(122,77,255,0.08),rgba(255,255,255,0.6))] p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Button variant="ghost" size="sm" className="w-fit px-2 text-muted" onClick={() => router.push("/simulados")}>
              <ArrowLeft className="h-4 w-4" />
              Voltar aos simulados
            </Button>
            <div className="text-small text-muted flex items-center gap-2">
              <Timer className="h-4 w-4" />
              Execucao do simulado
            </div>
            <h1 className="font-display text-title text-text">
              {simulation?.career?.name ?? simulation?.contest?.title ?? "Simulado em andamento"}
            </h1>
            <p className="text-small text-muted">
              {simulation ? `Iniciado em ${formatDateTime(simulation.started_at)}.` : "Carregando simulado..."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline" className="bg-white text-muted border-border">
              Questao {currentPosition || "--"}/{totalQuestions || "--"}
            </Badge>
            <Badge variant="secondary" className={cn("rounded-full px-3 py-1 text-ui font-semibold", timeBadgeClass)}>
              <Clock className="h-4 w-4" />
              {toSecondsLabel(timeLeftSec)}
            </Badge>
            <Button
              variant="outline"
              className="border-brand-blue/30 text-brand-blue hover:text-brand-blue"
              onClick={() => setIsFinishModalOpen(true)}
              disabled={isReadOnly || isFinishing}
            >
              <Flag className="h-4 w-4" />
              Finalizar simulado
            </Button>
          </div>
        </div>
      </header>

      {error ? (
        <div className="mt-4 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
          {error}
        </div>
      ) : null}

      <section className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="h-1 bg-brand-gradient" />
            <CardContent className="p-6 space-y-6">
              {isQuestionLoading || isLoading ? (
                <div className="space-y-4 animate-pulse">
                  <div className="h-5 w-40 rounded bg-[color:var(--ds-surface-2)]" />
                  <div className="h-4 w-64 rounded bg-[color:var(--ds-surface-2)]" />
                  <div className="h-28 w-full rounded-xl bg-[color:var(--ds-surface-2)]" />
                  <div className="grid gap-3">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={`option-skeleton-${idx}`} className="h-16 rounded-xl bg-[color:var(--ds-surface-2)]" />
                    ))}
                  </div>
                </div>
              ) : questionPayload ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="bg-[color:var(--ds-surface-2)] border-border text-muted">
                      {questionTitle}
                    </Badge>
                    <Badge variant="outline" className="bg-[color:var(--ds-surface-2)] border-border text-muted">
                      {subjectTitle}
                    </Badge>
                    <Badge variant="outline" className="bg-[color:var(--ds-surface-2)] border-border text-muted">
                      {difficultyLabel(questionPayload.question.difficulty)}
                    </Badge>
                  </div>

                  <div className="space-y-2">
                    <div className="text-small text-muted">Questao {currentPosition}</div>
                    <div className="text-text text-base leading-relaxed whitespace-pre-line">
                      {questionPayload.question.text}
                    </div>
                    {questionImageUrl ? (
                      <img
                        src={questionImageUrl}
                        alt={`Imagem da questao ${currentPosition}`}
                        loading="lazy"
                        className="max-h-[28rem] w-auto max-w-full rounded-lg border border-border object-contain"
                      />
                    ) : null}
                  </div>

                  {answerMode === "sequence" && sequenceConfig ? (
                    <div className="space-y-3">
                      {Array.from({ length: sequenceConfig.length }).map((_, index) => (
                        <div
                          key={`sequence-item-${index}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-border p-4"
                        >
                          <span className="text-small font-semibold text-muted">Item {getSequenceLabel(index)}</span>
                          <div className="flex items-center gap-2">
                            {("V F".split(" ") as SequenceValue[]).map((value) => (
                              <button
                                key={`${index}-${value}`}
                                type="button"
                                disabled={showAnswer || isReadOnly}
                                onClick={() => handleSequencePick(index, value)}
                                className={getSequenceButtonClass(index, value)}
                              >
                                {value}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={optionsWrapperClass}>
                      {questionOptions.map((option, index) => {
                        const optionLabel = option.label?.trim() || String.fromCharCode(65 + index)
                        const isSelected = selectedOptionId === option.id
                        const isCorrect = Boolean(correctOptionId && option.id === correctOptionId)
                        const isWrongSelected = Boolean(
                          showAnswer && isSelected && correctOptionId && option.id !== correctOptionId
                        )

                        return (
                          <button
                            key={option.id}
                            type="button"
                            disabled={showAnswer || isReadOnly}
                            onClick={() => setSelectedOptionId(option.id)}
                            className={cn(
                              "w-full rounded-2xl border px-4 py-4 text-left transition",
                              isSelected
                                ? "border-[rgba(79,107,255,0.5)] bg-[rgba(79,107,255,0.08)]"
                                : "border-border",
                              !showAnswer && !isReadOnly ? "hover:bg-[color:var(--ds-surface-2)]" : null,
                              showAnswer && isCorrect ? "border-emerald-400 bg-emerald-50" : null,
                              showAnswer && isWrongSelected ? "border-red-400 bg-red-50" : null,
                              showAnswer && !isCorrect && !isWrongSelected ? "opacity-70" : null,
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={cn(
                                  "h-8 w-8 rounded-full flex items-center justify-center text-sm font-semibold shrink-0",
                                  showAnswer && isCorrect ? "bg-emerald-500 text-white" : null,
                                  showAnswer && isWrongSelected ? "bg-red-500 text-white" : null,
                                  !showAnswer && isSelected ? "bg-brand-gradient text-white" : null,
                                  (!showAnswer && !isSelected) || (showAnswer && !isCorrect && !isWrongSelected)
                                    ? "bg-[color:var(--ds-surface-2)] text-muted"
                                    : null,
                                )}
                              >
                                {optionLabel}
                              </div>
                              <div className="min-w-0 flex-1 space-y-2 pt-1">
                                {option.text?.trim() ? (
                                  <div className="text-small text-text leading-relaxed whitespace-pre-line">{option.text}</div>
                                ) : null}
                                {option.image_url?.trim() ? (
                                  <img
                                    src={option.image_url.trim()}
                                    alt={`Alternativa ${optionLabel}`}
                                    loading="lazy"
                                    className="max-h-72 max-w-full rounded-lg border border-border object-contain"
                                  />
                                ) : null}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {!showAnswer ? (
                    <Button
                      onClick={() => void handleAnswer()}
                      disabled={!canConfirm || isAnswering || isReadOnly}
                      className="w-full"
                    >
                      {isAnswering ? <Loader2 className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                      {isAnswering ? "Confirmando..." : "Confirmar resposta"}
                    </Button>
                  ) : (
                    <div
                      className={cn(
                        "rounded-xl border px-4 py-3 text-small",
                        attempt?.is_correct
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-red-200 bg-red-50 text-red-700",
                      )}
                    >
                      {attempt?.is_correct ? "Resposta correta. Continue." : "Resposta incorreta. Continue."}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-small text-muted">
                  Nenhuma questao disponivel. Verifique se o simulado foi finalizado.
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" onClick={() => void handleGoPrev()} disabled={currentPosition <= 1 || isLocked}>
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <div className="text-small text-muted">
              Questao {currentPosition || "--"} de {totalQuestions || "--"}
            </div>
            <Button
              onClick={() => void handleGoNext()}
              disabled={!attempt || currentPosition >= totalQuestions || isLocked}
            >
              Proxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-small text-muted">Progresso</div>
                <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
                  {answeredCount}/{totalQuestions}
                </Badge>
              </div>
              <Progress value={progressValue} />
              <div className="grid gap-2 text-xs text-muted">
                <div className="flex items-center justify-between">
                  <span>Acertos</span>
                  <span className="font-semibold text-emerald-600">{correctCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Erros</span>
                  <span className="font-semibold text-red-600">{wrongCount}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4">
              <div className="text-small text-muted">Resumo do simulado</div>
              <div className="grid gap-2 text-sm text-text">
                <div className="flex items-center justify-between">
                  <span>Duracao</span>
                  <span className="font-semibold">{simulation?.duration_min ?? "--"} min</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Inicio</span>
                  <span className="font-semibold">{formatDateTime(simulation?.started_at)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Termino</span>
                  <span className="font-semibold">{formatDateTime(simulation?.ends_at)}</span>
                </div>
              </div>
              <Separator />
              <div className="space-y-2 text-sm text-muted">
                <div className="flex items-center justify-between">
                  <span>Concurso</span>
                  <span className="font-semibold text-text">{simulation?.contest?.title ?? "-"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Banca</span>
                  <span className="font-semibold text-text">{simulation?.exam_board?.name ?? "-"}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {derivedSummary ? (
            <Card className="border-emerald-200">
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  Simulado finalizado
                </div>
                <div className="grid gap-2 text-sm text-muted">
                  <div className="flex items-center justify-between">
                    <span>Acertos</span>
                    <span className="font-semibold text-text">{derivedSummary.total_correct}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Erros</span>
                    <span className="font-semibold text-text">{derivedSummary.total_wrong}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>% Geral</span>
                    <span className="font-semibold text-text">{summaryPercent}%</span>
                  </div>
                </div>
                <Button onClick={() => router.push("/simulados")} className="w-full">
                  Voltar ao dashboard
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </section>

      {isFinishModalOpen ? (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setIsFinishModalOpen(false)}
          />
          <Card className="relative w-full max-w-md border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(245,158,11,1),rgba(249,115,22,1))]" />
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[rgba(245,158,11,0.14)] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[rgba(180,83,9,1)]" />
                </div>
                <div className="flex-1">
                  <div className="font-display text-h6 text-text">Finalizar simulado?</div>
                  <div className="mt-1 text-small text-muted">
                    Ao finalizar, questoes nao respondidas serao contabilizadas como erradas.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="text-muted hover:text-text"
                  onClick={() => setIsFinishModalOpen(false)}
                  disabled={isFinishing}
                >
                  Cancelar
                </Button>
                <Button type="button" onClick={() => void handleFinish("MANUAL")} disabled={isFinishing}>
                  {isFinishing ? <Loader2 className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
                  Finalizar agora
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {isSummaryOpen && derivedSummary ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" aria-hidden="true" />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(16,185,129,1),rgba(34,197,94,1))]" />
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="font-display text-h6 text-text">Resumo do simulado</span>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setIsSummaryOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid gap-3 text-sm text-muted">
                <div className="flex items-center justify-between">
                  <span>Total</span>
                  <span className="font-semibold text-text">{derivedSummary.total_questions}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Acertos</span>
                  <span className="font-semibold text-emerald-600">{derivedSummary.total_correct}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Erros</span>
                  <span className="font-semibold text-red-600">{derivedSummary.total_wrong}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>% Geral</span>
                  <span className="font-semibold text-text">{summaryPercent}%</span>
                </div>
              </div>
              <Separator />
              <div className="flex flex-wrap gap-3 justify-end">
                <Button variant="outline" onClick={() => setIsSummaryOpen(false)}>
                  Revisar questoes
                </Button>
                <Button onClick={() => router.push("/simulados")}>Voltar ao dashboard</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </main>
  )
}
