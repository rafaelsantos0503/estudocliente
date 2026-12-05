"use client"

import { useEffect, useRef, useState } from "react"
import { Clock, NotebookPen, Star, CheckCircle2, XCircle, Ellipsis, Scissors } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/cn"
import type { QuestionData, AttemptResult } from "@/components/questoes/QuestionCard"
import { QuestionOriginBadge } from "@/components/questoes/QuestionOriginBadge"

type SessionQuestionCardProps = {
  questionNumber: number
  totalQuestions?: number
  question: QuestionData | null
  selectedOptionId: string | null
  attempt: AttemptResult | null
  timeLeftLabel?: string | null
  isFavorited?: boolean
  showSubject?: boolean
  onSelectOption: (optionId: string) => void
  onToggleFavorite?: () => void
  onCreateNote?: () => void
}

export function SessionQuestionCard({
  questionNumber,
  totalQuestions,
  question,
  selectedOptionId,
  attempt,
  timeLeftLabel,
  isFavorited = false,
  showSubject = true,
  onSelectOption,
  onToggleFavorite,
  onCreateNote,
}: SessionQuestionCardProps) {
  const isAnswered = Boolean(attempt)
  const correctOptionId = attempt?.correct_option_id ?? null
  const explanationImageUrl = attempt?.explanation_image_url?.trim() ? attempt.explanation_image_url.trim() : null
  const currentLabel = String(questionNumber).padStart(2, "0")
  const feedbackRef = useRef<HTMLDivElement | null>(null)
  const lastAttemptIdRef = useRef<string | null>(null)
  const mobileActionsRef = useRef<HTMLDivElement | null>(null)
  const [isMobileActionsOpen, setIsMobileActionsOpen] = useState(false)
  const [eliminatedOptionIds, setEliminatedOptionIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    setEliminatedOptionIds(new Set())
  }, [question?.id])

  useEffect(() => {
    const attemptId = attempt?.attempt_id ?? null
    if (!attemptId) {
      lastAttemptIdRef.current = null
      return
    }
    if (lastAttemptIdRef.current === attemptId) return
    lastAttemptIdRef.current = attemptId

    const feedbackNode = feedbackRef.current
    if (!feedbackNode) return

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false
    const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth"

    const scrollFeedbackIntoView = () => {
      const node = feedbackRef.current
      if (!node) return

      const viewportHeight = window.innerHeight || document.documentElement.clientHeight
      const topPill = document.querySelector<HTMLElement>('[data-qs-top-pill="true"]')
      const actionBar = document.querySelector<HTMLElement>('[data-qs-action-bar="true"]')
      const topInset = 16 + (topPill?.offsetHeight ?? 0) + 8
      const bottomInset = 12 + (actionBar?.offsetHeight ?? 0) + 8
      const visibleTop = topInset
      const visibleBottom = viewportHeight - bottomInset
      const rect = node.getBoundingClientRect()
      const fullyVisible = rect.top >= visibleTop && rect.bottom <= visibleBottom
      if (fullyVisible) return

      const availableHeight = Math.max(120, visibleBottom - visibleTop)
      let targetTop = window.scrollY + rect.top - visibleTop

      if (rect.height < availableHeight) {
        const centerOffset = (availableHeight - rect.height) / 2
        targetTop = window.scrollY + rect.top - (visibleTop + centerOffset)
      }

      window.scrollTo({
        top: Math.max(0, Math.round(targetTop)),
        behavior,
      })
    }

    const rafId = window.requestAnimationFrame(() => {
      scrollFeedbackIntoView()
      window.setTimeout(() => {
        scrollFeedbackIntoView()
        feedbackNode.focus({ preventScroll: true })
      }, prefersReducedMotion ? 0 : 180)
    })

    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [attempt?.attempt_id])

  useEffect(() => {
    if (!isMobileActionsOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!mobileActionsRef.current) return
      if (mobileActionsRef.current.contains(event.target as Node)) return
      setIsMobileActionsOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileActionsOpen(false)
      }
    }

    window.addEventListener("pointerdown", handlePointerDown)
    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown)
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [isMobileActionsOpen])

  return (
    <div className="w-full">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <span className="font-sans text-2xl font-bold text-foreground">{currentLabel}</span>
              <span className="text-muted-foreground">/</span>
              <span className="font-sans text-sm text-muted-foreground">{totalQuestions ?? "--"}</span>
              <QuestionOriginBadge isAiGenerated={question?.is_ai_generated} />
              {showSubject && question?.subject?.name ? (
                <span
                  title={question.subject.name}
                  className="hidden rounded border border-border bg-secondary px-2 py-0.5 font-sans text-xs uppercase tracking-wider sm:inline-flex"
                >
                  {question.subject.name}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2 sm:hidden">
              {timeLeftLabel ? (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-sans text-xs">{timeLeftLabel}</span>
                </div>
              ) : null}

              <div className="relative" ref={mobileActionsRef}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Ações da questão"
                  aria-haspopup="menu"
                  aria-expanded={isMobileActionsOpen}
                  onClick={() => setIsMobileActionsOpen((prev) => !prev)}
                  className="h-8 w-8 rounded-md border border-border bg-[color:var(--ds-surface)] text-text hover:bg-[color:var(--ds-surface-2)]"
                >
                  <Ellipsis className="h-4 w-4" />
                </Button>

                {isMobileActionsOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+8px)] z-20 w-44 rounded-lg border border-border bg-[color:var(--ds-surface)] p-1 shadow-lg"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMobileActionsOpen(false)
                        onToggleFavorite?.()
                      }}
                    disabled={!onToggleFavorite}
                    className={cn(
                      "flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-text transition",
                      "hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-50",
                    )}
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        isFavorited && "fill-[rgba(245,158,11,1)] text-[rgba(245,158,11,1)]",
                      )}
                    />
                    Favoritar
                  </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMobileActionsOpen(false)
                        onCreateNote?.()
                      }}
                      disabled={!onCreateNote}
                      className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-text transition hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <NotebookPen className="h-3.5 w-3.5" />
                      Anotar
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {showSubject && question?.subject?.name ? (
            <div className="flex justify-center sm:hidden">
                <span
                  title={question.subject.name}
                  className="inline-block max-w-[calc(100vw-6rem)] truncate rounded border border-border bg-secondary px-2 py-0.5 text-center font-sans text-xs uppercase tracking-wider"
                >
                  {question.subject.name}
                </span>
            </div>
          ) : null}

          <div className="hidden flex-wrap items-center gap-1.5 sm:shrink-0 sm:flex">
            <Button
              variant={isFavorited ? "outline" : "ghost"}
              size="sm"
              onClick={onToggleFavorite}
              className={cn(
                "h-8 gap-1.5 px-2 text-xs text-text",
                isFavorited &&
                  "border-[#4F6BFF] bg-transparent text-text hover:bg-[rgba(79,107,255,0.08)] active:bg-[rgba(79,107,255,0.12)]",
              )}
            >
              <Star
                className={cn(
                  "h-3.5 w-3.5",
                  isFavorited && "fill-[rgba(245,158,11,1)] text-[rgba(245,158,11,1)]",
                )}
              />
              Favoritar
            </Button>
            <Button variant="ghost" size="sm" onClick={onCreateNote} className="h-8 gap-1.5 px-2 text-xs">
              <NotebookPen className="h-3.5 w-3.5" />
              Anotar
            </Button>
            {timeLeftLabel ? (
              <div className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="font-sans text-xs">{timeLeftLabel}</span>
              </div>
            ) : null}
          </div>

        </div>

        {question?.text ? (
          <div
            data-qs-statement="true"
            tabIndex={-1}
            aria-label="Enunciado da questão"
            className="scroll-mt-28 border-l-2 border-[#16A34A] pl-4 sm:scroll-mt-24"
          >
            <p className="text-base leading-relaxed text-foreground/90 whitespace-pre-line">{question.text}</p>
            {question.image_url ? (
              <img
                src={question.image_url}
                alt={`Imagem da questão ${questionNumber}`}
                loading="lazy"
                className="mx-auto mt-3 block max-h-[28rem] w-auto max-w-full rounded-lg border border-border object-contain"
              />
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          {(question?.options ?? []).map((option, index) => {
            const isSelected = selectedOptionId === option.id
            const isEliminated = eliminatedOptionIds.has(option.id)
            const isCorrectAnswer = option.id === correctOptionId
            const showAsCorrect = isAnswered && isCorrectAnswer
            const showAsIncorrect = isAnswered && isSelected && !isCorrectAnswer
            const optionLabel = (option.label?.trim() || String.fromCharCode(65 + index)).toUpperCase()

            return (
              <div key={option.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isAnswered) return
                    setEliminatedOptionIds((prev) => {
                      const next = new Set(prev)
                      if (next.has(option.id)) next.delete(option.id)
                      else next.add(option.id)
                      return next
                    })
                  }}
                  disabled={isAnswered}
                  aria-label={isEliminated ? "Remover eliminacao da alternativa" : "Eliminar alternativa"}
                  title={isEliminated ? "Remover eliminacao" : "Eliminar alternativa"}
                  className={cn(
                    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isAnswered
                      ? "cursor-not-allowed border-border/60 bg-muted/30 text-muted-foreground/40"
                      : isEliminated
                        ? "border-[#64748B] bg-[rgba(100,116,139,0.12)] text-[#334155] hover:bg-[rgba(100,116,139,0.18)]"
                        : "border-border bg-card text-muted-foreground hover:border-muted-foreground/50 hover:bg-secondary/50",
                  )}
                >
                  <Scissors className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isAnswered) return
                    if (isEliminated) {
                      setEliminatedOptionIds((prev) => {
                        const next = new Set(prev)
                        next.delete(option.id)
                        return next
                      })
                    }
                    onSelectOption(option.id)
                  }}
                  disabled={isAnswered}
                  className={cn(
                    "group flex flex-1 items-start gap-4 rounded-lg border p-4 text-left transition-all",
                    "hover:border-muted-foreground/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !isAnswered && !isSelected && "border-border bg-card",
                    !isAnswered && isSelected && "border-black bg-transparent",
                    showAsCorrect &&
                      "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)] text-[color:var(--color-success-text)]",
                    showAsIncorrect &&
                      "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]",
                    !isAnswered &&
                      isEliminated &&
                      !isSelected &&
                      "border-border/70 bg-secondary/30 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-sans text-sm font-medium transition-colors",
                      !isAnswered && !isSelected && "border-border bg-secondary text-muted-foreground",
                      !isAnswered && isSelected && "border-black bg-black text-white",
                      showAsCorrect && "border-[#16A34A] bg-[#16A34A] text-white",
                      showAsIncorrect && "border-[#EF4444] bg-[#EF4444] text-white",
                    )}
                  >
                    {showAsCorrect ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : showAsIncorrect ? (
                      <XCircle className="h-4 w-4" />
                    ) : (
                      optionLabel
                    )}
                  </span>
                  <span
                    className={cn(
                      "pt-1 text-sm leading-relaxed",
                      !isAnswered && isEliminated && !isSelected && "line-through decoration-2 opacity-70",
                      showAsCorrect && "text-[color:var(--color-success-text)]",
                      showAsIncorrect && "text-[color:var(--color-danger-text)]",
                    )}
                  >
                    {option.text}
                  </span>
                </button>
              </div>
            )
          })}
        </div>

        {isAnswered ? (
          <div
            ref={feedbackRef}
            tabIndex={-1}
            aria-live="polite"
            className={cn(
              "rounded-lg border p-4",
              attempt?.is_correct
                ? "border-[color:var(--color-success-border)] bg-[color:var(--color-success-bg)]"
                : "border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)]",
            )}
          >
            <div className="mb-2 flex items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  attempt?.is_correct ? "bg-[color:var(--color-success-text)]" : "bg-[color:var(--color-danger-text)]",
                )}
              />
              <span
                className={cn(
                  "font-sans text-xs font-medium uppercase tracking-wider",
                  attempt?.is_correct
                    ? "text-[color:var(--color-success-text)]"
                    : "text-[color:var(--color-danger-text)]",
                )}
              >
                {attempt?.is_correct ? "Resposta correta" : "Resposta incorreta"}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-text">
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
        ) : null}
      </div>
    </div>
  )
}
