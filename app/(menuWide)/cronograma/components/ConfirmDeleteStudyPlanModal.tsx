import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { StudyPlan } from "../types/domain"

type Props = {
  plan: StudyPlan
  deletingPlanId: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDeleteStudyPlanModal({ plan, deletingPlanId, onCancel, onConfirm }: Props) {
  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => (deletingPlanId ? null : onCancel())}
      />
      <Card className="relative w-full max-w-md overflow-hidden border-0 bg-surface-modal shadow-xl">
        <div className="h-1 bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))]" />
        <CardContent className="space-y-4 p-6">
          <div>
            <div className="text-h5 font-display text-text">Excluir planejamento?</div>
            <p className="mt-1 text-small text-muted">Essa ação não pode ser desfeita.</p>
          </div>
          <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
            <div className="text-sm font-semibold text-text">
              {plan.name?.trim() || "Plano de estudos"}
            </div>
            {plan.contest_name?.trim() ? (
              <div className="text-xs text-muted">{plan.contest_name}</div>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={Boolean(deletingPlanId)}
            >
              Cancelar
            </Button>
            <Button
              className="bg-rose-500 text-white hover:bg-rose-600"
              onClick={onConfirm}
              disabled={Boolean(deletingPlanId)}
            >
              {deletingPlanId ? "Removendo..." : "Remover"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
