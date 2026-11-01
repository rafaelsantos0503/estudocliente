import { AUTO_SUBJECT_NAME_MAX_LENGTH } from "../cronograma-constants"

export const clampNumber = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export const sanitizeAutoSubjectName = (value?: string | null) => {
  const normalized = (value ?? "").trim()
  if (!normalized) return "Matéria"
  return normalized.slice(0, AUTO_SUBJECT_NAME_MAX_LENGTH)
}

export const formatConsumedDisplayValue = (value?: string | null) => {
  const normalized = (value ?? "").trim()
  if (!normalized) return ""
  return normalized.toLocaleUpperCase("pt-BR")
}
