import { SearchCheck, Sparkles } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import {
  SCANNER_EMPTY_DESCRIPTION,
  SCANNER_EMPTY_TITLE,
} from "../scanner.constants"

export function ScannerEmptyState() {
  return (
    <Card
      className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none"
      data-testid="scanner-empty-state"
    >
      <CardContent className="p-5 sm:p-6">
        <div className="space-y-5 rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] p-5 sm:p-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-border/80 bg-[color:var(--ds-surface)] text-brand-blueDark">
            <SearchCheck className="h-6 w-6" />
          </div>

          <div>
            <h2 className="font-display text-h4 text-text">{SCANNER_EMPTY_TITLE}</h2>
            <p className="mt-2 max-w-[60ch] text-body text-muted">
              {SCANNER_EMPTY_DESCRIPTION}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-border/80 bg-[color:var(--ds-surface)] p-4">
              <div className="text-caption uppercase tracking-wide text-muted">1</div>
              <div className="mt-2 font-display text-h6 text-text">Escolha um concurso</div>
              <p className="mt-2 text-body-sm text-muted">
                A leitura começa a partir do picker da lateral.
              </p>
            </div>
            <div className="rounded-md border border-border/80 bg-[color:var(--ds-surface)] p-4">
              <div className="text-caption uppercase tracking-wide text-muted">2</div>
              <div className="mt-2 font-display text-h6 text-text">Valide o layout</div>
              <p className="mt-2 text-body-sm text-muted">
                Compare a hierarquia visual das barras e dos cards.
              </p>
            </div>
            <div className="rounded-md border border-border/80 bg-[color:var(--ds-surface)] p-4">
              <div className="inline-flex items-center gap-2 text-caption uppercase tracking-wide text-muted">
                <Sparkles className="h-4 w-4" />
                3
              </div>
              <div className="mt-2 font-display text-h6 text-text">Troque o provider depois</div>
              <p className="mt-2 text-body-sm text-muted">
                A camada de dados já está separada para receber API futura.
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
