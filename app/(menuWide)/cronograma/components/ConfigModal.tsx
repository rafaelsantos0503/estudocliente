"use client"

import { type Dispatch, type SetStateAction, type UIEvent } from "react"
import { ArrowLeft, PaintBucket, X } from "lucide-react"
import { cn } from "@/lib/cn"
import { resolveImageThumbUrl } from "@/lib/images"
import { formatDateLabel } from "../utils/cronograma-formatters"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { BufferedSearchInput } from "./BufferedSearchInput"
import { FieldError } from "./FieldError"
import { MobileSelectionRow } from "./MobileSelectionRow"
import { MobileSelectionRowSkeleton } from "./MobileSelectionRowSkeleton"
import { NetflixCard } from "./NetflixCard"
import { NetflixCardSkeleton } from "./NetflixCardSkeleton"
import { PlannerEmptyState } from "./PlannerEmptyState"
import {
  BACK_BUTTON_CLASSNAME,
  GRID_PAGE_SIZE,
  PLAN_COLOR_PALETTE,
  PLANNER_EMPTY_COPY,
  TYPE_OPTIONS,
} from "../cronograma-constants"
import type { ConfigStep, ItemDraft } from "../types/ui"

type CareerOption = { id: string; name: string; imageUrl?: string | null }
type ContestOption = { id: string; name: string; imageUrl?: string | null; boardName?: string | null; examDate?: string | null }
type SubjectOption = { id: string; name: string }
type SummaryItem = { id: string; label: string; title: string; imageUrl?: string | null; step: ConfigStep }

type Props = {
  // combo / step state
  comboLoading: boolean
  isFinalStep: boolean
  isStepTransitioning: boolean
  activeConfigStep: ConfigStep
  summaryItems: SummaryItem[]
  // step 1 - career
  careerSearch: string
  careersLoading: boolean
  filteredCareers: CareerOption[]
  visibleCareers: CareerOption[]
  hasMoreCareers: boolean
  selectedCareerId: string | null
  selectedCareerName: string | null
  hasCareerSelection: boolean
  setCareerVisibleCount: Dispatch<SetStateAction<number>>
  onSearch: (value: string) => void
  onSelectCareer: (id: string) => void
  // step 2 - contest
  contestSearch: string
  contestsLoading: boolean
  filteredContests: ContestOption[]
  visibleContests: ContestOption[]
  hasMoreContests: boolean
  selectedContestId: string | null
  selectedContestName: string | null
  hasContestSelection: boolean
  setContestVisibleCount: Dispatch<SetStateAction<number>>
  onContestSearch: (value: string) => void
  onSelectContest: (id: string) => void
  // step 3 - subject
  subjectSearch: string
  subjectsLoading: boolean
  filteredSubjects: SubjectOption[]
  visibleSubjects: SubjectOption[]
  hasMoreSubjects: boolean
  selectedSubjectId: string | null
  selectedSubjectName: string | null
  subjectSearchQuery: string
  setSubjectVisibleCount: Dispatch<SetStateAction<number>>
  onSubjectSearch: (value: string) => void
  onSelectSubject: (id: string) => void
  // step 4 - finalize
  planName: string
  planColor: string
  isCustomColor: boolean
  planFormErrors: Record<string, string | undefined>
  studyCycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  studyDays: number[]
  limitToExamDate: boolean
  canLimitToExamDate: boolean
  examDateHint: string
  availableWeekDays: Array<{ value: number; label: string }>
  draft: ItemDraft
  isSaving: boolean
  isColorTaken: (color: string) => boolean
  setPlanName: (value: string) => void
  setPlanColor: (value: string) => void
  setStudyCycle: (value: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual") => void
  setStudyDays: (days: number[]) => void
  setLimitToExamDate: (value: boolean) => void
  setAutoJumpEnabled: (value: boolean) => void
  setSelectedSubjectId: (id: string | null) => void
  setDraft: (updater: (prev: ItemDraft) => ItemDraft) => void
  clearPlanError: (field: string) => void
  onDraftChange: (field: keyof ItemDraft, value: string | number) => void
  onResetDraft: () => void
  onClose: () => void
  onSave: () => void
  onGoToStep: (step: ConfigStep) => void
  onGridScroll: (
    event: UIEvent<HTMLDivElement>,
    hasMore: boolean,
    setCount: Dispatch<SetStateAction<number>>,
    total: number,
    pageSize: number,
  ) => void
}

export function ConfigModal({
  comboLoading,
  isFinalStep,
  isStepTransitioning,
  activeConfigStep,
  summaryItems,
  careerSearch,
  careersLoading,
  filteredCareers,
  visibleCareers,
  hasMoreCareers,
  selectedCareerId,
  selectedCareerName,
  hasCareerSelection,
  setCareerVisibleCount,
  onSearch,
  onSelectCareer,
  contestSearch,
  contestsLoading,
  filteredContests,
  visibleContests,
  hasMoreContests,
  selectedContestId,
  selectedContestName,
  hasContestSelection,
  setContestVisibleCount,
  onContestSearch,
  onSelectContest,
  subjectSearch,
  subjectsLoading,
  filteredSubjects,
  visibleSubjects,
  hasMoreSubjects,
  selectedSubjectId,
  selectedSubjectName,
  subjectSearchQuery,
  setSubjectVisibleCount,
  onSubjectSearch,
  onSelectSubject,
  planName,
  planColor,
  isCustomColor,
  planFormErrors,
  studyCycle,
  studyDays,
  limitToExamDate,
  canLimitToExamDate,
  examDateHint,
  availableWeekDays,
  draft,
  isSaving,
  isColorTaken,
  setPlanName,
  setPlanColor,
  setStudyCycle,
  setStudyDays,
  setLimitToExamDate,
  setAutoJumpEnabled,
  setSelectedSubjectId,
  setDraft,
  clearPlanError,
  onDraftChange,
  onResetDraft,
  onClose,
  onSave,
  onGoToStep,
  onGridScroll,
}: Props) {
  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => onClose()}
      />
      <Card className="relative w-full max-w-5xl border-0 bg-surface-modal shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.4em] text-muted">
              Configuração
            </div>
            <div className="text-lg font-semibold text-text">Configurar cronograma</div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={() => onClose()}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <CardContent className="max-h-[75vh] overflow-y-auto p-6">
          <div className="space-y-8">
            <div
              className={cn(
                "rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-4",
                comboLoading && "relative overflow-hidden",
                "lg:max-w-[640px] lg:mx-auto",
                isFinalStep && "py-3",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-semibold uppercase tracking-[0.28em] text-muted">
                  Seu combo
                </div>
                {comboLoading ? (
                  <span
                    aria-label="Carregando preferencias"
                    className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600"
                  />
                ) : null}
              </div>
              {comboLoading ? (
                <div
                  className={cn(
                    "mt-3 flex items-center gap-3 overflow-x-auto pb-2",
                    isFinalStep && "flex-wrap justify-center overflow-visible pb-0",
                  )}
                >
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={`combo-skeleton-${index}`} className="flex items-center gap-3">
                      <div className="flex flex-col items-center gap-2">
                        <div className="h-2 w-16 rounded-full bg-slate-200/80 animate-pulse" />
                        <div className="aspect-[2/3] w-[120px] rounded-2xl border border-white/30 bg-slate-200/80 animate-pulse" />
                      </div>
                      {index < 2 ? (
                        <span className="text-sm font-semibold text-muted/40">+</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : summaryItems.length ? (
                <>
                  <div
                    className={cn(
                      "mt-3 flex items-center gap-3 overflow-x-auto pb-2",
                      isFinalStep && "flex-wrap justify-center overflow-visible pb-0",
                    )}
                  >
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
                            onClick={() => onGoToStep(item.step)}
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
                <div className="mt-3 text-xs text-muted">
                  Escolha uma profissão, concurso e matéria para montar seu pacote.
                </div>
              )}
            </div>

            <div className={cn("space-y-10", isStepTransitioning && "pointer-events-none")}>
              {activeConfigStep === 1 ? (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                        Etapa 1 de 4
                      </div>
                      <h2 className="mt-2 font-display text-2xl text-text">
                        Escolha sua profissão
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        Selecione a área para liberar concursos e matérias do cronograma.
                      </p>
                    </div>
                    {selectedCareerName ? (
                      <div className="text-xs text-muted">
                        Selecionado:{" "}
                        <span className="font-semibold uppercase text-text">
                          {selectedCareerName}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="rounded-2xl border border-border bg-[color:var(--bg-elevated)] px-4 py-3 shadow-[var(--shadow-1)]">
                    <BufferedSearchInput
                      value={careerSearch}
                      onCommit={onSearch}
                      placeholder="Busque uma profissão"
                      className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                    />
                  </div>

                  {careersLoading || isStepTransitioning ? (
                    <>
                      <div className="max-h-[840px] overflow-y-auto overscroll-contain pr-1 md:hidden">
                        <div className="space-y-2">
                          {Array.from({ length: GRID_PAGE_SIZE }).map((_, index) => (
                            <MobileSelectionRowSkeleton
                              key={`config-career-row-skeleton-${index}`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="hidden max-h-[840px] overflow-y-auto overscroll-contain pr-2 md:block">
                        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                          {Array.from({ length: GRID_PAGE_SIZE }).map((_, index) => (
                            <NetflixCardSkeleton
                              key={`career-skeleton-${index}`}
                              aspect="poster"
                              stretch
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  ) : filteredCareers.length ? (
                    <>
                      <div
                        className="max-h-[840px] overflow-y-auto overscroll-contain pr-1 md:hidden"
                        onScroll={(event) =>
                          onGridScroll(
                            event,
                            hasMoreCareers,
                            setCareerVisibleCount,
                            filteredCareers.length,
                            GRID_PAGE_SIZE,
                          )
                        }
                      >
                        <div className="space-y-2">
                          {visibleCareers.map((career) => (
                            <MobileSelectionRow
                              key={`config-career-row-${career.id}`}
                              title={career.name}
                              subtitle="Profissão"
                              imageUrl={resolveImageThumbUrl(career.imageUrl) || undefined}
                              selected={selectedCareerId === career.id}
                              onClick={() => onSelectCareer(career.id)}
                            />
                          ))}
                        </div>
                      </div>
                      <div
                        className="hidden max-h-[840px] overflow-y-auto overscroll-contain pr-2 md:block"
                        onScroll={(event) =>
                          onGridScroll(
                            event,
                            hasMoreCareers,
                            setCareerVisibleCount,
                            filteredCareers.length,
                            GRID_PAGE_SIZE,
                          )
                        }
                      >
                        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                          {visibleCareers.map((career) => (
                            <NetflixCard
                              key={career.id}
                              title={career.name}
                              imageUrl={resolveImageThumbUrl(career.imageUrl) || undefined}
                              aspect="poster"
                              selected={selectedCareerId === career.id}
                              onClick={() => onSelectCareer(career.id)}
                              stretch
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <PlannerEmptyState
                      title={
                        filteredCareers.length === 0 && careerSearch.trim().length === 0
                          ? PLANNER_EMPTY_COPY.configCareersNoData
                          : PLANNER_EMPTY_COPY.configCareersNoResults
                      }
                    />
                  )}
                </section>
              ) : null}

              {activeConfigStep === 2 ? (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setAutoJumpEnabled(false)
                          onGoToStep(1)
                        }}
                        className={BACK_BUTTON_CLASSNAME}
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Voltar
                      </Button>
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                          Etapa 2 de 4
                        </div>
                        <h2 className="mt-2 font-display text-2xl text-text">
                          Escolha o concurso
                        </h2>
                        <p className="mt-1 text-sm text-muted">
                          Selecione o concurso para liberar as matérias.
                        </p>
                      </div>
                    </div>
                    {selectedContestName ? (
                      <div className="text-xs text-muted">
                        Selecionado:{" "}
                        <span className="font-semibold uppercase text-text">
                          {selectedContestName}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {!hasCareerSelection ? (
                    <PlannerEmptyState
                      variant="compact"
                      title={PLANNER_EMPTY_COPY.configRequireCareerSelection}
                      className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small"
                    />
                  ) : (
                    <>
                      <div className="rounded-2xl border border-border bg-[color:var(--bg-elevated)] px-4 py-3 shadow-[var(--shadow-1)]">
                        <BufferedSearchInput
                          value={contestSearch}
                          onCommit={onContestSearch}
                          placeholder="Busque um concurso"
                          className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                        />
                      </div>
                      {contestsLoading || isStepTransitioning ? (
                        <>
                          <div className="max-h-[840px] overflow-y-auto overscroll-contain pr-1 md:hidden">
                            <div className="space-y-2">
                              {Array.from({ length: GRID_PAGE_SIZE }).map((_, index) => (
                                <MobileSelectionRowSkeleton
                                  key={`config-contest-row-skeleton-${index}`}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="hidden max-h-[840px] overflow-y-auto overscroll-contain pr-2 md:block">
                            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                              {Array.from({ length: GRID_PAGE_SIZE }).map((_, index) => (
                                <NetflixCardSkeleton
                                  key={`contest-skeleton-${index}`}
                                  aspect="poster"
                                  stretch
                                />
                              ))}
                            </div>
                          </div>
                        </>
                      ) : filteredContests.length ? (
                        <>
                          <div
                            className="max-h-[840px] overflow-y-auto overscroll-contain pr-1 md:hidden"
                            onScroll={(event) =>
                              onGridScroll(
                                event,
                                hasMoreContests,
                                setContestVisibleCount,
                                filteredContests.length,
                                GRID_PAGE_SIZE,
                              )
                            }
                          >
                            <div className="space-y-2">
                              {visibleContests.map((contest) => (
                                <MobileSelectionRow
                                  key={`config-contest-row-${contest.id}`}
                                  title={contest.name}
                                  subtitle={
                                    contest.boardName ??
                                    formatDateLabel(contest.examDate) ??
                                    "Concurso"
                                  }
                                  imageUrl={
                                    resolveImageThumbUrl(contest.imageUrl) || undefined
                                  }
                                  selected={selectedContestId === contest.id}
                                  onClick={() => onSelectContest(contest.id)}
                                />
                              ))}
                            </div>
                          </div>
                          <div
                            className="hidden max-h-[840px] overflow-y-auto overscroll-contain pr-2 md:block"
                            onScroll={(event) =>
                              onGridScroll(
                                event,
                                hasMoreContests,
                                setContestVisibleCount,
                                filteredContests.length,
                                GRID_PAGE_SIZE,
                              )
                            }
                          >
                            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                              {visibleContests.map((contest) => (
                                <NetflixCard
                                  key={contest.id}
                                  title={contest.name}
                                  imageUrl={
                                    resolveImageThumbUrl(contest.imageUrl) || undefined
                                  }
                                  aspect="poster"
                                  selected={selectedContestId === contest.id}
                                  onClick={() => onSelectContest(contest.id)}
                                  stretch
                                />
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <PlannerEmptyState
                          title={
                            filteredContests.length === 0 && contestSearch.trim().length > 0
                              ? PLANNER_EMPTY_COPY.configContestsNoResults
                              : PLANNER_EMPTY_COPY.configContestsNoData
                          }
                        />
                      )}
                    </>
                  )}
                </section>
              ) : null}

              {activeConfigStep === 3 ? (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setAutoJumpEnabled(false)
                          onGoToStep(2)
                        }}
                        className={BACK_BUTTON_CLASSNAME}
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Voltar
                      </Button>
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                          Etapa 3 de 4
                        </div>
                        <h2 className="mt-2 font-display text-2xl text-text">
                          Escolha a matéria
                        </h2>
                        <p className="mt-1 text-sm text-muted">
                          Escolha a matéria para personalizar seu cronograma.
                        </p>
                      </div>
                    </div>
                    {selectedSubjectName ? (
                      <div className="text-xs text-muted">
                        Selecionado:{" "}
                        <span className="font-semibold uppercase text-text">
                          {selectedSubjectName}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {!hasContestSelection ? (
                    <PlannerEmptyState
                      variant="compact"
                      title={PLANNER_EMPTY_COPY.configRequireContestSelection}
                      className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center text-small"
                    />
                  ) : (
                    <>
                      <div className="rounded-2xl border border-border bg-[color:var(--bg-elevated)] px-4 py-3 shadow-[var(--shadow-1)]">
                        <BufferedSearchInput
                          value={subjectSearch}
                          onCommit={onSubjectSearch}
                          placeholder="Busque uma matéria"
                          className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                        />
                      </div>
                      {subjectsLoading || isStepTransitioning ? (
                        <div className="max-h-[380px] overflow-y-auto pr-2">
                          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                            {Array.from({ length: GRID_PAGE_SIZE }).map((_, index) => (
                              <NetflixCardSkeleton
                                key={`subject-skeleton-${index}`}
                                aspect="poster"
                                stretch
                              />
                            ))}
                          </div>
                        </div>
                      ) : filteredSubjects.length ? (
                        <div
                          className="max-h-[380px] overflow-y-auto pr-2"
                          onScroll={(event) =>
                            onGridScroll(
                              event,
                              hasMoreSubjects,
                              setSubjectVisibleCount,
                              filteredSubjects.length,
                              GRID_PAGE_SIZE,
                            )
                          }
                        >
                          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                            {visibleSubjects.map((subject) => (
                              <NetflixCard
                                key={subject.id}
                                title={subject.name}
                                selected={selectedSubjectId === subject.id}
                                centerTitle
                                backgroundClassName="bg-[linear-gradient(135deg,rgba(51,65,85,0.95),rgba(30,41,59,0.95))]"
                                onClick={() => onSelectSubject(subject.id)}
                                stretch
                              />
                            ))}
                          </div>
                        </div>
                      ) : (
                        <PlannerEmptyState
                          title={
                            subjectSearchQuery.length > 0
                              ? PLANNER_EMPTY_COPY.configSubjectsNoResults
                              : PLANNER_EMPTY_COPY.configSubjectsNoData
                          }
                        />
                      )}
                    </>
                  )}
                </section>
              ) : null}

              {activeConfigStep === 4 ? (
                <section className="space-y-6">
                  <div className="space-y-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedSubjectId(null)
                        setDraft((prev) => ({ ...prev, subject: "" }))
                        onGoToStep(3)
                      }}
                      className={BACK_BUTTON_CLASSNAME}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Voltar
                    </Button>
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                        Etapa 4 de 4
                      </div>
                      <h2 className="mt-2 font-display text-2xl text-text">
                        Finalize o cronograma
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        Ajuste seu ciclo e crie as rotinas do planner.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-6">
                    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                        Nome do cronograma
                      </div>
                      <div className="mt-3">
                        <Input
                          aria-label="Nome do cronograma"
                          value={planName}
                          onChange={(event) => {
                            setPlanName(event.target.value)
                            clearPlanError("name")
                          }}
                        />
                        <FieldError message={planFormErrors.name} />
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                      <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                        Cor do cronograma
                      </div>
                      <div className="mt-3 grid w-full grid-cols-[repeat(8,minmax(0,1fr))_auto] items-center justify-items-center gap-3">
                        {PLAN_COLOR_PALETTE.map((option) => {
                          const selected = planColor === option.value
                          const taken = isColorTaken(option.value)
                          return (
                            <button
                              key={option.value}
                              type="button"
                              className={cn(
                                "h-10 w-10 rounded-full border-2 transition focus:outline-none focus:ring-2 focus:ring-brand-blue",
                                selected ? "border-slate-900" : "border-transparent",
                                taken && !selected
                                  ? "cursor-not-allowed opacity-40"
                                  : "hover:scale-105",
                              )}
                              style={{ backgroundColor: option.value }}
                              aria-label={option.label}
                              aria-pressed={selected}
                              disabled={taken && !selected}
                              title={
                                taken && !selected ? `${option.label} (em uso)` : option.label
                              }
                              onClick={() => {
                                if (taken && !selected) return
                                setPlanColor(option.value)
                                clearPlanError("color")
                              }}
                            />
                          )
                        })}
                        <label
                          className={cn(
                            "relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed transition focus-within:ring-2 focus-within:ring-brand-blue",
                            isCustomColor ? "border-slate-900" : "border-border",
                          )}
                          title="Escolher outra cor"
                        >
                          <input
                            type="color"
                            value={planColor}
                            onChange={(event) => {
                              setPlanColor(event.target.value)
                              clearPlanError("color")
                            }}
                            className="absolute inset-0 cursor-pointer opacity-0"
                            aria-label="Escolher outra cor"
                          />
                          <span
                            className="absolute inset-1 rounded-full"
                            style={{
                              backgroundColor: isCustomColor ? planColor : "transparent",
                            }}
                          />
                          <PaintBucket className="relative h-4 w-4 text-muted" />
                        </label>
                      </div>
                      {planFormErrors.color ? (
                        <FieldError message={planFormErrors.color} />
                      ) : (
                        <div className="mt-2 text-xs text-muted">
                          Escolha uma cor única para identificar o cronograma.
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                      <div className="flex items-center justify-between">
                        <div className="text-lg font-semibold text-text">Rotina</div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                          onClick={onResetDraft}
                        >
                          Limpar
                        </Button>
                      </div>

                      <div className="mt-4 grid gap-3">
                        <div className="grid gap-2">
                          <Label>Tipo de ciclo</Label>
                          <select
                            className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                            value={studyCycle}
                            onChange={(event) => {
                              setStudyCycle(
                                event.target.value as
                                  | "daily"
                                  | "monthly"
                                  | "quarterly"
                                  | "four-monthly"
                                  | "semiannual"
                                  | "annual",
                              )
                              clearPlanError("cycle")
                            }}
                          >
                            <option value="daily">Diário (por dia)</option>
                            <option value="monthly">Mensal</option>
                            <option value="quarterly">Trimestral</option>
                            <option value="four-monthly">Quadrimestral</option>
                            <option value="semiannual">Semestral</option>
                            <option value="annual">Anual</option>
                          </select>
                        </div>
                        {studyCycle !== "daily" ? (
                          <div className="grid gap-2">
                            <Label>Dias do ciclo</Label>
                            <select
                              className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                              value={
                                studyDays.some((day) => day === 0 || day === 6)
                                  ? "all"
                                  : "WEEK_DAYS"
                              }
                              onChange={(event) => {
                                setStudyDays(
                                  event.target.value === "all"
                                    ? [0, 1, 2, 3, 4, 5, 6]
                                    : [1, 2, 3, 4, 5],
                                )
                                clearPlanError("cycle_days")
                              }}
                            >
                              <option value="WEEK_DAYS">Exceto sábado e domingo</option>
                              <option value="all">Todos os dias</option>
                            </select>
                            <FieldError message={planFormErrors.cycle_days} />
                          </div>
                        ) : null}
                        {studyCycle !== "daily" ? (
                          <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface)] p-3 text-xs text-muted">
                            Ciclo configurado para{" "}
                            {studyCycle === "monthly"
                              ? "mensal"
                              : studyCycle === "quarterly"
                                ? "trimestral"
                                : studyCycle === "four-monthly"
                                  ? "quadrimestral"
                                  : studyCycle === "semiannual"
                                    ? "semestral"
                                    : "anual"}
                            . Ajuste as rotinas conforme sua rotina.
                          </div>
                        ) : null}
                        <div
                          className={cn(
                            "rounded-lg border border-dashed border-border bg-[color:var(--ds-surface)] p-3",
                            !canLimitToExamDate && "opacity-50 grayscale cursor-not-allowed",
                          )}
                          aria-disabled={!canLimitToExamDate}
                        >
                          <label className="flex items-start gap-3 text-sm text-text">
                            <Checkbox
                              id="limitExamDate"
                              checked={limitToExamDate}
                              onChange={(event) => setLimitToExamDate(event.target.checked)}
                              disabled={!canLimitToExamDate}
                            />
                            <div className="space-y-1">
                              <div className="font-semibold">
                                Limitar cronograma até a data da prova
                              </div>
                              <div className="text-xs text-muted">{examDateHint}</div>
                            </div>
                          </label>
                        </div>
                        {studyCycle === "daily" ? (
                          <div className="grid gap-2">
                            <Label>Dia</Label>
                            <select
                              className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                              value={draft.day_of_week}
                              onChange={(event) =>
                                onDraftChange("day_of_week", Number(event.target.value))
                              }
                            >
                              {availableWeekDays.map((day) => (
                                <option key={day.value} value={day.value}>
                                  {day.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="grid gap-2">
                            <Label>Inicio</Label>
                            <Input
                              type="time"
                              value={draft.start_time}
                              onChange={(event) =>
                                onDraftChange("start_time", event.target.value)
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label>Fim</Label>
                            <Input
                              type="time"
                              value={draft.end_time}
                              onChange={(event) =>
                                onDraftChange("end_time", event.target.value)
                              }
                            />
                          </div>
                        </div>
                        <div className="grid gap-2">
                          <Label>Título da rotina</Label>
                          <Input
                            value={draft.label}
                            placeholder="Ex: Matematica - Questoes"
                            onChange={(event) =>
                              onDraftChange("label", event.target.value)
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>Tipo</Label>
                          <select
                            className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                            value={draft.type}
                            onChange={(event) =>
                              onDraftChange("type", event.target.value)
                            }
                          >
                            {TYPE_OPTIONS.map((type) => (
                              <option key={type.value} value={type.value}>
                                {type.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-2">
                          <Label>Matéria</Label>
                          <Input
                            value={draft.subject}
                            placeholder="Ex: Raciocinio logico"
                            onChange={(event) =>
                              onDraftChange("subject", event.target.value)
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>Meta de questões</Label>
                          <Input
                            type="number"
                            min={1}
                            value={draft.target_questions}
                            onChange={(event) =>
                              onDraftChange("target_questions", event.target.value)
                            }
                          />
                        </div>
                        <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface)] p-3 text-xs text-muted">
                          A rotina será adicionada ao salvar o cronograma.
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full"
                      onClick={() => onClose()}
                      disabled={isSaving}
                    >
                      Fechar
                    </Button>
                    <Button
                      type="button"
                      className="rounded-full"
                      onClick={onSave}
                      disabled={isSaving}
                    >
                      {isSaving ? "Salvando..." : "Salvar cronograma"}
                    </Button>
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
