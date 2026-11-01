"use client"

import { useEffect, useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { apiFetch } from "@/lib/http"
import { BarChart3, BookOpen, Filter, RefreshCw, Briefcase, ClipboardList, Landmark } from "lucide-react"

export type FiltersValue = {
  careerId: string
  contestId: string
  examBoardId: string
  subjectId: string
  difficulty: string
}

type FiltersApiResponse = {
  careers: Array<{ id: string; name: string; slug: string }>
  exam_boards: Array<{ id: string; name: string; slug: string }>
  subjects: Array<{ id: string; career_id: string; name: string; slug: string }>
  topics: Array<{ id: string; subject_id: string; name: string; slug: string }>
  contests: Array<{ id: string; title: string; exam_board_id: string | null; career_id: string | null }>
  board_subjects: Array<{ exam_board_id: string; subject_id: string }>
  contest_subjects: Array<{ contest_id: string; subject_id: string }>
}

export type FiltersSectionProps = {
  value: FiltersValue
  onChange: (next: FiltersValue) => void
  isApplying?: boolean
}

const Spinner = () => (
  <span
    aria-label="Carregando"
    className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-[rgba(30,42,79,0.18)] border-t-brand-blue"
    style={{ animation: "spin 1s linear infinite" }}
  />
)

export const defaultFilters: FiltersValue = {
  careerId: "all",
  contestId: "all",
  examBoardId: "all",
  subjectId: "all",
  difficulty: "all",
}

const difficultyOptions = [
  { value: "all", label: "Todas as dificuldades" },
  { value: "easy", label: "Fácil" },
  { value: "medium", label: "Média" },
  { value: "hard", label: "Difícil" },
  { value: "very_hard", label: "Muito Difícil" },
] as const

export function FiltersSection({ value, onChange, isApplying }: FiltersSectionProps) {
  const [filters, setFilters] = useState<FiltersApiResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const data = await apiFetch<FiltersApiResponse>("/filters")
        if (cancelled) return
        setFilters(data)
      } catch (error) {
        if (cancelled) return
        setLoadError(error instanceof Error ? error.message : "Falha ao carregar filtros.")
      } finally {
        if (cancelled) return
        setIsLoading(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [])

  const careerOptions = useMemo(() => {
    const items = filters?.careers ?? []
    return [{ value: "all", label: "Todas as profissões" }, ...items.map((item) => ({ value: item.id, label: item.name }))]
  }, [filters])

  const contestOptions = useMemo(() => {
    const items = filters?.contests ?? []
    const filtered = value.careerId !== "all" ? items.filter((item) => item.career_id === value.careerId) : items
    return [{ value: "all", label: "Todos os concursos" }, ...filtered.map((item) => ({ value: item.id, label: item.title }))]
  }, [filters, value.careerId])

  const examBoardOptions = useMemo(() => {
    const items = filters?.exam_boards ?? []
    return items.map((item) => ({ value: item.id, label: item.name }))
  }, [filters])

  const contestSubjectIds = useMemo(() => {
    if (!filters || value.contestId === "all") return []
    const ids = filters.contest_subjects
      .filter((item) => item.contest_id === value.contestId)
      .map((item) => item.subject_id)
    return Array.from(new Set(ids))
  }, [filters, value.contestId])

  const subjectOptions = useMemo(() => {
    if (!filters || contestSubjectIds.length === 0) return []
    const subjectIdSet = new Set(contestSubjectIds)
    return filters.subjects
      .filter((subject) => subjectIdSet.has(subject.id))
      .map((subject) => ({ value: subject.id, label: subject.name }))
  }, [filters, contestSubjectIds])

  const selectedCareerName = useMemo(() => {
    if (!filters || value.careerId === "all") return null
    return filters.careers.find((c) => c.id === value.careerId)?.name ?? null
  }, [filters, value.careerId])

  const selectedContest = useMemo(() => {
    if (!filters || value.contestId === "all") return null
    return filters.contests.find((contest) => contest.id === value.contestId) ?? null
  }, [filters, value.contestId])

  const contestBoardId = value.contestId !== "all" ? selectedContest?.exam_board_id ?? null : null
  const contestBoardOption = useMemo(
    () => (contestBoardId ? examBoardOptions.find((item) => item.value === contestBoardId) ?? null : null),
    [examBoardOptions, contestBoardId],
  )
  const boardSelectValue = value.contestId !== "all" ? contestBoardId ?? "__none__" : ""

  const selectedSubjectName = useMemo(() => {
    if (!filters || value.subjectId === "all") return null
    return filters.subjects.find((s) => s.id === value.subjectId)?.name ?? null
  }, [filters, value.subjectId])

  const selectedDifficultyLabel = useMemo(() => {
    if (value.difficulty === "all") return null
    return difficultyOptions.find((d) => d.value === value.difficulty)?.label ?? null
  }, [value.difficulty])

  const disabled = isLoading || !!loadError || isApplying
  const hasContestSelection = value.contestId !== "all"
  const hasContestSubjects = contestSubjectIds.length > 0

  return (
    <Card className="border-0 shadow-md bg-surface overflow-hidden">
      <div className="h-1 bg-brand-gradient" />
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[rgba(79,107,255,0.12)] flex items-center justify-center">
              <Filter className="w-4 h-4 text-brand-blue" />
            </div>
            <h2 className="font-display text-h5 text-text">Filtros</h2>
          </div>
        </div>

        {loadError ? (
          <div className="mb-5 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
            {loadError}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-4 mb-5">
          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="text-label font-semibold text-muted uppercase tracking-wide flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              Profissão
              {isLoading ? <Spinner /> : null}
            </label>
            <Select
              value={value.careerId}
              onValueChange={(careerId) => {
                onChange({ ...value, careerId, contestId: "all", examBoardId: "all", subjectId: "all" })
              }}
              disabled={disabled}
            >
              <SelectTrigger className="h-11 cursor-pointer bg-[color:var(--ds-surface-2)]">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {careerOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="text-label font-semibold text-muted uppercase tracking-wide flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              Concurso
              {isLoading ? <Spinner /> : null}
            </label>
            <Select
              value={value.contestId}
              onValueChange={(contestId) => {
                if (contestId === "all") {
                  onChange({ ...value, contestId, examBoardId: "all", subjectId: "all" })
                  return
                }
                const contest = filters?.contests.find((item) => item.id === contestId)
                const nextBoardId = contest?.exam_board_id ?? "__none__"
                onChange({
                  ...value,
                  contestId,
                  examBoardId: nextBoardId,
                  subjectId: "all",
                })
              }}
              disabled={disabled}
            >
              <SelectTrigger className="h-11 cursor-pointer bg-[color:var(--ds-surface-2)]">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {contestOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
          </Select>
          </div>

          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="text-label font-semibold text-muted uppercase tracking-wide flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5" />
              Banca
              {isLoading ? <Spinner /> : null}
            </label>
            <Select value={boardSelectValue} onValueChange={() => {}} disabled>
              <SelectTrigger className="h-11 bg-[color:var(--ds-surface-2)]">
                <SelectValue placeholder={hasContestSelection ? "Concurso sem banca" : "Selecione um concurso"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">-</SelectItem>
                {contestBoardOption ? (
                  <SelectItem value={contestBoardOption.value}>{contestBoardOption.label}</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="text-label font-semibold text-muted uppercase tracking-wide flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Matéria
              {isLoading ? <Spinner /> : null}
            </label>
            <Select
              value={value.subjectId}
              onValueChange={(subjectId) => onChange({ ...value, subjectId })}
              disabled={disabled || !hasContestSelection || !hasContestSubjects}
            >
              <SelectTrigger className="h-11 cursor-pointer bg-[color:var(--ds-surface-2)]">
                <SelectValue
                  placeholder={
                    !hasContestSelection
                      ? "Selecione um concurso"
                      : !hasContestSubjects
                        ? "Concurso sem matérias"
                        : "Todas as matérias"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as matérias</SelectItem>
                {subjectOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-[220px] space-y-2">
            <label className="text-label font-semibold text-muted uppercase tracking-wide flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              Dificuldade
              {isLoading ? <Spinner /> : null}
            </label>
            <Select
              value={value.difficulty}
              onValueChange={(difficulty) => onChange({ ...value, difficulty })}
              disabled={disabled}
            >
              <SelectTrigger className="h-11 cursor-pointer bg-[color:var(--ds-surface-2)]">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                {difficultyOptions.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            className="flex-1 min-w-[170px] h-11 text-muted hover:text-text"
            disabled={disabled}
            onClick={() => onChange(defaultFilters)}
          >
            <RefreshCw className="w-4 h-4" />
            Limpar filtros
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

