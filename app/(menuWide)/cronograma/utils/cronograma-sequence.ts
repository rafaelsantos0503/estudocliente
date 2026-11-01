import type { CronogramaRecord } from "../types/domain"

type StudySequenceDayEntry = {
  plannedCount?: number | null
  records?: ReadonlyArray<Pick<CronogramaRecord, "duration_minutes" | "questions_count">> | null
}

export const hasStudyActivityRecord = (
  record: Pick<CronogramaRecord, "duration_minutes" | "questions_count">,
) => {
  const studyMinutes = Math.max(0, Number(record.duration_minutes ?? 0))
  const questionsDone = Math.max(0, Number(record.questions_count ?? 0))
  return studyMinutes > 0 || questionsDone > 0
}

export const hasStudySequenceActivity = ({ plannedCount = 0, records }: StudySequenceDayEntry) => {
  const safeRecords = records ?? []
  return Math.max(0, Number(plannedCount ?? 0)) > 0 || safeRecords.some(hasStudyActivityRecord)
}

export const countStudySequenceDays = (entries: ReadonlyArray<StudySequenceDayEntry>) =>
  entries.reduce((total, entry) => total + (hasStudySequenceActivity(entry) ? 1 : 0), 0)
