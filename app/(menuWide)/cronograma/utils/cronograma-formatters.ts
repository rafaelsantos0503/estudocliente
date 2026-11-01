export const formatMinutes = (minutes: number) => {
  const clamped = Math.max(0, Math.floor(minutes))
  const hours = Math.floor(clamped / 60)
  const rest = clamped % 60
  if (hours <= 0) return `${rest}m`
  if (rest === 0) return `${hours}h`
  return `${hours}h ${rest}m`
}

export const formatQuestions = (questions: number) => {
  const safe = Math.max(0, Math.floor(questions))
  return `${safe} quest${safe === 1 ? "ão" : "ões"}`
}

export const parseDateOnly = (value?: string | null) => {
  if (!value) return null
  const datePart = value.includes("T") ? value.split("T")[0] : value
  const [yearStr, monthStr, dayStr] = datePart.split("-")
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return null
  return date
}

export const formatDateLabel = (value?: string | null) => {
  const parsed = parseDateOnly(value)
  return parsed ? parsed.toLocaleDateString("pt-BR") : null
}

export const toNullableNumber = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export const formatCurrencyValue = (value: number) => {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  })
}

export const formatSalaryRange = (min: number | null, max: number | null) => {
  if (min != null && min <= 0) min = null
  if (max != null && max <= 0) max = null
  if (min != null && max != null) {
    if (min >= max) return formatCurrencyValue(min)
    return `${formatCurrencyValue(min)} - ${formatCurrencyValue(max)}`
  }
  if (min != null) return `A partir de ${formatCurrencyValue(min)}`
  if (max != null) return `Até ${formatCurrencyValue(max)}`
  return "A definir"
}

export const parseTimeToMinutes = (value: string) => {
  if (!value) return 0
  const [hours, minutes] = value.split(":").map((part) => Number(part))
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return hours * 60 + minutes
}

export const formatMinutesToTime = (value: number) => {
  const normalized = ((Math.round(value) % 1440) + 1440) % 1440
  const hours = Math.floor(normalized / 60)
  const minutes = normalized % 60
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

export const parsePositiveNumber = (value: string) => {
  const normalized = value.replace(",", ".").trim()
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return parsed
}

export const formatHoursInput = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return ""
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, "")
}
