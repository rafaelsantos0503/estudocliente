import { Card, CardContent } from "@/components/ui/card"
import {
  SCANNER_EDITION_SKELETON_COUNT,
  SCANNER_VISIBLE_SUBJECTS,
} from "../scanner.constants"

export function ScannerAnalysisSkeleton() {
  return (
    <div className="space-y-5" data-testid="scanner-loading-state">
      <Card className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="h-3 w-36 animate-pulse rounded bg-border" />
          <div className="h-8 w-2/3 animate-pulse rounded bg-border" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-border" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`scanner-summary-skeleton-${index}`}
                className="rounded-md border border-border/80 bg-[color:var(--ds-surface-2)] p-4"
              >
                <div className="h-4 w-20 animate-pulse rounded bg-border" />
                <div className="mt-3 h-7 w-16 animate-pulse rounded bg-border" />
                <div className="mt-2 h-4 w-24 animate-pulse rounded bg-border" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr),340px]">
        <Card className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="h-6 w-44 animate-pulse rounded bg-border" />
            {Array.from({ length: SCANNER_VISIBLE_SUBJECTS }).map((_, index) => (
              <div key={`scanner-subject-skeleton-${index}`} className="space-y-2">
                <div className="h-4 w-32 animate-pulse rounded bg-border" />
                <div className="h-2.5 w-full animate-pulse rounded-full bg-border" />
                <div className="flex gap-2">
                  <div className="h-4 w-20 animate-pulse rounded bg-border" />
                  <div className="h-4 w-16 animate-pulse rounded bg-border" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-3">
          {Array.from({ length: SCANNER_EDITION_SKELETON_COUNT }).map((_, index) => (
            <div
              key={`scanner-edition-skeleton-${index}`}
              className="relative pl-8"
            >
              <span className="absolute left-2 top-5 h-2.5 w-2.5 animate-pulse rounded-full bg-border" />
              <Card className="border border-border/80 bg-[color:var(--ds-surface)] shadow-none">
                <CardContent className="space-y-3 p-4">
                  <div className="h-4 w-24 animate-pulse rounded bg-border" />
                  <div className="h-5 w-2/3 animate-pulse rounded bg-border" />
                  <div className="h-4 w-full animate-pulse rounded bg-border" />
                  <div className="space-y-2">
                    <div className="h-2 w-full animate-pulse rounded-full bg-border" />
                    <div className="h-2 w-4/5 animate-pulse rounded-full bg-border" />
                    <div className="h-2 w-3/4 animate-pulse rounded-full bg-border" />
                  </div>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
