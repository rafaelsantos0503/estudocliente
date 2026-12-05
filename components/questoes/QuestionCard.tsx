"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { CheckCircle2, Clock, Lightbulb, NotebookPen, Star, XCircle } from "lucide-react"

export type QuestionOption = {
  id: string
  label: string
  text?: string | null
  image_url?: string | null
}

export type QuestionData = {
  id: string
  type?: string | null
  text: string
  image_url?: string | null
  answer_format?: string | null
  sequence_length?: number | null
  options: QuestionOption[]
  subject?: { id: string; name: string } | null
  contest?: { id: string; title: string } | null
  is_ai_generated?: boolean | null
}

export type AttemptResult = {
  attempt_id: string
  is_correct: boolean
  correct_option_id?: string | null
  explanation?: string | null
  explanation_image_url?: string | null
}

type QuestionCardProps = {
  questionNumber: number
  totalQuestions?: number
  question: QuestionData | null
  selectedOptionId: string | null
  onSelectOption: (optionId: string | null) => void
  onConfirm: () => void
  isConfirming?: boolean
  attempt: AttemptResult | null
  isSimulation?: boolean
  examBoardLabel?: string | null
  contestLabel?: string | null
  subjectLabel?: string | null
  timeLeftLabel?: string | null
  onCreateNoteFromQuestion?: () => void
  onToggleFavoriteQuestion?: () => void
  isQuestionFavorite?: boolean
  previewMode?: boolean
  hideConfirmAction?: boolean
  postAnswerAction?: {
    label: string
    onClick: () => void
    disabled?: boolean
  }
}

type SequenceValue = "V" | "F"

type SequenceConfig = {
  length: number
  byOptionId: Map<string, SequenceValue[]>
}

type SequenceOption = QuestionOption & {
  sequence: SequenceValue[]
}

const SEQUENCE_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]

const parseSequenceText = (text: string) => {
  const parts = text.split(/\(\s*\)\s*/g)
  if (parts.length <= 1) return null
  const intro = parts[0]?.trim() ?? ""
  const items = parts
    .slice(1)
    .map((part) => part.trim())
    .filter(Boolean)
  if (!intro && items.length === 0) return null
  return { intro, items }
}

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
  if (sequences.some((seq) => (seq ?? []).length != length)) return null

  const byOptionId = new Map<string, SequenceValue[]>()
  options.forEach((option, index) => {
    const sequence = sequences[index]
    if (sequence) byOptionId.set(option.id, sequence)
  })
  return { length, byOptionId }
}

const getSequenceLabel = (index: number) => SEQUENCE_LABELS[index] ?? String(index + 1)

export function QuestionCard({
  questionNumber,
  totalQuestions,
  question,
  selectedOptionId,
  onSelectOption,
  onConfirm,
  isConfirming,
  attempt,
  isSimulation,
  examBoardLabel,
  contestLabel,
  subjectLabel,
  timeLeftLabel,
  onCreateNoteFromQuestion,
  onToggleFavoriteQuestion,
  isQuestionFavorite,
  previewMode = false,
  hideConfirmAction = false,
  postAnswerAction,
}: QuestionCardProps) {
  const showAnswer = !!attempt
  const correctOptionId = attempt?.correct_option_id ?? null
  const questionCountLabel = totalQuestions
    ? `Questão ${questionNumber} de ${totalQuestions}`
    : `Questão ${questionNumber}`

  const sequenceConfig = useMemo(() => {
    if (!question) return null
    return getSequenceConfig(question.options ?? [])
  }, [question?.id, question?.options])

  const sequenceText = useMemo(() => {
    if (!question?.text) return null
    return parseSequenceText(question.text)
  }, [question?.text])

  const answerMode = useMemo(() => {
    if (!question) return "single_choice"
    const rawFormat = question.answer_format?.toLowerCase()
    if (rawFormat === "true_false") return "true_false"
    if (rawFormat === "true_false_sequence") return sequenceConfig ? "sequence" : "single_choice"
    if (rawFormat === "single_choice") return "single_choice"

    const type = question.type?.toUpperCase()
    if (type === "TF" || type === "TRUE_FALSE_ITEMS") return "true_false"
    if (sequenceConfig) return "sequence"
    return "single_choice"
  }, [question, sequenceConfig])

  const questionIntro =
    answerMode === "sequence" && sequenceText
      ? sequenceText.intro
      : question?.text ?? "Aplique filtros ou peça uma questão aleatória para começar."

  const questionImageUrl = question?.image_url?.trim() ? question.image_url.trim() : null
  const explanationImageUrl = attempt?.explanation_image_url?.trim() ? attempt.explanation_image_url.trim() : null
  const [isQuestionImageBroken, setIsQuestionImageBroken] = useState(false)

  useEffect(() => {
    setIsQuestionImageBroken(false)
  }, [question?.id, questionImageUrl])

  const sequenceItems = useMemo(() => {
    if (!sequenceText?.items) return []
    if (!sequenceConfig?.length) return sequenceText.items
    return sequenceText.items.slice(0, sequenceConfig.length)
  }, [sequenceConfig?.length, sequenceText?.items])

  const [sequenceSelection, setSequenceSelection] = useState<Array<SequenceValue | null>>([])
  const sequenceOptions = useMemo<SequenceOption[]>(() => {
    if (!sequenceConfig || !question?.options?.length) return []
    return question.options
      .map((option) => {
        const sequence = sequenceConfig.byOptionId.get(option.id)
        if (!sequence) return null
        return { ...option, sequence }
      })
      .filter((option): option is SequenceOption => Boolean(option))
  }, [question?.options, sequenceConfig])
  const isSequenceLocked = sequenceOptions.length > 0

  useEffect(() => {
    if (answerMode !== "sequence" || !sequenceConfig) {
      setSequenceSelection([])
      return
    }
    setSequenceSelection(Array.from({ length: sequenceConfig.length }, () => null))
    onSelectOption(null)
  }, [answerMode, sequenceConfig?.length, question?.id, onSelectOption])

  useEffect(() => {
    if (answerMode !== "sequence" || !sequenceConfig) return
    if (!selectedOptionId) return
    const sequence = sequenceConfig.byOptionId.get(selectedOptionId)
    if (!sequence) return
    setSequenceSelection((current) => {
      if (
        current.length === sequence.length &&
        current.every((value, index) => value === sequence[index])
      ) {
        return current
      }
      return [...sequence]
    })
  }, [answerMode, selectedOptionId, sequenceConfig])

  const selectedSequence = useMemo(() => {
    if (!sequenceConfig || !selectedOptionId) return null
    return sequenceConfig.byOptionId.get(selectedOptionId) ?? null
  }, [sequenceConfig, selectedOptionId])

  const correctSequence = useMemo(() => {
    if (!sequenceConfig || !correctOptionId) return null
    return sequenceConfig.byOptionId.get(correctOptionId) ?? null
  }, [sequenceConfig, correctOptionId])

  const getOptionStyle = (optionId: string) => {
    if (!showAnswer) {
      return selectedOptionId === optionId
        ? "border-[rgba(79,107,255,0.40)] bg-[rgba(79,107,255,0.10)] ring-2 ring-[rgba(79,107,255,0.22)]"
        : "border-border hover:border-border hover:bg-[color:var(--ds-surface-2)]"
    }

    if (correctOptionId && optionId === correctOptionId) {
      return "border-emerald-400 bg-emerald-50 dark:border-emerald-400/60 dark:bg-emerald-950/45"
    }
    if (selectedOptionId === optionId && correctOptionId && optionId != correctOptionId)
      return "border-red-400 bg-red-50 dark:border-red-400/60 dark:bg-red-950/40"
    return "border-border opacity-75"
  }

  const renderOptionContent = (option: QuestionOption) => {
    const optionText = option.text?.trim() ?? ""
    const optionImageUrl = option.image_url?.trim() ? option.image_url.trim() : null
    return (
      <div className="min-w-0 flex-1 space-y-2 pt-1">
        {optionText ? <div className="text-text text-small leading-relaxed whitespace-pre-line">{optionText}</div> : null}
        {optionImageUrl ? (
          <img
            src={optionImageUrl}
            alt={`Alternativa ${option.label.toUpperCase()}`}
            loading="lazy"
            className="max-h-72 max-w-full rounded-lg border border-border object-contain"
          />
        ) : null}
      </div>
    )
  }

  const handleSequencePick = (index: number, value: SequenceValue) => {
    if (showAnswer || previewMode || !question || !sequenceConfig || isSequenceLocked) return
    setSequenceSelection((current) => {
      const next =
        current.length === sequenceConfig.length
          ? [...current]
          : Array.from({ length: sequenceConfig.length }, () => null)
      next[index] = value

      const filled = next.every((entry) => entry)
      if (!filled) return next
      return next
    })
  }

  const handleSequenceOptionPick = (optionId: string) => {
    if (showAnswer || previewMode || !sequenceConfig) return
    const sequence = sequenceConfig.byOptionId.get(optionId)
    if (!sequence) return
    setSequenceSelection([...sequence])
    onSelectOption(optionId)
  }

  const getSequenceButtonClass = (index: number, value: SequenceValue) => {
    const base = "h-9 w-9 rounded-full border text-sm font-semibold flex items-center justify-center transition"
    const lockClass = isSequenceLocked && !showAnswer ? " cursor-not-allowed" : ""
    const activeSequence = showAnswer && selectedSequence ? selectedSequence : sequenceSelection
    const isSelected = activeSequence[index] === value
    const isCorrectValue = !!correctSequence && correctSequence[index] === value
    const isWrongSelected =
      showAnswer && selectedSequence && selectedSequence[index] === value && !isCorrectValue

    if (showAnswer && isCorrectValue) return `${base} bg-emerald-500 text-white border-emerald-500${lockClass}`
    if (showAnswer && isWrongSelected) return `${base} bg-red-500 text-white border-red-500${lockClass}`
    if (!showAnswer && isSelected) return `${base} bg-brand-gradient text-white border-[rgba(79,107,255,0.4)]${lockClass}`
    return `${base} bg-[color:var(--ds-surface-2)] text-muted border-border${lockClass}`
  }

  const optionsWrapperClass = answerMode === "true_false" ? "grid gap-3 sm:grid-cols-2" : "space-y-3"
  const effectiveSelectedOptionId = selectedOptionId
  const isSequenceComplete =
    answerMode === "sequence" && sequenceConfig
      ? sequenceSelection.length === sequenceConfig.length && sequenceSelection.every(Boolean)
      : true
  const canConfirm =
    !!question && !!effectiveSelectedOptionId && (answerMode !== "sequence" || isSequenceComplete) && !isConfirming

  const MetaChip = ({ label, value }: { label: string; value?: string | null }) => {
    if (!value?.trim()) return null

    return (
      <div className="inline-flex min-w-0 items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</span>
        <Badge
          variant="outline"
          className="min-w-0 max-w-[220px] bg-[color:var(--ds-surface-2)] border-border text-text sm:max-w-[320px]"
          title={value}
        >
          <span className="truncate font-semibold">{value}</span>
        </Badge>
      </div>
    )
  }

  return (
    <Card className="border-0 shadow-md bg-surface overflow-hidden">
      <div className="h-1 bg-brand-gradient" />
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-5 gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="font-semibold text-text">{questionCountLabel}</h3>
            <MetaChip label="Concurso" value={contestLabel} />
            <MetaChip label="Matéria" value={subjectLabel} />
          </div>

          {timeLeftLabel || (question && (onCreateNoteFromQuestion || onToggleFavoriteQuestion)) ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {question && onToggleFavoriteQuestion ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onToggleFavoriteQuestion}
                  aria-pressed={Boolean(isQuestionFavorite)}
                  className={
                    isQuestionFavorite
                      ? "border-[rgba(245,158,11,0.45)] bg-[rgba(245,158,11,0.14)] text-[rgba(146,64,14,1)] hover:bg-[rgba(245,158,11,0.22)]"
                      : undefined
                  }
                >
                  <Star
                    className={`h-4 w-4 ${
                      isQuestionFavorite ? "fill-[rgba(245,158,11,1)] text-[rgba(245,158,11,1)]" : ""
                    }`}
                  />
                  <span className="hidden sm:inline">{isQuestionFavorite ? "Favoritada" : "Favoritar"}</span>
                  <span className="sm:hidden">Favoritar</span>
                </Button>
              ) : null}

              {question && onCreateNoteFromQuestion ? (
                <Button type="button" variant="outline" size="sm" onClick={onCreateNoteFromQuestion}>
                  <NotebookPen className="h-4 w-4" />
                  <span className="hidden sm:inline">Criar anotação desta questão</span>
                  <span className="sm:hidden">Anotação</span>
                </Button>
              ) : null}

              {timeLeftLabel ? (
              <div className="flex items-center gap-1.5 timer-blink px-3 py-1.5 rounded-full">
                <Clock className="w-4 h-4" />
                <span className="text-ui font-semibold">{timeLeftLabel}</span>
              </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {questionIntro ? (
          <div className="mb-6">
            <p className="text-text leading-relaxed whitespace-pre-line">{questionIntro}</p>
            {questionImageUrl && !isQuestionImageBroken ? (
              <img
                src={questionImageUrl}
                alt={`Imagem da questão ${questionNumber}`}
                loading="lazy"
                onError={() => setIsQuestionImageBroken(true)}
                className="mt-3 block max-h-[28rem] w-auto max-w-full rounded-lg border border-border object-contain mx-auto"
              />
            ) : null}
            {questionImageUrl && isQuestionImageBroken ? (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-small text-amber-800 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100">
                Não foi possível carregar a imagem desta questão.
              </div>
            ) : null}
          </div>
        ) : null}

        {answerMode === "sequence" && sequenceConfig ? (
          <div className="space-y-3 mb-6">
            {Array.from({ length: sequenceConfig.length }).map((_, index) => (
              <div
                key={`sequence-item-${index}`}
                className="flex flex-col gap-3 rounded-xl border-2 border-border p-4 md:flex-row md:items-center md:justify-between"
              >
                <div className="space-y-1 text-left">
                  {sequenceItems[index] ? (
                    <p className="text-small text-text leading-relaxed">{sequenceItems[index]}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 md:ml-6">
                  {("V F".split(" ") as SequenceValue[]).map((value) => (
                    <button
                      key={`${index}-${value}`}
                      type="button"
                      disabled={showAnswer || previewMode || !question || isSequenceLocked}
                      onClick={() => handleSequencePick(index, value)}
                      className={getSequenceButtonClass(index, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {sequenceOptions.length ? (
              <div className="space-y-3 pt-2">
                <p className="text-xs font-semibold text-muted">Alternativas</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {sequenceOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      disabled={showAnswer || previewMode || !question}
                      onClick={() => handleSequenceOptionPick(option.id)}
                      className={cnOptionButton(getOptionStyle(option.id))}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={cnOptionPill({
                            showAnswer,
                            isCorrect: !!correctOptionId && option.id === correctOptionId,
                            isSelected: effectiveSelectedOptionId === option.id,
                            isWrongSelected:
                              !!correctOptionId &&
                              effectiveSelectedOptionId === option.id &&
                              option.id !== correctOptionId,
                          })}
                        >
                          {option.label.toUpperCase()}
                        </div>
                        {renderOptionContent(option)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className={`${optionsWrapperClass} mb-6`}>
            {(question?.options ?? []).map((option) => (
              <button
                key={option.id}
                onClick={() => (showAnswer ? null : onSelectOption(option.id))}
                disabled={showAnswer || previewMode || !question}
                className={cnOptionButton(getOptionStyle(option.id))}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={cnOptionPill({
                      showAnswer,
                      isCorrect: !!correctOptionId && option.id === correctOptionId,
                      isSelected: selectedOptionId === option.id,
                      isWrongSelected: !!correctOptionId && selectedOptionId === option.id && option.id !== correctOptionId,
                    })}
                  >
                    {showAnswer && correctOptionId && option.id === correctOptionId ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : showAnswer && selectedOptionId === option.id && correctOptionId && option.id !== correctOptionId ? (
                      <XCircle className="w-5 h-5" />
                    ) : (
                      option.label.toUpperCase()
                    )}
                  </div>
                  {renderOptionContent(option)}
                </div>
              </button>
            ))}
          </div>
        )}

        {previewMode ? null : !showAnswer ? (
          hideConfirmAction ? null : (
            <Button
              onClick={onConfirm}
              disabled={!canConfirm}
              className="w-full h-11 bg-brand-gradient shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isConfirming ? "Confirmando..." : "Confirmar resposta"}
            </Button>
          )
        ) : (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-xl ${
                attempt?.is_correct
                  ? "bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/45 dark:border-emerald-400/35"
                  : "bg-red-50 border border-red-200 dark:bg-red-950/40 dark:border-red-400/35"
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                {attempt?.is_correct ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
                    <span className="font-semibold text-emerald-700 dark:text-emerald-200">Resposta correta!</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-red-600 dark:text-red-300" />
                    <span className="font-semibold text-red-700 dark:text-red-200">Resposta incorreta</span>
                  </>
                )}
              </div>
              <p
                className={
                  attempt?.is_correct
                    ? "text-small text-emerald-800/90 dark:text-emerald-100/90"
                    : "text-small text-red-800/90 dark:text-red-100/90"
                }
              >
                {attempt?.explanation ?? "Resposta registrada."}
              </p>
              {explanationImageUrl ? (
                <img
                  src={explanationImageUrl}
                  alt="Imagem da explicação"
                  loading="lazy"
                  className="mx-auto mt-3 block max-h-[28rem] w-auto max-w-full rounded-lg border border-border object-contain"
                />
              ) : null}
            </div>

            {attempt?.explanation ? null : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-950/45 dark:border-amber-400/35">
                <div className="flex items-center gap-2 mb-2">
                  <Lightbulb className="w-5 h-5 text-amber-700 dark:text-amber-300" />
                  <span className="font-semibold text-amber-800 dark:text-amber-200">Dica</span>
                </div>
                <p className="text-small text-amber-800/90 dark:text-amber-100/90">
                  Use os filtros para focar nos temas mais recorrentes.
                </p>
              </div>
            )}

            {postAnswerAction ? (
              <Button
                type="button"
                className="w-full h-11 bg-brand-gradient shadow-md"
                onClick={postAnswerAction.onClick}
                disabled={postAnswerAction.disabled}
              >
                {postAnswerAction.label}
              </Button>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function cnOptionButton(extra: string) {
  return `w-full text-left p-4 rounded-xl border-2 transition-all duration-200 ${extra}`
}

function cnOptionPill({
  showAnswer,
  isCorrect,
  isSelected,
  isWrongSelected,
}: {
  showAnswer: boolean
  isCorrect: boolean
  isSelected: boolean
  isWrongSelected: boolean
}) {
  const base = "w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold shrink-0"

  if (showAnswer && isCorrect) return `${base} bg-emerald-500 text-white`
  if (showAnswer && isWrongSelected) return `${base} bg-red-500 text-white`
  if (!showAnswer && isSelected) return `${base} bg-brand-gradient text-white`

  return `${base} bg-[color:var(--ds-surface-2)] text-muted`
}
