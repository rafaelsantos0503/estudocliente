import type { CronogramaItem } from "../types/domain"
import type { ItemDraft } from "../types/ui"

export const normalizeSubjectName = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()

export const normalizeSearchText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

export const normalizeOptionalId = (value?: string | null) => {
  const normalized = (value ?? "").trim()
  return normalized || null
}

export const createClientId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `tmp-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export const extractSubjectFromLabel = (label?: string | null) => {
  if (!label) return ""
  const [raw] = label.split(" \u2022 ")
  return raw?.trim() ?? ""
}

export const resolvePlannedItemColor = (
  item: Pick<CronogramaItem, "color" | "subject" | "label" | "subject_id">,
  subjectColorMap: Map<string, string>,
  subjectColorByIdMap?: Map<string, string>,
  fallbackColor?: string | null,
) => {
  const subjectIdKey = item.subject_id?.trim()
  const fromSubjectId = subjectIdKey ? subjectColorByIdMap?.get(subjectIdKey)?.trim() : undefined
  if (fromSubjectId) return fromSubjectId
  const subjectKey = normalizeSubjectName(item.subject)
  const fromSubject = subjectKey ? subjectColorMap.get(subjectKey)?.trim() : undefined
  if (fromSubject) return fromSubject
  const labelSubjectKey = normalizeSubjectName(extractSubjectFromLabel(item.label))
  const fromLabel = labelSubjectKey ? subjectColorMap.get(labelSubjectKey)?.trim() : undefined
  if (fromLabel) return fromLabel
  const fromItem = item.color?.trim()
  if (fromItem) return fromItem
  return fallbackColor?.trim() || undefined
}

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

export const buildPayloadItems = (items: CronogramaItem[]) =>
  items.map((item) => ({
    id: isUuid(item.id) ? item.id : undefined,
    day_of_week: item.day_of_week,
    start_time: item.start_time,
    end_time: item.end_time,
    label: item.label,
    type: item.type,
    subject: item.subject ?? undefined,
    target_questions: item.target_questions ?? undefined,
    is_optional: item.is_optional ?? false,
  }))

export const dedupePlannedItems = (items: CronogramaItem[]) => {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = `${item.start_time}|${item.end_time}|${item.label}|${item.subject ?? ""}|${item.type}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const getDayPlanItemKey = (item: CronogramaItem) =>
  `${item.id}|${item.start_time}|${item.end_time}|${item.type}|${item.subject ?? ""}|${item.label}`

export const emptyDraft: ItemDraft = {
  day_of_week: 1,
  start_time: "07:30",
  end_time: "09:00",
  label: "",
  type: "questoes",
  subject: "",
  target_questions: "",
  is_optional: false,
}
