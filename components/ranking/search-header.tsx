"use client"

import { Search, ChevronDown } from "lucide-react"
import { Input } from "@/components/ranking/ui/input"

type PlannedContestOption = {
  id: string
  title: string
}

interface SearchHeaderProps {
  searchValue: string
  onSearchChange: (value: string) => void
  plannedContests: PlannedContestOption[]
  selectedContestId: string | null
  onContestSelect: (contestId: string | null) => void
  disabled?: boolean
}

export function SearchHeader({
  searchValue,
  onSearchChange,
  plannedContests,
  selectedContestId,
  onContestSelect,
  disabled = false,
}: SearchHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="flex flex-1 flex-col">
          <label htmlFor="ranking-search-input" className="mb-1 block px-1 text-label font-medium">
            Buscar concurso
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              id="ranking-search-input"
              placeholder="Ex.: Residencia UERJ 2026"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-11 border-border bg-card pl-10"
            />
          </div>
        </div>

        <div className="min-w-[220px]">
          <label htmlFor="ranking-planned-contest" className="mb-1 block px-1 text-label font-medium">
           Meus Concursos
          </label>
          <div className="relative">
            <select
              id="ranking-planned-contest"
              value={selectedContestId ?? ""}
              onChange={(event) => onContestSelect(event.target.value || null)}
              disabled={disabled}
              className="h-11 w-full appearance-none rounded-md border border-primary bg-primary px-3 pr-9 text-sm font-semibold text-primary-foreground shadow-xs transition-[color,box-shadow,opacity] outline-none hover:opacity-95 focus-visible:border-primary focus-visible:ring-primary/30 focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50"
              aria-label="Selecionar concurso do planejamento"
            >
              <option value="" className="bg-card text-foreground">
                Todos
              </option>
              {plannedContests.map((contest) => (
                <option key={contest.id} value={contest.id} className="bg-card text-foreground">
                  {contest.title}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-primary-foreground" />
          </div>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">Digite o nome do concurso para ver o Top 10 e sua posicao.</p>
    </div>
  )
}
