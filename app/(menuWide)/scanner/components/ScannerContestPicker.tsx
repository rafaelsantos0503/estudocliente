import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { ScannerContestOption } from "../types/scanner"

type ScannerContestPickerProps = {
  contests: ScannerContestOption[]
  filteredContests: ScannerContestOption[]
  searchValue: string
  selectedContestId: string | null
  loading: boolean
  errorMessage: string | null
  onRetry: () => void
  onClearSelection: () => void
  onSearchChange: (value: string) => void
  onSelectContest: (contestId: string) => void
}

export function ScannerContestPicker({
  contests,
  filteredContests,
  searchValue,
  selectedContestId,
  loading,
  errorMessage,
  onRetry,
  onClearSelection,
  onSearchChange,
  onSelectContest,
}: ScannerContestPickerProps) {
  return (
    <Card className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="text-caption uppercase tracking-wide text-muted">
              Scanner / Raio-X
            </div>
            <div className="font-display text-h5 text-text">
              Concursos relacionados
            </div>
            <div>
              <p className="text-body-sm text-muted">
                {contests.length} concursos disponíveis
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="scanner-search"
              value={searchValue}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Buscar concurso..."
              className="pl-9"
            />
          </div>

          {selectedContestId ? (
            <Button
              type="button"
              variant="ghost"
              className="h-9 w-full justify-start rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui"
              onClick={onClearSelection}
            >
              <X className="h-4 w-4" />
              Limpar seleção
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-3" data-testid="scanner-picker-loading">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`scanner-picker-skeleton-${index}`}
                className="animate-pulse rounded-md border border-border/70 bg-[color:var(--ds-surface-2)] p-3"
              >
                <div className="h-5 w-3/4 rounded bg-border" />
                <div className="mt-2 h-4 w-1/2 rounded bg-border" />
              </div>
            ))}
          </div>
        ) : null}

        {!loading && errorMessage ? (
          <div className="rounded-md border border-rose-500/25 bg-rose-500/8 p-4 text-body-sm text-rose-700">
            <div className="font-display text-h6 text-rose-800">Falha ao carregar concursos</div>
            <p className="mt-2">{errorMessage}</p>
            <Button
              type="button"
              variant="outline"
              className="mt-3 h-9 rounded-md border-rose-500/25 bg-white/80"
              onClick={onRetry}
            >
              Tentar novamente
            </Button>
          </div>
        ) : null}

        {!loading && !errorMessage ? (
          <div className="space-y-3">
            {filteredContests.length === 0 ? (
              <div className="rounded-md border border-dashed border-border bg-[color:var(--ds-surface-2)] p-4 text-center text-body-sm text-muted">
                Nenhum concurso encontrado para esse filtro local.
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="scanner-picker-options">
                {filteredContests.map((contest) => {
                  const isSelected = selectedContestId === contest.id
                  return (
                    <button
                      key={contest.id}
                      type="button"
                      data-testid={`scanner-contest-option-${contest.id}`}
                      onClick={() => onSelectContest(contest.id)}
                      className="group w-full rounded-md border border-border/80 bg-[color:var(--ds-surface)] p-3 text-left transition-colors hover:bg-[color:var(--ds-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35"
                      style={
                        isSelected
                          ? {
                              borderColor: contest.accentColor,
                              boxShadow: `inset 0 0 0 1px ${contest.accentColor}20`,
                            }
                          : undefined
                      }
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 inline-flex h-7 w-1 rounded-full"
                          style={{ backgroundColor: contest.accentColor }}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="text-caption uppercase tracking-wide text-muted">
                            {contest.referenceYear}
                          </div>
                          <div className="mt-1 font-display text-h6 text-text">
                            {contest.title}
                          </div>
                          <p className="mt-1 text-body-sm text-muted">
                            {contest.subtitle}
                          </p>
                          <div className="mt-2 text-ui text-muted">
                            {contest.careerLabel} · {contest.examBoardLabel}
                          </div>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
