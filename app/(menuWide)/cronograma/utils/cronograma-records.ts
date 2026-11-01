import { ROUTINE_TYPE_VALUES } from "../cronograma-constants"
import type { CronogramaItem, CronogramaRecord } from "../types/domain"
import type { PlannedItemCompletion } from "../types/ui"

export type RecordTypeValue = (typeof ROUTINE_TYPE_VALUES)[number] | "livre"

export const normalizeRecordType = (
  value?: string | null,
  fallback: RecordTypeValue = "teoria",
  allowLivre = false,
): RecordTypeValue => {
  const normalized = (value ?? "").trim().toLowerCase()
  if (normalized === "questoes") return "questoes"
  if (normalized === "simulado" || normalized === "provas") return "simulado"
  if (normalized === "revisao" || normalized === "revisoes") return "revisao"
  if (normalized === "resumo") return "resumo"
  if (normalized === "teoria" || normalized === "estudo" || normalized === "horarios")
    return "teoria"
  if (normalized === "livre") return allowLivre ? "livre" : fallback
  return fallback
}

export const getRecordSubject = (record: CronogramaRecord) => {
  const directSubject = record.subject?.trim()
  if (directSubject) return directSubject

  const extractSubjectFromLabel = (label?: string | null) => {
    if (!label) return ""
    const [raw] = label.split(" \u2022 ")
    return raw?.trim() ?? ""
  }

  const fromLabel = extractSubjectFromLabel(record.title)
  if (fromLabel) return fromLabel

  const [fallback] = (record.title ?? "").split(/\s(?:\||-)\s/)
  return fallback?.trim() ?? ""
}

export const getMatchingRecordsForPlannedItem = (
  dayRecords: CronogramaRecord[],
  dateKey: string,
  item: CronogramaItem,
) => {
  const hasTimeWindow = Boolean(item.start_time && item.end_time)
  const slotStart = hasTimeWindow ? new Date(`${dateKey}T${item.start_time}:00`) : null
  const slotEnd = hasTimeWindow ? new Date(`${dateKey}T${item.end_time}:00`) : null
  const canUseTimeWindow =
    Boolean(slotStart && slotEnd) &&
    Number.isFinite(slotStart?.getTime()) &&
    Number.isFinite(slotEnd?.getTime()) &&
    (slotEnd as Date) > (slotStart as Date)
  const itemType = normalizeRecordType(item.type, "livre", true)
  const itemSubject = item.subject?.trim()
  const itemLabel = item.label.trim()

  return dayRecords.filter((record) => {
    const recordType = normalizeRecordType(record.type, "livre", true)
    if (itemType && recordType !== itemType) return false
    if (canUseTimeWindow && slotStart && slotEnd) {
      const recordStartTime = new Date(record.started_at)
      const recordEndTime = new Date(record.ended_at)
      if (!Number.isFinite(recordStartTime.getTime()) || !Number.isFinite(recordEndTime.getTime()))
        return false

      // Question launches can be persisted as instantaneous (end == start).
      // In this case, keep them linked to the slot by start timestamp.
      const isQuestionLike =
        itemType === "questoes" ||
        recordType === "questoes" ||
        Number(item.target_questions ?? 0) > 0
      const isInstantRecord = recordEndTime <= recordStartTime

      if (isQuestionLike && isInstantRecord) {
        if (!(recordStartTime >= slotStart && recordStartTime <= slotEnd)) return false
      } else if (!(recordStartTime < slotEnd && recordEndTime > slotStart)) {
        return false
      }
    }
    if (itemSubject) return (record.subject ?? "").trim() === itemSubject
    if (itemLabel) return record.title.trim() === itemLabel
    return true
  })
}

export const getPlannedItemCompletion = (
  dayRecords: CronogramaRecord[],
  dateKey: string,
  item: CronogramaItem,
): PlannedItemCompletion => {
  const matchedRecords = getMatchingRecordsForPlannedItem(dayRecords, dateKey, item)
  const totalQuestions = matchedRecords.reduce(
    (acc, record) => acc + (record.questions_count ?? 0),
    0,
  )
  const targetQuestions =
    Number.isFinite(Number(item.target_questions)) && Number(item.target_questions) > 0
      ? Number(item.target_questions)
      : null

  if (targetQuestions !== null) {
    const remainingQuestions = Math.max(0, targetQuestions - totalQuestions)
    return {
      records: matchedRecords,
      totalQuestions,
      targetQuestions,
      remainingQuestions,
      completed: remainingQuestions === 0,
    }
  }

  return {
    records: matchedRecords,
    totalQuestions,
    targetQuestions: null,
    remainingQuestions: 0,
    completed: matchedRecords.length > 0,
  }
}
