import { Card, CardContent } from "@/components/ui/card"
import { formatPercent, formatQuestionCount, resolveConfidenceMeta } from "../utils/scanner.formatters"
import type { ScannerRelatedEditionCard } from "../types/scanner"

type ScannerEditionCardProps = {
  edition: ScannerRelatedEditionCard
  isLast?: boolean
}

export function ScannerEditionCard({
  edition,
  isLast = false,
}: ScannerEditionCardProps) {
  const confidence = resolveConfidenceMeta(edition.confidenceBand)

  return (
    <article className="relative pl-8">
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-2 top-0 flex w-2 flex-col items-center"
      >
        <span className="mt-5 h-2.5 w-2.5 rounded-full bg-brand-blue" />
        {!isLast ? <span className="mt-1 w-px flex-1 bg-border" /> : null}
      </div>

      <Card className="h-full border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
        <CardContent className="flex h-full flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-caption uppercase tracking-wide text-muted">
                Edição {edition.referenceYear}
              </div>
              <div className="mt-1 font-display text-h6 text-text">
                {edition.title}
              </div>
              <p className="mt-1 text-body-sm text-muted">{edition.subtitle}</p>
            </div>

            <span className={`inline-flex rounded-full border px-2 py-0.5 text-ui ${confidence.badgeClassName}`}>
              {formatPercent(edition.confidencePercent)}
            </span>
          </div>

          <div className="text-body-sm text-muted">
            {formatQuestionCount(edition.eligibleQuestionsCount)} · {edition.summary}
          </div>

          <div className="space-y-2">
            <div className="text-ui text-text">Matérias mais fortes</div>
            {edition.topSubjects.map((subject) => (
              <div key={`${edition.id}-${subject.name}`} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-body-sm">
                  <span className="truncate text-text">{subject.name}</span>
                  <span className="font-semibold text-text">
                    {formatPercent(subject.coveragePercent)}
                  </span>
                </div>
                <CoverageBar value={subject.coveragePercent} />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </article>
  )
}

function CoverageBar({ value }: { value: number }) {
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/70">
      <div
        className="h-full rounded-full bg-brand-blue/60 transition-all"
        style={{ width: `${clamped}%` }}
      />
    </div>
  )
}
