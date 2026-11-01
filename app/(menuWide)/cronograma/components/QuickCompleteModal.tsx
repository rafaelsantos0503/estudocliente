import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { getDayPlanItemKey } from "../utils/cronograma-misc"
import type { PlannedItemCompletion, QuickCompleteRequest } from "../types/ui"

type Props = {
  request: QuickCompleteRequest
  saving: boolean
  dayPlanCompletionByKey: Map<string, PlannedItemCompletion>
  onCancel: () => void
  onConfirm: () => void
}

export function QuickCompleteModal({ request, saving, dayPlanCompletionByKey, onCancel, onConfirm }: Props) {
  const completion = dayPlanCompletionByKey.get(getDayPlanItemKey(request.item))

  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => (saving ? null : onCancel())}
      />
      <Card className="relative w-full max-w-md border-0 bg-surface-modal shadow-xl overflow-hidden">
        <div className="h-1 bg-brand-gradient" />
        <CardContent className="space-y-4 p-6">
          <div>
            <div className="text-h5 font-display text-text">Lançar meta completa?</div>
            <p className="mt-1 text-small text-muted">
              Vamos registrar automaticamente este planejamento como concluído.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
            <div className="text-sm font-semibold text-text">{request.item.label}</div>
            <div className="mt-1 text-xs text-muted">
              Data:{" "}
              {request.dateKey
                ? new Date(`${request.dateKey}T00:00:00`).toLocaleDateString("pt-BR")
                : "-"}
            </div>
            {request.item.start_time && request.item.end_time ? (
              <div className="text-xs text-muted">
                Horário: {request.item.start_time} - {request.item.end_time}
              </div>
            ) : null}
            {completion?.targetQuestions ? (
              <div className="text-xs text-muted">
                Quantidade que será lançada: {completion.remainingQuestions} de{" "}
                {completion.targetQuestions} questões.
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="outline" onClick={onCancel} disabled={saving}>
              Cancelar
            </Button>
            <Button
              className="bg-brand-gradient text-white hover:opacity-95"
              onClick={onConfirm}
              disabled={saving}
            >
              {saving ? "Lançando..." : "Confirmar"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
