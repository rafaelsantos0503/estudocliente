"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SCANNER_VISIBLE_SUBJECTS } from "../scanner.constants"
import { formatPercent, formatQuestionCount, resolveTrendMeta } from "../utils/scanner.formatters"
import type { ScannerRecurringSubject } from "../types/scanner"

type ScannerRecurringSubjectsProps = {
  subjects: ScannerRecurringSubject[]
}

export function ScannerRecurringSubjects({
  subjects,
}: ScannerRecurringSubjectsProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  useEffect(() => {
    setIsExpanded(false)
  }, [subjects])

  const visibleSubjects = isExpanded
    ? subjects
    : subjects.slice(0, SCANNER_VISIBLE_SUBJECTS)
  const hiddenCount = Math.max(0, subjects.length - SCANNER_VISIBLE_SUBJECTS)

  return (
    <Card
      className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none"
      data-testid="scanner-recurring-subjects"
    >
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1">
          <h2 className="font-display text-h4 text-text">
            Matérias recorrentes
          </h2>
          <p className="text-body-sm text-muted">
            {subjects.length} matérias mapeadas nesta série.
          </p>
        </div>

        <div className="divide-y divide-border/70">
          {visibleSubjects.map((subject) => {
            const trend = resolveTrendMeta(subject.direction)
            const TrendIcon = trend.icon

            return (
              <article
                key={subject.id}
                className="py-4 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-display text-h6 text-text">
                      {subject.name}
                    </div>
                    <div className="mt-1 text-body-sm text-muted">
                      {subject.editionsWithSubject}/{subject.editionsTotal} edições · {formatQuestionCount(subject.questionVolume)} · cobertura média {formatPercent(subject.avgQuestionCoveragePercent)}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-display text-h5 text-text">
                      {formatPercent(subject.recurrencePercent)}
                    </div>
                    <div className={`mt-1 inline-flex items-center gap-1 text-ui ${trend.className}`}>
                      <TrendIcon className="h-4 w-4" />
                      {trend.label}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <SubjectMetricBar value={subject.recurrencePercent} />
                </div>
              </article>
            )
          })}
        </div>

        {hiddenCount > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="w-full rounded-md"
            data-testid="scanner-expand-subjects"
            onClick={() => setIsExpanded((current) => !current)}
          >
            {isExpanded ? "Mostrar menos" : `Ver mais matérias (${hiddenCount})`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}

function SubjectMetricBar({ value }: { value: number }) {
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/70">
      <div className="h-full rounded-full bg-brand-blue/70" style={{ width: `${clamped}%` }} />
    </div>
  )
}
