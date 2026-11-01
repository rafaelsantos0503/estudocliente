"use client"

import { ScannerContestPicker } from "./components/ScannerContestPicker"
import { ScannerAnalysisSkeleton } from "./components/ScannerAnalysisSkeleton"
import { ScannerEmptyState } from "./components/ScannerEmptyState"
import { ScannerErrorState } from "./components/ScannerErrorState"
import { ScannerLoadedState } from "./components/ScannerLoadedState"
import { useScannerPage } from "./hooks/useScannerPage"
import { mockScannerDataSource } from "./utils/scanner.data-source"
import type { ScannerDataSource } from "./types/scanner"

type ScannerPageContentProps = {
  dataSource?: ScannerDataSource
}

export function ScannerPageContent({
  dataSource = mockScannerDataSource,
}: ScannerPageContentProps) {
  const {
    contests,
    filteredContests,
    contestsLoading,
    contestsError,
    filters,
    pageState,
    retryAnalysis,
    retryContests,
    selectContest,
    setSearch,
    clearContest,
  } = useScannerPage({ dataSource })

  return (
    <main className="min-h-screen bg-background" data-testid="scanner-page">
      <div className="w-full px-4 pb-24 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-7">
        <div className="mx-auto w-full max-w-[1380px]">
          <div className="grid items-start gap-5 xl:grid-cols-[320px,minmax(0,1fr)]">
            <aside className="min-w-0">
              <ScannerContestPicker
                contests={contests}
                filteredContests={filteredContests}
                searchValue={filters.search}
                selectedContestId={filters.contestId}
                loading={contestsLoading}
                errorMessage={contestsError}
                onRetry={retryContests}
                onClearSelection={clearContest}
                onSearchChange={setSearch}
                onSelectContest={selectContest}
              />
            </aside>

            <section className="min-w-0">
              {pageState.status === "loading" ? <ScannerAnalysisSkeleton /> : null}
              {pageState.status === "empty" ? <ScannerEmptyState /> : null}
              {pageState.status === "error" ? (
                <ScannerErrorState
                  message={pageState.message}
                  selectedContestId={pageState.selectedContestId}
                  onRetry={retryAnalysis}
                />
              ) : null}
              {pageState.status === "loaded" ? <ScannerLoadedState analysis={pageState.data} /> : null}
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
