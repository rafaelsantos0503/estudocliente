"use client"

import * as React from "react"
import { Search, X, CheckCheck, RotateCcw, BookOpen, Check, ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const ALL_SUBJECTS = [
  "Direito",
  "Direito Administrativo",
  "Direito Civil",
  "Direito Comercial",
  "Direito Constitucional",
  "Direito do Trabalho",
  "Direito Eleitoral",
  "Direito Empresarial",
  "Direito Financeiro",
  "Direito Internacional",
  "Direito Internacional Privado",
  "Direito Penal",
  "Direito Previdenciario",
  "Direito Processual Civil",
  "Direito Processual Penal",
  "Direito Tributario",
  "Direitos Humanos",
  "Filosofia do Direito",
]
const PAGE_SIZE = 12
const MAX_VISIBLE_SELECTED_CHIPS = 3

interface SubjectPickerProps {
  subjects?: string[]
  defaultSelected?: string[]
  onSelectionChange?: (selected: string[]) => void
}

const areListsEqual = (left: string[], right: string[]) =>
  left.length === right.length && left.every((value, index) => value === right[index])

export function SubjectPicker({
  subjects,
  defaultSelected = ["Direito", "Direito Administrativo"],
  onSelectionChange,
}: SubjectPickerProps) {
  const availableSubjects = React.useMemo(() => {
    return subjects?.length ? subjects : ALL_SUBJECTS
  }, [subjects])

  const normalizedDefaultSelected = React.useMemo(() => {
    const allowed = new Set(availableSubjects)
    return defaultSelected.filter((subject, index, list) => allowed.has(subject) && list.indexOf(subject) === index)
  }, [availableSubjects, defaultSelected])

  const [selected, setSelected] = React.useState<string[]>(normalizedDefaultSelected)
  const [query, setQuery] = React.useState("")
  const [page, setPage] = React.useState(1)
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    setSelected((prev) => (areListsEqual(prev, normalizedDefaultSelected) ? prev : normalizedDefaultSelected))
  }, [normalizedDefaultSelected])

  const filtered = availableSubjects.filter((subject) => subject.toLowerCase().includes(query.toLowerCase()))
  const visibleSelected = selected.slice(0, MAX_VISIBLE_SELECTED_CHIPS)
  const hiddenSelectedCount = Math.max(0, selected.length - MAX_VISIBLE_SELECTED_CHIPS)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const clampedPage = Math.min(page, totalPages)
  const pagedSubjects = React.useMemo(() => {
    const start = (clampedPage - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [clampedPage, filtered])

  const updateSelection = React.useCallback(
    (next: string[]) => {
      setSelected(next)
      onSelectionChange?.(next)
    },
    [onSelectionChange],
  )

  const toggle = (subject: string) => {
    updateSelection(selected.includes(subject) ? selected.filter((entry) => entry !== subject) : [...selected, subject])
  }

  const selectAll = () => updateSelection([...availableSubjects])
  const clearAll = () => updateSelection([])

  React.useEffect(() => {
    setPage(1)
  }, [query, availableSubjects.length])

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Busque uma materia..."
          className="h-11 pl-9 pr-9"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("")
              inputRef.current?.focus()
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Limpar busca"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-brand-gradient text-xs font-semibold text-white">
            {selected.length}
          </div>
          <span className="text-sm text-muted-foreground">{selected.length === 1 ? "materia selecionada" : "materias selecionadas"}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={selectAll}
            disabled={selected.length === availableSubjects.length}
            className="h-7 px-2.5 text-xs"
          >
            <CheckCheck className="mr-1 size-3.5" />
            Todas
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAll}
            disabled={selected.length === 0}
            className="h-7 px-2.5 text-xs text-muted-foreground"
          >
            <RotateCcw className="mr-1 size-3.5" />
            Limpar
          </Button>
        </div>
      </div>

      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {visibleSelected.map((subject) => (
            <Badge
              key={subject}
              variant="secondary"
              className="cursor-pointer gap-1 pr-1.5 uppercase transition-colors hover:bg-destructive/10 hover:text-destructive"
              onClick={() => toggle(subject)}
            >
              {subject}
              <X className="size-3" />
            </Badge>
          ))}
          {hiddenSelectedCount > 0 ? (
            <Badge
              variant="secondary"
              className="gap-1 bg-muted text-muted-foreground"
              title={`${hiddenSelectedCount} materias adicionais selecionadas`}
            >
              +{hiddenSelectedCount}
            </Badge>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Search className="mb-3 size-8 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">Nenhuma materia encontrada</p>
          <p className="mt-1 text-xs text-muted-foreground">{"Tente buscar com outros termos"}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {pagedSubjects.map((subject) => {
            const isSelected = selected.includes(subject)
            return (
              <button
                key={subject}
                type="button"
                onClick={() => toggle(subject)}
                aria-pressed={isSelected}
                className={cn(
                  "group relative flex flex-col items-start rounded-xl border px-4 py-4 text-left transition-all duration-200",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  isSelected
                    ? "border-brand-purple/50 bg-brand-purple/10 shadow-[0_10px_24px_rgba(122,77,255,0.18)]"
                    : "border-border bg-card hover:border-brand-purple/35 hover:bg-muted/50",
                )}
              >
                <div
                  className={cn(
                    "absolute right-3 top-3 flex size-5 items-center justify-center rounded-full border transition-all duration-200",
                    isSelected
                      ? "scale-100 border-transparent bg-brand-gradient text-white"
                      : "border-muted-foreground/30 bg-transparent text-transparent group-hover:border-muted-foreground/50",
                  )}
                >
                  <Check className="size-3" strokeWidth={3} />
                </div>

                <div
                  className={cn(
                    "mb-3 flex size-9 items-center justify-center rounded-lg border transition-colors duration-200",
                    isSelected
                      ? "border-brand-purple/30 bg-white text-brand-purple"
                      : "border-border bg-white text-muted-foreground group-hover:border-brand-purple/20 group-hover:bg-white",
                  )}
                >
                  <BookOpen className="size-4" />
                </div>

                <span
                  className={cn(
                    "pr-5 text-sm uppercase leading-snug transition-colors duration-200",
                    isSelected ? "font-semibold text-foreground" : "font-medium text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {subject}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={clampedPage === 1}
            className="rounded-full border border-border bg-card text-text hover:bg-[color:var(--ds-surface-2)]"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-text">
            {clampedPage} / {totalPages}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={clampedPage === totalPages}
            className="rounded-full border border-border bg-card text-text hover:bg-[color:var(--ds-surface-2)]"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      ) : null}

      <p className="text-center text-xs text-muted-foreground">
        {selected.length} de {availableSubjects.length} materias selecionadas
      </p>
    </div>
  )
}
