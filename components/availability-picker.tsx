"use client"

import * as React from "react"
import { AlertTriangle, CalendarDays, Clock3, Minus, Plus, TrendingUp } from "lucide-react"
import { cn } from "@/lib/cn"
import { Slider } from "@/components/ui/slider"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export const AVAILABILITY_DAYS = [
  { key: "seg", label: "Seg", full: "Segunda-feira" },
  { key: "ter", label: "Ter", full: "Terça-feira" },
  { key: "qua", label: "Qua", full: "Quarta-feira" },
  { key: "qui", label: "Qui", full: "Quinta-feira" },
  { key: "sex", label: "Sex", full: "Sexta-feira" },
  { key: "sab", label: "Sab", full: "Sábado" },
  { key: "dom", label: "Dom", full: "Domingo" },
] as const

export type AvailabilityDayKey = (typeof AVAILABILITY_DAYS)[number]["key"]
export type AvailabilityPreferredWindow = "manha" | "tarde" | "noite" | "flexivel"

export type AvailabilityChange = {
  hoursPerDay: number
  selectedDays: AvailabilityDayKey[]
  totalWeeklyHours: number
  dayHoursByDay: Partial<Record<AvailabilityDayKey, number>>
  preferredWindow: AvailabilityPreferredWindow
  blockDuration: number
  spacedReviewsEnabled: boolean
  biweeklyMockExamsEnabled: boolean
}

interface AvailabilityPickerProps {
  defaultHoursPerDay?: number
  defaultDayHours?: Partial<Record<AvailabilityDayKey, number>>
  defaultSelectedDays?: AvailabilityDayKey[]
  defaultPreferredWindow?: AvailabilityPreferredWindow
  defaultBlockDuration?: number
  defaultSpacedReviewsEnabled?: boolean
  defaultBiweeklyMockExamsEnabled?: boolean
  maxHours?: number
  className?: string
  variant?: "default" | "planner"
  onAvailabilityChange?: (data: AvailabilityChange) => void
}

const DEFAULT_DAYS: AvailabilityDayKey[] = ["seg", "ter", "qua", "qui", "sex"]

const WINDOW_CAPACITY_HOURS: Record<AvailabilityPreferredWindow, number> = {
  manha: 5,
  tarde: 5,
  noite: 4,
  flexivel: Infinity,
}

const normalizeDays = (days?: AvailabilityDayKey[]) =>
  (days?.length ? days : DEFAULT_DAYS).filter((day, index, list) => list.indexOf(day) === index)

const clampDayHours = (value: number) => Math.min(12, Math.max(1, value))
const clampBlockDuration = (value: number) => Math.min(90, Math.max(25, Math.round(value / 5) * 5))

const normalizeDayHours = (
  selectedDays: AvailabilityDayKey[],
  dayHours: Partial<Record<AvailabilityDayKey, number>> | undefined,
  fallbackHours: number,
) => {
  return selectedDays.reduce((acc, day) => {
    const rawValue = dayHours?.[day]
    acc[day] = clampDayHours(
      typeof rawValue === "number" && Number.isFinite(rawValue) ? rawValue : fallbackHours,
    )
    return acc
  }, {} as Partial<Record<AvailabilityDayKey, number>>)
}

export function AvailabilityPicker({
  defaultHoursPerDay = 3,
  defaultDayHours,
  defaultSelectedDays = DEFAULT_DAYS,
  defaultPreferredWindow = "noite",
  defaultBlockDuration = 50,
  defaultSpacedReviewsEnabled = true,
  defaultBiweeklyMockExamsEnabled = false,
  maxHours = 40,
  className,
  variant = "default",
  onAvailabilityChange,
}: AvailabilityPickerProps) {
  const normalizedDefaultDays = React.useMemo(() => normalizeDays(defaultSelectedDays), [defaultSelectedDays])
  const normalizedDefaultHoursPerDay = React.useMemo(
    () => clampDayHours(Math.round(defaultHoursPerDay)),
    [defaultHoursPerDay],
  )
  const [hoursPerDay, setHoursPerDay] = React.useState(normalizedDefaultHoursPerDay)
  const [selectedDays, setSelectedDays] = React.useState<AvailabilityDayKey[]>(normalizedDefaultDays)
  const [dayHoursByDay, setDayHoursByDay] = React.useState<Partial<Record<AvailabilityDayKey, number>>>(
    () => normalizeDayHours(normalizedDefaultDays, defaultDayHours, normalizedDefaultHoursPerDay),
  )
  const [preferredWindow, setPreferredWindow] = React.useState<AvailabilityPreferredWindow>(
    defaultPreferredWindow,
  )
  const [blockDuration, setBlockDuration] = React.useState(clampBlockDuration(defaultBlockDuration))
  const [spacedReviewsEnabled, setSpacedReviewsEnabled] = React.useState(defaultSpacedReviewsEnabled)
  const [biweeklyMockExamsEnabled, setBiweeklyMockExamsEnabled] = React.useState(defaultBiweeklyMockExamsEnabled)

  React.useEffect(() => {
    setHoursPerDay(normalizedDefaultHoursPerDay)
  }, [normalizedDefaultHoursPerDay])

  const defaultDaysKey = React.useMemo(() => normalizeDays(defaultSelectedDays).join("|"), [defaultSelectedDays])
  React.useEffect(() => {
    const nextDays = normalizeDays(defaultSelectedDays)
    setSelectedDays(nextDays)
    setDayHoursByDay(normalizeDayHours(nextDays, defaultDayHours, normalizedDefaultHoursPerDay))
  }, [defaultDayHours, defaultDaysKey, defaultSelectedDays, normalizedDefaultHoursPerDay])

  React.useEffect(() => {
    setPreferredWindow(defaultPreferredWindow)
  }, [defaultPreferredWindow])

  React.useEffect(() => {
    setBlockDuration(clampBlockDuration(defaultBlockDuration))
  }, [defaultBlockDuration])

  React.useEffect(() => {
    setSpacedReviewsEnabled(defaultSpacedReviewsEnabled)
  }, [defaultSpacedReviewsEnabled])

  React.useEffect(() => {
    setBiweeklyMockExamsEnabled(defaultBiweeklyMockExamsEnabled)
  }, [defaultBiweeklyMockExamsEnabled])

  const totalWeeklyHours = React.useMemo(
    () => selectedDays.reduce((sum, day) => sum + (dayHoursByDay[day] ?? hoursPerDay), 0),
    [dayHoursByDay, hoursPerDay, selectedDays],
  )
  const averageHoursPerDay = React.useMemo(
    () => (selectedDays.length ? totalWeeklyHours / selectedDays.length : hoursPerDay),
    [hoursPerDay, selectedDays.length, totalWeeklyHours],
  )

  React.useEffect(() => {
    onAvailabilityChange?.({
      hoursPerDay: averageHoursPerDay,
      selectedDays,
      totalWeeklyHours,
      dayHoursByDay,
      preferredWindow,
      blockDuration,
      spacedReviewsEnabled,
      biweeklyMockExamsEnabled,
    })
  }, [
    averageHoursPerDay,
    blockDuration,
    dayHoursByDay,
    preferredWindow,
    selectedDays,
    totalWeeklyHours,
    spacedReviewsEnabled,
    biweeklyMockExamsEnabled,
    onAvailabilityChange,
  ])

  const toggleDay = (day: AvailabilityDayKey) => {
    setSelectedDays((prev) => {
      const nextDays = prev.includes(day) ? prev.filter((entry) => entry !== day) : [...prev, day]
      setDayHoursByDay((previous) => {
        const nextMap = { ...previous }
        if (prev.includes(day)) {
          delete nextMap[day]
        } else {
          nextMap[day] = clampDayHours(hoursPerDay)
        }
        return nextMap
      })
      return nextDays
    })
  }
  const adjustHoursPerDay = (delta: number) => {
    setHoursPerDay((prev) => {
      const nextHours = clampDayHours(prev + delta)
      setDayHoursByDay((previous) =>
        selectedDays.reduce((acc, day) => {
          acc[day] = nextHours
          return acc
        }, {} as Partial<Record<AvailabilityDayKey, number>>),
      )
      return nextHours
    })
  }
  const adjustSpecificDayHours = (day: AvailabilityDayKey, delta: number) => {
    setDayHoursByDay((previous) => ({
      ...previous,
      [day]: clampDayHours((previous[day] ?? hoursPerDay) + delta),
    }))
  }

  const fillPercentage = Math.min((totalWeeklyHours / maxHours) * 100, 100)

  const intensity = React.useMemo(() => {
    if (totalWeeklyHours <= 10) {
      return { label: "Leve", textClass: "text-emerald-600 dark:text-emerald-400", barClass: "bg-emerald-500" }
    }
    if (totalWeeklyHours <= 20) {
      return { label: "Moderado", textClass: "text-brand-purple", barClass: "bg-brand-purple" }
    }
    if (totalWeeklyHours <= 30) {
      return { label: "Intenso", textClass: "text-amber-600 dark:text-amber-400", barClass: "bg-amber-500" }
    }
    return { label: "Muito intenso", textClass: "text-rose-600 dark:text-rose-400", barClass: "bg-rose-500" }
  }, [totalWeeklyHours])

  if (variant === "planner") {
    const plannerWindows = [
      { key: "manha" as const, label: "Manhã", hint: "6h - 11h" },
      { key: "tarde" as const, label: "Tarde", hint: "13h - 18h" },
      { key: "noite" as const, label: "Noite", hint: "19h - 23h" },
      { key: "flexivel" as const, label: "Flexível", hint: "o dia todo" },
    ]
    const averageHoursLabel = selectedDays.length
      ? averageHoursPerDay.toFixed(1).replace(".0", "").replace(".", ",")
      : "0"
    const windowCapacityHours = WINDOW_CAPACITY_HOURS[preferredWindow]
    const currentWindowMeta = plannerWindows.find((w) => w.key === preferredWindow)
    const windowOverCapacity = preferredWindow !== "flexivel" && averageHoursPerDay > windowCapacityHours

    return (
      <div className={cn("w-full", className)}>
        <div className="space-y-10 pb-2">
          <div className="space-y-4">
            <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
              Total semanal
            </div>
            <div className="flex flex-wrap items-end gap-6">
              <div className="flex items-end gap-1">
                <span className="text-[70px] font-semibold leading-none tracking-[-0.09em] text-text">
                  {totalWeeklyHours}
                </span>
                <span className="pb-1.5 text-[32px] font-medium tracking-[-0.05em] text-muted">h</span>
              </div>
              <div className="space-y-0.5 pb-2 text-[14px] leading-[1.45] text-muted">
                <div>{selectedDays.length} dias ativos</div>
                <div>média de {averageHoursLabel}h por dia</div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                Dias da semana
              </label>
              <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() => adjustHoursPerDay(-1)}
                  disabled={hoursPerDay <= 1}
                  aria-label="Diminuir horas por dia"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-white/90 text-muted transition hover:border-brand-purple/25 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-0 flex-1 text-center text-[14px] font-medium text-muted sm:min-w-[116px] sm:flex-none">
                  aplicar {hoursPerDay}h
                </span>
                <button
                  type="button"
                  onClick={() => adjustHoursPerDay(1)}
                  disabled={hoursPerDay >= 12}
                  aria-label="Aumentar horas por dia"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-white/90 text-muted transition hover:border-brand-purple/25 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3"
              role="group"
              aria-label="Selecione os dias disponíveis"
            >
              {AVAILABILITY_DAYS.map((day) => {
                const isSelected = selectedDays.includes(day.key)
                const currentDayHours = dayHoursByDay[day.key] ?? hoursPerDay
                return (
                  <div
                    key={day.key}
                    aria-pressed={isSelected}
                    aria-label={day.full}
                    className={cn(
                      "flex min-h-[128px] flex-col overflow-hidden rounded-[18px] border bg-white/90 transition-all duration-200",
                      isSelected
                        ? "border-brand-purple bg-[rgba(122,77,255,0.08)] shadow-[0_8px_18px_rgba(122,77,255,0.08)]"
                        : "border-border bg-white/90 hover:border-brand-purple/25",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDay(day.key)}
                      aria-pressed={isSelected}
                      className="flex flex-1 flex-col items-center justify-center px-3 py-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/30"
                    >
                      <div
                        className={cn(
                          "text-[13px] font-semibold uppercase tracking-[0.08em]",
                          isSelected ? "text-[color:var(--accent)]" : "text-muted",
                        )}
                      >
                        {day.label.toUpperCase()}
                      </div>
                      <div
                        className={cn(
                          "mt-3 text-[22px] font-semibold leading-none tracking-[-0.05em]",
                          isSelected ? "text-[color:var(--accent)]" : "text-muted/70",
                        )}
                      >
                        {isSelected ? `${currentDayHours}h` : "—"}
                      </div>
                    </button>

                    <div
                      className={cn(
                        "border-t px-2 pb-3 pt-2.5 sm:pb-3.5",
                        isSelected ? "border-brand-purple/15 bg-white/40" : "border-transparent opacity-0",
                      )}
                    >
                      {isSelected ? (
                        <div className="mx-auto flex w-full max-w-24 min-w-0 items-center justify-between gap-1 rounded-full border border-border/70 bg-white/85 px-1 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                          <button
                            type="button"
                            onClick={() => adjustSpecificDayHours(day.key, -1)}
                            disabled={currentDayHours <= 1}
                            aria-label={`Diminuir horas de ${day.full}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-white/95 p-0 text-muted transition hover:border-brand-purple/25 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-0 flex-1 text-center text-micro font-medium tabular-nums text-muted">
                            {currentDayHours}h
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustSpecificDayHours(day.key, 1)}
                            disabled={currentDayHours >= 12}
                            aria-label={`Aumentar horas de ${day.full}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border bg-white/95 p-0 text-muted transition hover:border-brand-purple/25 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-transparent">inativo</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
              Janela preferida
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {plannerWindows.map((window) => {
                const isSelected = preferredWindow === window.key
                return (
                  <button
                    key={window.key}
                    type="button"
                    onClick={() => setPreferredWindow(window.key)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex h-[72px] flex-col items-start justify-center rounded-[18px] border px-4 text-left transition-all",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/30",
                      isSelected
                        ? "border-brand-purple bg-[rgba(122,77,255,0.08)]"
                        : "border-border bg-white/90 hover:border-brand-purple/25",
                    )}
                  >
                    <div
                      className={cn(
                        "text-[16px] font-semibold tracking-[-0.03em]",
                        isSelected ? "text-[color:var(--accent)]" : "text-text",
                      )}
                    >
                      {window.label}
                    </div>
                    <div className="mt-1 text-[13px] text-muted">{window.hint}</div>
                  </button>
                )
              })}
            </div>
            {windowOverCapacity ? (
              <div className="flex items-start gap-2 rounded-[14px] border border-amber-200/80 bg-amber-50/70 px-3.5 py-3 text-[12px] text-amber-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <span className="font-semibold">{averageHoursLabel}h</span> diárias excedem{" "}
                  <span className="font-semibold">{currentWindowMeta?.label}</span> (máx {windowCapacityHours}h). Reduza as horas ou mude para{" "}
                  <span className="font-semibold">Flexível</span>.
                </span>
              </div>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <label className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                Duração do bloco
              </label>
              <span className="text-[14px] font-medium text-muted">{blockDuration} min</span>
            </div>
            <Slider
              value={[blockDuration]}
              onValueChange={([value]) => setBlockDuration(clampBlockDuration(value))}
              min={25}
              max={90}
              step={5}
              className="w-full"
            />
            <div className="flex justify-between text-[12px] text-muted">
              <span>25 min</span>
              <span>50 min</span>
              <span>90 min</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
              Estratégia
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSpacedReviewsEnabled((prev) => !prev)}
                aria-pressed={spacedReviewsEnabled}
                className={cn(
                  "flex w-full items-center justify-between gap-4 rounded-[18px] border px-4 py-3.5 text-left transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/30",
                  spacedReviewsEnabled
                    ? "border-brand-purple bg-[rgba(122,77,255,0.08)]"
                    : "border-border bg-white/90 hover:border-brand-purple/25",
                )}
              >
                <div>
                  <div
                    className={cn(
                      "text-[14px] font-semibold tracking-[-0.02em]",
                      spacedReviewsEnabled ? "text-[color:var(--accent)]" : "text-text",
                    )}
                  >
                    Revisões espaçadas
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted">
                    Blocos de revisão com curva de esquecimento
                  </div>
                </div>
                <div
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                    spacedReviewsEnabled ? "bg-[color:var(--accent)]" : "bg-[var(--fill-tertiary,#d1d5db)]",
                  )}
                >
                  <div
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
                      spacedReviewsEnabled ? "translate-x-5" : "translate-x-0.5",
                    )}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setBiweeklyMockExamsEnabled((prev) => !prev)}
                aria-pressed={biweeklyMockExamsEnabled}
                className={cn(
                  "flex w-full items-center justify-between gap-4 rounded-[18px] border px-4 py-3.5 text-left transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/30",
                  biweeklyMockExamsEnabled
                    ? "border-brand-purple bg-[rgba(122,77,255,0.08)]"
                    : "border-border bg-white/90 hover:border-brand-purple/25",
                )}
              >
                <div>
                  <div
                    className={cn(
                      "text-[14px] font-semibold tracking-[-0.02em]",
                      biweeklyMockExamsEnabled ? "text-[color:var(--accent)]" : "text-text",
                    )}
                  >
                    Simulados quinzenais
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted">
                    Substituir um bloco de sábado a cada 2 semanas
                  </div>
                </div>
                <div
                  className={cn(
                    "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                    biweeklyMockExamsEnabled ? "bg-[color:var(--accent)]" : "bg-[var(--fill-tertiary,#d1d5db)]",
                  )}
                >
                  <div
                    className={cn(
                      "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
                      biweeklyMockExamsEnabled ? "translate-x-5" : "translate-x-0.5",
                    )}
                  />
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("h-full min-h-0 w-full", className)}>
      <div className="scrollbar-hidden h-full overflow-y-auto rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4 sm:p-5">
        <h3 className="text-h6 font-display text-text">Configure sua disponibilidade</h3>
        <p className="mt-1 text-small text-muted">Ajuste suas horas e dias para definir sua agenda semanal.</p>

        <div className="mt-4 space-y-3 sm:mt-5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-label font-semibold text-text">
              <Clock3 className="h-4 w-4 text-muted" />
              Horas por dia
            </label>
            <span className="tabular-nums text-h4 font-display text-text">{hoursPerDay}h</span>
          </div>
          <Slider value={[hoursPerDay]} onValueChange={([value]) => setHoursPerDay(value)} min={1} max={12} step={1} className="w-full" />
          <div className="flex justify-between text-micro font-semibold text-muted">
            <span>1h</span>
            <span>12h</span>
          </div>
        </div>

        <div className="mt-5 space-y-3 sm:mt-6">
          <label className="flex items-center gap-2 text-label font-semibold text-text">
            <CalendarDays className="h-4 w-4 text-muted" />
            Dias disponíveis
            <span className="ml-auto text-small font-semibold text-muted">{selectedDays.length} de 7</span>
          </label>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="group" aria-label="Selecione os dias disponíveis">
            {AVAILABILITY_DAYS.map((day) => {
              const isSelected = selectedDays.includes(day.key)
              return (
                <Tooltip key={day.key}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => toggleDay(day.key)}
                      aria-pressed={isSelected}
                      aria-label={day.full}
                      className={cn(
                        "relative flex h-10 items-center justify-center rounded-lg border text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple/30 sm:h-11 sm:text-small",
                        isSelected
                          ? "border-brand-purple bg-brand-purple text-white shadow-sm"
                          : "border-border bg-[color:var(--ds-surface)] text-muted hover:border-brand-purple/35 hover:text-brand-purple",
                      )}
                    >
                      {day.label}
                      {isSelected ? (
                        <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_0_2px_var(--ds-surface)]" />
                      ) : null}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{day.full}</p>
                    {isSelected ? <p className="opacity-80">{hoursPerDay}h neste dia</p> : null}
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4 sm:mt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted" />
              <span className="text-small text-muted">Disponibilidade semanal</span>
            </div>
            <span className={cn("text-small font-semibold", intensity.textClass)}>{intensity.label}</span>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[color:var(--ds-surface-2)]">
              <div className={cn("h-full rounded-full transition-all duration-500 ease-out", intensity.barClass)} style={{ width: `${fillPercentage}%` }} />
            </div>
            <div className="flex items-baseline justify-between">
              <p className="text-h3 font-display tabular-nums text-text">{totalWeeklyHours}h</p>
              <p className="text-small text-muted">de {maxHours}h</p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-lg border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-small text-muted sm:justify-start">
            <span className="tabular-nums whitespace-nowrap">{hoursPerDay}h/dia</span>
            <span aria-hidden="true">×</span>
            <span className="tabular-nums whitespace-nowrap">
              {selectedDays.length} {selectedDays.length === 1 ? "dia" : "dias"}
            </span>
            <span aria-hidden="true">=</span>
            <span className="font-semibold tabular-nums whitespace-nowrap text-text">{totalWeeklyHours}h/semana</span>
          </div>
        </div>
      </div>
    </div>
  )
}
