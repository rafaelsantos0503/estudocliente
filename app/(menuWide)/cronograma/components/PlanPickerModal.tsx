import { X } from "lucide-react"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BufferedSearchInput } from "./BufferedSearchInput"
import { PlannerEmptyState } from "./PlannerEmptyState"
import { formatMinutes } from "../utils/cronograma-formatters"
import { PLAN_COLOR_VALUES, PLANNER_EMPTY_COPY } from "../cronograma-constants"
import type { CronogramaPlan } from "../types/domain"

type Props = {
  plans: CronogramaPlan[]
  activePlan: CronogramaPlan | null
  planColor: string
  planSearch: string
  plansLoading: boolean
  deletingPlanId: string | null
  onSearch: (value: string) => void
  onSelectPlan: (id: string) => void
  onDeletePlan: (id: string) => void
  onClose: () => void
}

export function PlanPickerModal({
  plans,
  activePlan,
  planColor,
  planSearch,
  plansLoading,
  deletingPlanId,
  onSearch,
  onSelectPlan,
  onDeletePlan,
  onClose,
}: Props) {
  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <Card className="relative w-full max-w-3xl border-0 bg-surface-modal shadow-xl">
        <div className="flex items-center justify-end gap-3 border-b border-border px-6 py-4">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <CardContent className="max-h-[70vh] overflow-y-auto p-6">
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 shadow-sm">
              <BufferedSearchInput
                value={planSearch}
                onCommit={onSearch}
                placeholder="Buscar cronograma"
                className="w-full bg-transparent text-sm font-semibold text-text outline-none placeholder:text-muted"
              />
            </div>
            <div className="grid gap-3">
              {plansLoading ? (
                <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-sm text-muted">
                  Carregando cronogramas...
                </div>
              ) : plans.length ? (
                plans.map((entry) => (
                  <div
                    key={entry.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectPlan(entry.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        onSelectPlan(entry.id)
                      }
                    }}
                    className={cn(
                      "w-full rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-left transition hover:border-brand-purple/40 cursor-pointer",
                      entry.id === activePlan?.id && "border-brand-purple/50 bg-brand-purple/5",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor:
                                entry.color ??
                                (entry.id === activePlan?.id ? planColor : PLAN_COLOR_VALUES[0]),
                            }}
                          />
                          <div className="text-sm font-semibold text-text">{entry.name}</div>
                        </div>
                        <div className="mt-1 text-xs text-muted">
                          Meta semanal: {formatMinutes(entry.weekly_goal_minutes)}
                        </div>
                        <div className="text-[11px] text-muted">
                          Atualizado em{" "}
                          {entry.updated_at
                            ? new Date(entry.updated_at).toLocaleDateString("pt-BR")
                            : "--"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {entry.id === activePlan?.id ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                            Atual
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            onDeletePlan(entry.id)
                          }}
                          disabled={deletingPlanId === entry.id}
                          className="rounded-full border border-rose-200 px-2 py-1 text-[10px] font-semibold text-rose-600 transition hover:border-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {deletingPlanId === entry.id ? "Excluindo..." : "Excluir"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              ) : planSearch.trim().length > 0 ? (
                <PlannerEmptyState
                  title={PLANNER_EMPTY_COPY.planPickerNoResultsTitle}
                  description={PLANNER_EMPTY_COPY.planPickerNoResultsDescription}
                />
              ) : (
                <PlannerEmptyState
                  title={PLANNER_EMPTY_COPY.planPickerNoDataTitle}
                  description={PLANNER_EMPTY_COPY.planPickerNoDataDescription}
                />
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
