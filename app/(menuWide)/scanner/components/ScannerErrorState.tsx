import { AlertTriangle, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

type ScannerErrorStateProps = {
  message: string
  selectedContestId: string | null
  onRetry: () => void
}

export function ScannerErrorState({
  message,
  selectedContestId,
  onRetry,
}: ScannerErrorStateProps) {
  return (
    <Card
      className="border border-rose-500/20 bg-[color:var(--ds-surface)] shadow-none"
      data-testid="scanner-error-state"
    >
      <CardContent className="p-5 sm:p-6">
        <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-rose-500/15 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <h2 className="font-display text-h5 text-rose-800">
                Não foi possível montar o comparativo
              </h2>
              <p className="mt-2 text-body-sm text-rose-700">{message}</p>
              {selectedContestId ? (
                <p className="mt-2 text-body-sm text-rose-700/80">
                  Concurso selecionado: <span className="font-semibold">{selectedContestId}</span>
                </p>
              ) : null}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="mt-4 h-10 rounded-md border-rose-500/30 bg-white/80"
            onClick={onRetry}
          >
            <RotateCcw className="h-4 w-4" />
            Tentar novamente
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
