import type {
  ScannerAnalysisApiPayload,
  ScannerAnalysisViewModel,
  ScannerContestOption,
  ScannerContestOptionApi,
} from "../types/scanner"

export const normalizeScannerContestOption = (input: ScannerContestOptionApi): ScannerContestOption => ({
  id: input.id,
  title: input.title,
  subtitle: input.subtitle,
  careerLabel: input.career_label,
  examBoardLabel: input.exam_board_label,
  referenceYear: input.reference_year,
  editionsLabel: input.editions_label,
  accentColor: input.accent_color,
})

export const normalizeScannerAnalysis = (input: ScannerAnalysisApiPayload): ScannerAnalysisViewModel => ({
  selectedContest: {
    id: input.selected_contest.id,
    title: input.selected_contest.title,
    subtitle: input.selected_contest.subtitle,
    careerLabel: input.selected_contest.career_label,
    examBoardLabel: input.selected_contest.exam_board_label,
    referenceYear: input.selected_contest.reference_year,
  },
  seriesSummary: {
    seriesName: input.series_summary.series_name,
    editionsCount: input.series_summary.editions_count,
    eligibleQuestionsCount: input.series_summary.eligible_questions_count,
    confidenceBand: input.series_summary.confidence_band,
    confidencePercent: input.series_summary.confidence_percent,
    dominantBoard: input.series_summary.dominant_board,
  },
  recurringSubjects: input.recurring_subjects.map((subject) => ({
    id: subject.id,
    name: subject.name,
    recurrencePercent: subject.recurrence_percent,
    avgQuestionCoveragePercent: subject.avg_question_coverage_percent,
    editionsWithSubject: subject.editions_with_subject,
    editionsTotal: subject.editions_total,
    questionVolume: subject.question_volume,
    direction: subject.direction,
  })),
  relatedEditions: input.related_editions.map((edition) => ({
    id: edition.id,
    title: edition.title,
    subtitle: edition.subtitle,
    referenceYear: edition.reference_year,
    eligibleQuestionsCount: edition.eligible_questions_count,
    confidenceBand: edition.confidence_band,
    confidencePercent: edition.confidence_percent,
    summary: edition.summary,
    topSubjects: edition.top_subjects.map((subject) => ({
      name: subject.name,
      coveragePercent: subject.coverage_percent,
    })),
  })),
  refreshMetadata: {
    previewMode: input.refresh_metadata.preview_mode,
    dataSource: input.refresh_metadata.data_source,
    lastUpdatedAt: input.refresh_metadata.last_updated_at,
    note: input.refresh_metadata.note,
  },
})
