export type ScannerConfidenceBand = "ALTA" | "MEDIA" | "BAIXA"
export type ScannerTrendDirection = "up" | "stable" | "down"
export type ScannerDataSourceType = "mock" | "api"

export type ScannerContestOption = {
  id: string
  title: string
  subtitle: string
  careerLabel: string
  examBoardLabel: string
  referenceYear: number
  editionsLabel: string
  accentColor: string
}

export type ScannerSelectedContest = {
  id: string
  title: string
  subtitle: string
  careerLabel: string
  examBoardLabel: string
  referenceYear: number
}

export type ScannerSeriesSummary = {
  seriesName: string
  editionsCount: number
  eligibleQuestionsCount: number
  confidenceBand: ScannerConfidenceBand
  confidencePercent: number
  dominantBoard: string
}

export type ScannerRecurringSubject = {
  id: string
  name: string
  recurrencePercent: number
  avgQuestionCoveragePercent: number
  editionsWithSubject: number
  editionsTotal: number
  questionVolume: number
  direction: ScannerTrendDirection
}

export type ScannerEditionSubjectSlice = {
  name: string
  coveragePercent: number
}

export type ScannerRelatedEditionCard = {
  id: string
  title: string
  subtitle: string
  referenceYear: number
  eligibleQuestionsCount: number
  confidenceBand: ScannerConfidenceBand
  confidencePercent: number
  summary: string
  topSubjects: ScannerEditionSubjectSlice[]
}

export type ScannerRefreshMetadata = {
  previewMode: boolean
  dataSource: ScannerDataSourceType
  lastUpdatedAt: string
  note: string
}

export type ScannerContestOptionApi = {
  id: string
  title: string
  subtitle: string
  career_label: string
  exam_board_label: string
  reference_year: number
  editions_label: string
  accent_color: string
}

export type ScannerAnalysisApiPayload = {
  selected_contest: {
    id: string
    title: string
    subtitle: string
    career_label: string
    exam_board_label: string
    reference_year: number
  }
  series_summary: {
    series_name: string
    editions_count: number
    eligible_questions_count: number
    confidence_band: ScannerConfidenceBand
    confidence_percent: number
    dominant_board: string
  }
  recurring_subjects: Array<{
    id: string
    name: string
    recurrence_percent: number
    avg_question_coverage_percent: number
    editions_with_subject: number
    editions_total: number
    question_volume: number
    direction: ScannerTrendDirection
  }>
  related_editions: Array<{
    id: string
    title: string
    subtitle: string
    reference_year: number
    eligible_questions_count: number
    confidence_band: ScannerConfidenceBand
    confidence_percent: number
    summary: string
    top_subjects: Array<{
      name: string
      coverage_percent: number
    }>
  }>
  refresh_metadata: {
    preview_mode: boolean
    data_source: ScannerDataSourceType
    last_updated_at: string
    note: string
  }
}

export type ScannerAnalysisViewModel = {
  selectedContest: ScannerSelectedContest
  seriesSummary: ScannerSeriesSummary
  recurringSubjects: ScannerRecurringSubject[]
  relatedEditions: ScannerRelatedEditionCard[]
  refreshMetadata: ScannerRefreshMetadata
}

export type ScannerPageState =
  | { status: "empty"; selectedContestId: null }
  | { status: "loading"; selectedContestId: string }
  | { status: "error"; selectedContestId: string | null; message: string }
  | { status: "loaded"; selectedContestId: string; data: ScannerAnalysisViewModel }

export interface ScannerDataSource {
  listContests: () => Promise<ScannerContestOption[]>
  getAnalysis: (contestId: string) => Promise<ScannerAnalysisViewModel>
}
