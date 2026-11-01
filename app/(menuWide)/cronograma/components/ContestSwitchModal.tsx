import { CheckCircle2, Trash2, X } from "lucide-react"
import { cn } from "@/lib/cn"
import { resolveImageThumbUrl, resolveImageUrl } from "@/lib/images"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BufferedSearchInput } from "./BufferedSearchInput"
import { PlannerEmptyState } from "./PlannerEmptyState"
import { PLANNER_EMPTY_COPY } from "../cronograma-constants"
import type { StudyPlan } from "../types/domain"
import type { ContestCardMeta, ContestOption } from "../types/ui"

type Props = {
  plans: StudyPlan[]
  search: string
  busy: boolean
  initialLoading: boolean
  hasResults: boolean
  selectedPlanOptionId: string | null
  selectingPlanId: string | null
  deletingPlanId: string | null
  contestCardMetaById: Record<string, ContestCardMeta>
  contests: ContestOption[]
  brokenContestImageSrcMap: Record<string, true>
  onSearch: (value: string) => void
  onSelectPlan: (planId: string) => void
  onRequestDeletePlan: (planId: string) => void
  onClose: () => void
  onCreatePlan: () => void
  onMarkImageBroken: (src?: string | null) => void
}

export function ContestSwitchModal({
  plans,
  search,
  busy,
  initialLoading,
  hasResults,
  selectedPlanOptionId,
  selectingPlanId,
  deletingPlanId,
  contestCardMetaById,
  contests,
  brokenContestImageSrcMap,
  onSearch,
  onSelectPlan,
  onRequestDeletePlan,
  onClose,
  onCreatePlan,
  onMarkImageBroken,
}: Props) {
  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <Card className="relative w-full max-w-3xl overflow-hidden border-0 bg-surface-modal shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-[0.4em] text-muted">
              Trocar concurso
            </div>
            <div className="text-lg font-semibold text-text">Selecione o planejamento</div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className={cn("rounded-full", busy && "opacity-60")}
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar troca de concurso"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <CardContent className="max-h-[70vh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 shadow-sm">
              <BufferedSearchInput
                value={search}
                onCommit={onSearch}
                placeholder="Buscar planejamento"
                className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
                aria-label="Buscar planejamento"
                disabled={busy}
              />
            </div>
            <div className="grid gap-3">
              {initialLoading ? (
                Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={`contest-switch-skeleton-${index}`}
                    className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 rounded-lg bg-slate-200/80 animate-pulse" />
                      <div className="min-w-0 flex-1">
                        <div className="h-3 w-44 rounded-full bg-slate-200/80 animate-pulse" />
                        <div className="mt-2 h-2 w-28 rounded-full bg-slate-200/60 animate-pulse" />
                      </div>
                      <div className="h-7 w-20 rounded-full bg-slate-200/70 animate-pulse" />
                    </div>
                  </div>
                ))
              ) : hasResults ? (
                plans.map((planEntry) => {
                  const contestMetaById = planEntry.contest_id
                    ? (contestCardMetaById[planEntry.contest_id] ?? null)
                    : null
                  const contestFromCatalog = planEntry.contest_id
                    ? contests.find((c) => c.id === planEntry.contest_id)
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
                  const contestImageSrc = contestImage
                    ? resolveImageThumbUrl(contestImage) || contestImage
                    : ""
                  const canRenderContestImage = Boolean(
                    contestImageSrc && !brokenContestImageSrcMap[contestImageSrc],
                  )
                  const isSelectedPlan = planEntry.id === selectedPlanOptionId
                  const isDeletingPlan = planEntry.id === deletingPlanId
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
                      key={`switch-plan-${planEntry.id}`}
                      className={cn(
                        "overflow-hidden rounded-xl border p-3 transition-all duration-200",
                        isSelectedPlan
                          ? "border-emerald-500/70 bg-[linear-gradient(135deg,rgba(16,185,129,0.14),rgba(5,150,105,0.08))] shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_10px_22px_rgba(5,150,105,0.18)]"
                          : "border-border bg-[color:var(--ds-surface-2)]",
                        !busy &&
                          !isDeletingPlan &&
                          !isSelectedPlan &&
                          "hover:-translate-y-0.5 hover:border-emerald-500/40 hover:bg-[color:var(--ds-surface)]",
                        (busy || isDeletingPlan) && "opacity-75",
                      )}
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
                        <button
                          type="button"
                          onClick={() => onSelectPlan(planEntry.id)}
                          disabled={busy || isDeletingPlan}
                          className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40"
                          aria-pressed={isSelectedPlan}
                          aria-current={isSelectedPlan ? "true" : undefined}
                          aria-label={
                            isSelectedPlan
                              ? `${contestName}, planejamento atual`
                              : `Selecionar planejamento de ${contestName}`
                          }
                        >
                          <div
                            className={cn(
                              "break-words text-sm font-semibold leading-tight sm:truncate",
                              isSelectedPlan ? "text-emerald-700" : "text-text",
                            )}
                          >
                            {contestName}
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-2">
                          {isSelectedPlan ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Selecionado
                            </span>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 rounded-full border border-rose-200/70 text-rose-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                            onClick={() => onRequestDeletePlan(planEntry.id)}
                            disabled={busy || isDeletingPlan}
                            aria-label={`Excluir planejamento de ${contestName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                })
              ) : search.trim().length > 0 ? (
                <PlannerEmptyState
                  title={PLANNER_EMPTY_COPY.contestSwitchNoResultsTitle}
                  description={PLANNER_EMPTY_COPY.contestSwitchNoResultsDescription}
                />
              ) : (
                <PlannerEmptyState
                  title={PLANNER_EMPTY_COPY.contestSwitchNoDataTitle}
                  description={PLANNER_EMPTY_COPY.contestSwitchNoDataDescription}
                  actionLabel={PLANNER_EMPTY_COPY.createPlanActionLabel}
                  onAction={onCreatePlan}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
