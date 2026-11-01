export const getTodayDow = (timezone: string) => {
  try {
    const label = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(
      new Date(),
    )
    const map: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    }
    return map[label] ?? new Date().getDay()
  } catch {
    return new Date().getDay()
  }
}

export const pad2 = (value: number) => String(value).padStart(2, "0")

export const formatTime = (date: Date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`

export const formatDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

export const startOfDay = (date: Date) => {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

export const addDays = (date: Date, amount: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

export const addMonths = (date: Date, amount: number) => {
  const next = new Date(date)
  next.setMonth(next.getMonth() + amount)
  return next
}

export const startOfWeek = (date: Date) => {
  const next = startOfDay(date)
  const diff = (next.getDay() + 6) % 7
  next.setDate(next.getDate() - diff)
  return next
}

export const endOfWeek = (date: Date) => addDays(startOfWeek(date), 6)

export const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
export const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0)

export const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

export const cycleMonthsMap = {
  monthly: 1,
  quarterly: 3,
  "four-monthly": 4,
  semiannual: 6,
  annual: 12,
} as const
