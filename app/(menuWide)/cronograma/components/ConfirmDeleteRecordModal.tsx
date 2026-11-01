import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { formatTime } from "../utils/cronograma-dates"
import type { CronogramaRecord } from "../types/domain"

type Props = {
  record: CronogramaRecord
  deletingId: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDeleteRecordModal({ record, deletingId, onCancel, onConfirm }: Props) {
  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => (deletingId ? null : onCancel())}
      />
      <Card className="relative w-full max-w-md border-0 bg-surface-modal shadow-xl overflow-hidden">
        <div className="h-1 bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))]" />
        <CardContent className="space-y-4 p-6">
          <div>
            <div className="text-h5 font-display text-text">Remover registro?</div>
            <p className="mt-1 text-small text-muted">Essa ação não pode ser desfeita.</p>
          </div>
          <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
            <div className="text-sm font-semibold text-text">{record.title}</div>
            <div className="text-xs text-muted">
              {formatTime(new Date(record.started_at))} -{" "}
              {formatTime(new Date(record.ended_at))}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={Boolean(deletingId)}
            >
              Cancelar
            </Button>
            <Button
              className="bg-rose-500 text-white hover:bg-rose-600"
              onClick={onConfirm}
              disabled={Boolean(deletingId)}
            >
              {deletingId ? "Removendo..." : "Remover"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
