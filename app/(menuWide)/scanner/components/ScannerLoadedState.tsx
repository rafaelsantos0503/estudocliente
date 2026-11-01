import { Card, CardContent } from "@/components/ui/card"
import { ScannerEditionCard } from "./ScannerEditionCard"
import { ScannerRecurringSubjects } from "./ScannerRecurringSubjects"
import { formatLastUpdatedAt, formatPercent, formatQuestionCount, resolveConfidenceMeta } from "../utils/scanner.formatters"
import type { ScannerAnalysisViewModel } from "../types/scanner"

type ScannerLoadedStateProps = {
  analysis: ScannerAnalysisViewModel
}

export function ScannerLoadedState({ analysis }: ScannerLoadedStateProps) {
  const confidence = resolveConfidenceMeta(analysis.seriesSummary.confidenceBand)

  return (
    <div className="space-y-5" data-testid="scanner-loaded-state">
      <Card className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-caption uppercase tracking-wide text-muted">
                  Concurso selecionado
                </div>
                <h1 className="mt-1 font-display text-h2 text-text">
                  {analysis.selectedContest.title}
                </h1>
                <p className="mt-2 text-body text-muted">
                  {analysis.selectedContest.subtitle}
                </p>
                <div className="mt-2 text-body-sm text-muted">
                  {analysis.selectedContest.careerLabel} · {analysis.selectedContest.examBoardLabel} · Referência {analysis.selectedContest.referenceYear}
                </div>
              </div>

              <div className="text-right">
                <span className={`inline-flex rounded-full border px-2.5 py-1 text-ui ${confidence.badgeClassName}`}>
                  {confidence.label}
                </span>
                <div className="mt-2 font-display text-h3 text-text">
                  {formatPercent(analysis.seriesSummary.confidencePercent)}
                </div>
                <div className="text-caption uppercase tracking-wide text-muted">
                  vínculo histórico
                </div>
              </div>
            </div>

            <p className="text-caption text-muted">
              Fonte {analysis.refreshMetadata.dataSource} · Atualizado em {formatLastUpdatedAt(analysis.refreshMetadata.lastUpdatedAt)}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryMetricCard
              label="Questões elegíveis"
              value={formatQuestionCount(analysis.seriesSummary.eligibleQuestionsCount)}
            />
            <SummaryMetricCard
              label="Edições simuladas"
              value={String(analysis.seriesSummary.editionsCount)}
            />
            <SummaryMetricCard
              label="Série histórica"
              value={analysis.seriesSummary.seriesName}
            />
            <SummaryMetricCard
              label="Confiança do vínculo"
              value={formatPercent(analysis.seriesSummary.confidencePercent)}
              support={`banca dominante: ${analysis.seriesSummary.dominantBoard}`}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr),340px]">
        <ScannerRecurringSubjects subjects={analysis.recurringSubjects} />

        <section className="rounded-lg border border-border/80 bg-[color:var(--ds-surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-h4 text-text">
                Edições relacionadas
              </h2>
            </div>
            <span className="text-caption text-muted">{analysis.relatedEditions.length} itens</span>
          </div>

          <ol className="mt-4 space-y-3">
            {analysis.relatedEditions.map((edition, index) => (
              <li key={edition.id}>
                <ScannerEditionCard
                  edition={edition}
                  isLast={index === analysis.relatedEditions.length - 1}
                />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}

function SummaryMetricCard({
  label,
  value,
  support,
}: {
  label: string
  value: string
  support?: string
}) {
  return (
    <div className="rounded-md border border-border/80 bg-[color:var(--ds-surface-2)] p-4">
      <div className="text-caption uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-2 font-display text-h5 text-text">{value}</div>
      {support ? <div className="mt-2 text-body-sm text-muted">{support}</div> : null}
    </div>
  )
}
