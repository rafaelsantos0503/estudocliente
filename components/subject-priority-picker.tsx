"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/cn"

const DEFAULT_SUBJECTS = [
  "Direito",
  "Direito Administrativo",
  "Direito Civil",
  "Direito Comercial",
  "Direito Constitucional",
]

const ROW_COLOR_FALLBACKS = ["#55B56A", "#FF9A3C", "#2E97FF", "#EF5350", "#8B5CF6"]

const SUBJECT_COLOR_PALETTE = [
  "#7C9EFF", "#A78BFA", "#4ADE80", "#FCD34D", "#F87171", "#38BDF8",
  "#F472B6", "#34D399", "#C084FC", "#2DD4BF", "#FB923C", "#818CF8",
  "#FDE68A", "#F0ABFC", "#86EFAC", "#FF8A80",
] as const

const DIFFICULTY_OPTIONS = [
  { value: 1, label: "Muito fácil", shortLabel: "baixa", tone: "success" },
  { value: 2, label: "Fácil", shortLabel: "baixa", tone: "success" },
  { value: 3, label: "Média", shortLabel: "média", tone: "warning" },
  { value: 4, label: "Difícil", shortLabel: "alta", tone: "danger" },
  { value: 5, label: "Muito difícil", shortLabel: "alta", tone: "danger" },
] as const
const GLOBAL_DIFFICULTY_MENU_KEY = "__all-difficulties__"

export interface SubjectPriority {
  id?: string
  name: string
  difficulty: number
  weight: number
}

type SubjectPrioritySubject = string | { id: string; name: string }
type NormalizedSubject = { id: string; name: string }

type SubjectStat = {
  id: string
  color?: string
  percent?: number
  weeklyHours?: number
}

interface SubjectPriorityPickerProps {
  subjects?: SubjectPrioritySubject[]
  defaultPriorities?: SubjectPriority[]
  subjectStats?: SubjectStat[]
  weeklyHours?: number
  onPrioritiesChange?: (priorities: SubjectPriority[]) => void
  onColorChange?: (id: string, color: string) => void
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const arePrioritiesEqual = (left: SubjectPriority[], right: SubjectPriority[]) =>
  left.length === right.length &&
  left.every((entry, index) => {
    const other = right[index]
    return (
      Boolean(other) &&
      (entry.id ?? "") === (other.id ?? "") &&
      entry.name === other.name &&
      entry.difficulty === other.difficulty &&
      entry.weight === other.weight
    )
  })

const normalizeSubjects = (subjects: SubjectPrioritySubject[]) => {
  return subjects
    .map((subject, index): NormalizedSubject => {
      if (typeof subject === "string") {
        const name = subject.trim()
        return {
          id: `subject-${index}-${name}`,
          name,
        }
      }

      const name = subject.name.trim()
      const id = subject.id.trim() || `subject-${index}-${name}`
      return { id, name }
    })
    .filter((subject) => subject.name.length > 0)
}

const buildInitialPriorities = (subjects: NormalizedSubject[], defaultPriorities?: SubjectPriority[]) => {
  const byId = new Map(
    (defaultPriorities ?? [])
      .filter((entry) => (entry.id ?? "").trim().length > 0)
      .map((entry) => [(entry.id ?? "").trim(), entry]),
  )

  return subjects.map((subject) => {
    const matchedById = byId.get(subject.id)
    const matched = matchedById ?? (defaultPriorities ?? []).find((entry) => entry.name === subject.name)

    return {
      id: subject.id,
      name: subject.name,
      difficulty: clamp(Math.round(matched?.difficulty ?? 3), 1, 5),
      weight: clamp(Math.round(matched?.weight ?? 3), 1, 5),
    }
  })
}

const getDifficultyMeta = (value: number) => {
  const option = DIFFICULTY_OPTIONS.find((entry) => entry.value === value) ?? DIFFICULTY_OPTIONS[2]

  if (option.tone === "success") {
    return {
      ...option,
      chipClassName: "border-[color:var(--green)] bg-[color:var(--green-soft)] text-[color:var(--green)]",
      menuItemClassName: "text-[color:var(--green)] hover:bg-[color:var(--green-soft)] focus:bg-[color:var(--green-soft)]",
    }
  }

  if (option.tone === "warning") {
    return {
      ...option,
      chipClassName: "border-[color:var(--orange)] bg-[color:var(--orange-soft)] text-[color:var(--orange)]",
      menuItemClassName: "text-[color:var(--orange)] hover:bg-[color:var(--orange-soft)] focus:bg-[color:var(--orange-soft)]",
    }
  }

  return {
    ...option,
    chipClassName: "border-[color:var(--red)] bg-[color:var(--red-soft)] text-[color:var(--red)]",
    menuItemClassName: "text-[color:var(--red)] hover:bg-[color:var(--red-soft)] focus:bg-[color:var(--red-soft)]",
  }
}

const formatHoursLabel = (value: number) => {
  if (!Number.isFinite(value) || value <= 0) return "0"
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",")
}

const getIntensityLabel = (weight: number) => {
  if (weight <= 2) return "suave"
  if (weight === 3) return "equilibrada"
  return "forte"
}

export function SubjectPriorityPicker({
  subjects = DEFAULT_SUBJECTS,
  defaultPriorities,
  subjectStats,
  weeklyHours = 0,
  onPrioritiesChange,
  onColorChange,
}: SubjectPriorityPickerProps) {
  const normalizedSubjects = React.useMemo(() => normalizeSubjects(subjects), [subjects])
  const [priorities, setPriorities] = React.useState<SubjectPriority[]>(() =>
    buildInitialPriorities(normalizedSubjects, defaultPriorities),
  )
  const [includeReviews, setIncludeReviews] = React.useState(true)
  const [includeMocks, setIncludeMocks] = React.useState(true)
  const [openDifficultyId, setOpenDifficultyId] = React.useState<string | null>(null)
  const [openColorId, setOpenColorId] = React.useState<string | null>(null)
  const [isPortalMounted, setIsPortalMounted] = React.useState(false)
  const [menuPosition, setMenuPosition] = React.useState({ top: 0, left: 0 })
  const [colorMenuPosition, setColorMenuPosition] = React.useState({ top: 0, left: 0 })
  const [localColors, setLocalColors] = React.useState<Map<string, string>>(() => {
    const map = new Map<string, string>()
    for (const stat of (subjectStats ?? [])) {
      if (stat.color) map.set(stat.id, stat.color)
    }
    return map
  })
  const difficultyTriggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({})
  const colorTriggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({})
  const menuContentRef = React.useRef<HTMLDivElement | null>(null)
  const colorMenuContentRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    const next = buildInitialPriorities(normalizedSubjects, defaultPriorities)
    setPriorities((prev) => (arePrioritiesEqual(prev, next) ? prev : next))
  }, [normalizedSubjects, defaultPriorities])

  React.useEffect(() => {
    setLocalColors((prev) => {
      let changed = false
      const next = new Map(prev)
      for (const stat of (subjectStats ?? [])) {
        if (stat.color && !next.has(stat.id)) {
          next.set(stat.id, stat.color)
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [subjectStats])

  React.useEffect(() => {
    setIsPortalMounted(true)
  }, [])

  React.useLayoutEffect(() => {
    if (!openDifficultyId) return

    const updatePosition = () => {
      const trigger = difficultyTriggerRefs.current[openDifficultyId]
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const menuWidth = menuContentRef.current?.offsetWidth ?? 176
      const menuHeight = menuContentRef.current?.offsetHeight ?? 220
      const padding = 8
      const top = Math.min(rect.bottom + 8, window.innerHeight - menuHeight - padding)
      const left = Math.min(
        Math.max(padding, rect.right - menuWidth),
        window.innerWidth - menuWidth - padding,
      )
      setMenuPosition({
        top: Math.max(padding, top),
        left,
      })
    }

    updatePosition()
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [openDifficultyId])

  React.useEffect(() => {
    if (!openDifficultyId) return

    const handlePointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      const menu = menuContentRef.current
      const trigger = difficultyTriggerRefs.current[openDifficultyId]
      if (menu?.contains(target) || trigger?.contains(target)) return
      setOpenDifficultyId(null)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDifficultyId(null)
      }
    }

    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [openDifficultyId])

  React.useLayoutEffect(() => {
    if (!openColorId) return
    const updatePosition = () => {
      const trigger = colorTriggerRefs.current[openColorId]
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const menuWidth = colorMenuContentRef.current?.offsetWidth ?? 208
      const menuHeight = colorMenuContentRef.current?.offsetHeight ?? 120
      const padding = 8
      const top = Math.min(rect.bottom + 8, window.innerHeight - menuHeight - padding)
      const left = Math.min(
        Math.max(padding, rect.left),
        window.innerWidth - menuWidth - padding,
      )
      setColorMenuPosition({ top: Math.max(padding, top), left })
    }
    updatePosition()
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [openColorId])

  React.useEffect(() => {
    if (!openColorId) return
    const handlePointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      const menu = colorMenuContentRef.current
      const trigger = colorTriggerRefs.current[openColorId]
      if (menu?.contains(target) || trigger?.contains(target)) return
      setOpenColorId(null)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenColorId(null)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [openColorId])

  const handleChange = React.useCallback(
    (index: number, updated: SubjectPriority) => {
      const next = priorities.map((subject, currentIndex) => (currentIndex === index ? updated : subject))
      setPriorities(next)
      onPrioritiesChange?.(next)
    },
    [priorities, onPrioritiesChange],
  )

  const updateWeight = React.useCallback(
    (index: number, nextWeight: number) => {
      const subject = priorities[index]
      if (!subject) return

      handleChange(index, {
        ...subject,
        weight: clamp(nextWeight, 1, 5),
      })
    },
    [handleChange, priorities],
  )

  const updateDifficulty = React.useCallback(
    (index: number, nextDifficulty: number) => {
      const subject = priorities[index]
      if (!subject) return

      handleChange(index, {
        ...subject,
        difficulty: clamp(nextDifficulty, 1, 5),
      })
      setOpenDifficultyId(null)
    },
    [handleChange, priorities],
  )

  const applyDifficultyToAll = React.useCallback(
    (difficulty: number) => {
      const next = priorities.map((subject) => ({
        ...subject,
        difficulty: clamp(difficulty, 1, 5),
      }))
      setPriorities(next)
      onPrioritiesChange?.(next)
      setOpenDifficultyId(null)
    },
    [onPrioritiesChange, priorities],
  )

  const globalDifficultyValue = React.useMemo(() => {
    if (!priorities.length) return 3
    const first = priorities[0]?.difficulty ?? 3
    return priorities.every((subject) => subject.difficulty === first) ? first : null
  }, [priorities])
  const globalDifficultyMeta = globalDifficultyValue
    ? getDifficultyMeta(globalDifficultyValue)
    : null

  const statsById = React.useMemo(() => {
    return new Map((subjectStats ?? []).map((stat) => [stat.id, stat]))
  }, [subjectStats])

  const totalWeight = priorities.reduce((sum, subject) => sum + subject.weight, 0)

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 overflow-x-hidden pb-1">
      <div
        className="flex items-center justify-between gap-3 rounded-[16px] border px-4 py-3"
        style={{ background: "var(--bg-elevated)", borderColor: "var(--sep)", boxShadow: "var(--shadow-1)" }}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: "var(--label-tertiary)" }}>
            Ajuste global
          </div>
          <div className="mt-1 text-[13px]" style={{ color: "var(--label-secondary)" }}>
            Aplicar a mesma dificuldade para todas as matérias
          </div>
        </div>
        <button
          ref={(node) => {
            difficultyTriggerRefs.current[GLOBAL_DIFFICULTY_MENU_KEY] = node
          }}
          type="button"
          onClick={() =>
            setOpenDifficultyId((current) =>
              current === GLOBAL_DIFFICULTY_MENU_KEY ? null : GLOBAL_DIFFICULTY_MENU_KEY,
            )
          }
          className={cn(
            "inline-flex h-9 min-w-[104px] items-center justify-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold lowercase tracking-[0.02em] outline-none transition hover:opacity-90 focus:ring-2 focus:ring-brand-purple/20",
            globalDifficultyMeta
              ? globalDifficultyMeta.chipClassName
              : "border-[color:var(--sep)] bg-[color:var(--fill-quaternary)] text-[color:var(--label-secondary)]",
          )}
          aria-expanded={openDifficultyId === GLOBAL_DIFFICULTY_MENU_KEY}
          aria-haspopup="menu"
        >
          <span>{globalDifficultyMeta?.shortLabel ?? "misto"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform",
              openDifficultyId === GLOBAL_DIFFICULTY_MENU_KEY ? "rotate-180" : "",
            )}
          />
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-3 overflow-x-hidden">
        {priorities.map((subject, index) => {
          const subjectKey = subject.id ?? `${subject.name}-${index}`
          const stat = statsById.get(subject.id ?? "")
          const fallbackPercent = totalWeight ? Math.round((subject.weight / totalWeight) * 100) : 0
          const percent = stat?.percent ?? fallbackPercent
          const rowHours = stat?.weeklyHours ?? Number(((percent / 100) * weeklyHours).toFixed(1))
          const rowColor = localColors.get(subject.id ?? "") ?? stat?.color ?? ROW_COLOR_FALLBACKS[index % ROW_COLOR_FALLBACKS.length]
          const difficultyMeta = getDifficultyMeta(subject.difficulty)

          return (
            <div
              key={subjectKey}
              className="rounded-[18px] border px-4 py-3.5 sm:px-5"
              style={{ background: "var(--bg-elevated)", borderColor: "var(--sep)", boxShadow: "var(--shadow-1)" }}
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[auto_minmax(0,1fr)_minmax(180px,1fr)_112px_92px] md:items-center md:gap-4">
                <button
                  ref={(node) => { colorTriggerRefs.current[subjectKey] = node }}
                  type="button"
                  onClick={() => setOpenColorId((current) => current === subjectKey ? null : subjectKey)}
                  className="group hidden h-9 w-1 shrink-0 cursor-pointer rounded-full transition-all hover:w-2 hover:opacity-80 focus:outline-none md:block"
                  style={{ background: rowColor }}
                  aria-label={`Alterar cor de ${subject.name}`}
                  title="Alterar cor"
                />

                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOpenColorId((current) => current === subjectKey ? null : subjectKey)}
                    className="block h-9 w-1 shrink-0 cursor-pointer rounded-full transition-all hover:w-2 hover:opacity-80 focus:outline-none md:hidden"
                    style={{ background: rowColor }}
                    aria-label={`Alterar cor de ${subject.name}`}
                    title="Alterar cor"
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.02em] sm:text-[16px]" style={{ color: "var(--label)" }}>
                      {subject.name}
                    </h3>
                    <div className="mt-1 text-[11px] leading-[1.35]" style={{ color: "var(--label-tertiary)" }}>
                      {percent}% da semana · ~{formatHoursLabel(rowHours)}h
                    </div>
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-semibold uppercase tracking-[0.14em]"
                      style={{ color: "var(--label-tertiary)" }}
                    >
                      Intensidade
                    </span>
                    <span className="text-[11px] font-medium lowercase" style={{ color: "var(--label-secondary)" }}>
                      {getIntensityLabel(subject.weight)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={subject.weight}
                    onChange={(event) => updateWeight(index, Number(event.target.value))}
                    aria-label={`Ajustar intensidade de ${subject.name}`}
                    className="mt-2 w-full cursor-pointer accent-[color:var(--accent)]"
                    style={{
                      background: `linear-gradient(90deg, var(--accent) 0%, var(--accent) ${((subject.weight - 1) / 4) * 100}%, var(--fill-tertiary) ${((subject.weight - 1) / 4) * 100}%, var(--fill-tertiary) 100%)`,
                    }}
                  />
                  <div className="mt-1 flex items-center justify-between text-[10px]" style={{ color: "var(--label-tertiary)" }}>
                    <span>leve</span>
                    <span>forte</span>
                  </div>
                </div>

                <div
                  className="inline-flex h-11 w-[112px] items-center justify-between self-start rounded-[12px] border px-1.5 md:justify-self-end"
                  style={{ borderColor: "var(--sep)", background: "var(--fill-quaternary)", boxShadow: "var(--shadow-1)" }}
                >
                  <button
                    type="button"
                    onClick={() => updateWeight(index, subject.weight - 1)}
                    disabled={subject.weight <= 1}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] transition hover:bg-[color:var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ color: "var(--label-secondary)" }}
                    aria-label={`Diminuir peso de ${subject.name}`}
                  >
                    <ChevronDown className="size-4 rotate-90" />
                  </button>
                  <div className="min-w-[16px] text-center text-[15px] font-semibold tabular-nums" style={{ color: "var(--label)" }}>
                    {subject.weight}
                  </div>
                  <button
                    type="button"
                    onClick={() => updateWeight(index, subject.weight + 1)}
                    disabled={subject.weight >= 5}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] transition hover:bg-[color:var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ color: "var(--label-secondary)" }}
                    aria-label={`Aumentar peso de ${subject.name}`}
                  >
                    <ChevronDown className="size-4 -rotate-90" />
                  </button>
                </div>

                <button
                  ref={(node) => {
                    difficultyTriggerRefs.current[subjectKey] = node
                  }}
                  type="button"
                  onClick={() =>
                    setOpenDifficultyId((current) => (current === subjectKey ? null : subjectKey))
                  }
                  className={cn(
                    "inline-flex h-9 w-[92px] items-center justify-center gap-1.5 self-start rounded-full border px-3 text-[12px] font-semibold lowercase tracking-[0.02em] outline-none transition hover:opacity-90 focus:ring-2 focus:ring-brand-purple/20 md:justify-self-end",
                    difficultyMeta.chipClassName,
                  )}
                  aria-expanded={openDifficultyId === subjectKey}
                  aria-haspopup="menu"
                >
                  <span>{difficultyMeta.shortLabel}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 transition-transform",
                      openDifficultyId === subjectKey ? "rotate-180" : "",
                    )}
                  />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {isPortalMounted && openDifficultyId
        ? (() => {
            const isGlobalMenu = openDifficultyId === GLOBAL_DIFFICULTY_MENU_KEY
            const activeIndex = priorities.findIndex((subject, index) => {
              const subjectKey = subject.id ?? `${subject.name}-${index}`
              return subjectKey === openDifficultyId
            })
            const activeEntry = isGlobalMenu ? null : priorities[activeIndex] ?? null
            if (!isGlobalMenu && activeIndex < 0) return null

            return createPortal(
              <div
                ref={menuContentRef}
                role="menu"
                className="z-[2200] min-w-[176px] overflow-hidden rounded-[14px] border p-1"
                style={{
                  position: "fixed",
                  top: menuPosition.top,
                  left: menuPosition.left,
                  background: "var(--bg-elevated)",
                  borderColor: "var(--sep)",
                  boxShadow: "var(--shadow-modal)",
                }}
              >
                {DIFFICULTY_OPTIONS.map((option) => {
                  const optionMeta = getDifficultyMeta(option.value)
                  const selected = isGlobalMenu
                    ? globalDifficultyValue === option.value
                    : activeEntry?.difficulty === option.value

                  return (
                    <button
                      key={`difficulty-option-${option.value}`}
                      type="button"
                      onClick={() => {
                        if (isGlobalMenu) {
                          applyDifficultyToAll(option.value)
                          return
                        }
                        if (activeIndex >= 0) {
                          updateDifficulty(activeIndex, option.value)
                        } else {
                          setOpenDifficultyId(null)
                        }
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-[10px] px-3.5 py-2 text-left text-[13px] font-medium transition",
                        optionMeta.menuItemClassName,
                        selected ? "bg-[color:var(--fill-quaternary)]" : "",
                      )}
                      role="menuitemradio"
                      aria-checked={selected}
                    >
                      <span>{option.label}</span>
                      {selected ? (
                        <span className="text-[11px] font-semibold" style={{ color: "var(--label-tertiary)" }}>Atual</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>,
              document.body,
            )
          })()
        : null}

      {isPortalMounted && openColorId
        ? (() => {
            const activeIndex = priorities.findIndex((subject, idx) => {
              const key = subject.id ?? `${subject.name}-${idx}`
              return key === openColorId
            })
            const activeEntry = priorities[activeIndex] ?? null
            if (!activeEntry) return null

            const activeColor = localColors.get(activeEntry.id ?? "") ?? statsById.get(activeEntry.id ?? "")?.color ?? null

            return createPortal(
              <div
                ref={colorMenuContentRef}
                className="z-[2200] overflow-hidden rounded-[16px] border p-3"
                style={{
                  position: "fixed",
                  top: colorMenuPosition.top,
                  left: colorMenuPosition.left,
                  background: "var(--bg-elevated)",
                  borderColor: "var(--sep)",
                  boxShadow: "var(--shadow-modal)",
                  width: 208,
                }}
              >
                <div
                  className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
                  style={{ color: "var(--label-tertiary)" }}
                >
                  Cor da matéria
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {SUBJECT_COLOR_PALETTE.map((color) => {
                    const isSelected = activeColor && color.toLowerCase() === activeColor.toLowerCase()
                    return (
                      <button
                        key={`color-swatch-${color}`}
                        type="button"
                        onClick={() => {
                          const id = activeEntry.id
                          if (!id) return
                          setLocalColors((prev) => new Map(prev).set(id, color))
                          onColorChange?.(id, color)
                          setOpenColorId(null)
                        }}
                        className="relative flex h-9 w-9 items-center justify-center rounded-full transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]/40"
                        style={{ background: color }}
                        aria-label={`Selecionar cor ${color}`}
                        aria-pressed={Boolean(isSelected)}
                      >
                        {isSelected ? (
                          <span className="h-3 w-3 rounded-full bg-white/90 shadow-sm" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>,
              document.body,
            )
          })()
        : null}

      <div
        className="overflow-hidden rounded-[18px] border"
        style={{ background: "var(--bg-elevated)", borderColor: "var(--sep)", boxShadow: "var(--shadow-1)" }}
      >
        <div
          className="border-b px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.18em]"
          style={{ borderColor: "var(--sep)", color: "var(--label-tertiary)" }}
        >
          Opções
        </div>

        {[
          {
            title: "Incluir revisões espaçadas",
            description: "Usa curva de esquecimento para repetir matérias já estudadas.",
            enabled: includeReviews,
            onToggle: () => setIncludeReviews((current) => !current),
          },
          {
            title: "Simulados quinzenais",
            description: "Aos sábados, substitui um bloco por um simulado cronometrado.",
            enabled: includeMocks,
            onToggle: () => setIncludeMocks((current) => !current),
          },
        ].map((item, index) => (
          <div
            key={item.title}
            className={cn("flex items-center justify-between gap-4 px-5 py-4", index === 0 ? "border-b" : "")}
            style={index === 0 ? { borderColor: "var(--sep)" } : undefined}
          >
            <div className="min-w-0">
              <div className="text-[15px] font-semibold" style={{ color: "var(--label)" }}>{item.title}</div>
              <div className="mt-1 text-[12px] leading-[1.5]" style={{ color: "var(--label-secondary)" }}>{item.description}</div>
            </div>
            <button
              type="button"
              onClick={item.onToggle}
              aria-pressed={item.enabled}
              className={cn(
                "relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors",
                item.enabled ? "bg-[color:var(--accent)]" : "bg-[color:var(--fill-secondary)]",
              )}
            >
              <span
                className={cn(
                  "absolute top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-all",
                  item.enabled ? "left-6" : "left-1",
                )}
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
