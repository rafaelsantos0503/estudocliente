"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Briefcase, BookOpen, Landmark } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/cn"

type SearchMode = "career" | "contest"

export default function SimuladosPage() {
  const router = useRouter()
  const [searchMode, setSearchMode] = useState<SearchMode>("career")

  const handleContinue = () => {
    router.push(`/questoes?mode=simulado&searchMode=${searchMode}`)
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] px-4 py-8 sm:px-6">
        <div className="text-center">
          <div className="text-small font-semibold uppercase tracking-[0.24em] text-muted">Mesa de estudos</div>
          <div className="mx-auto mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[rgba(79,107,255,0.12)]">
            <BookOpen className="h-5 w-5 text-brand-blue" />
          </div>
          <p className="mx-auto mt-4 max-w-xl text-body text-muted">
            Selecione uma profissão ou concurso para começar seu simulado.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-label font-semibold uppercase tracking-[0.22em] text-muted">Modo de busca</div>
        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => setSearchMode("career")}
            className={cn(
              "group relative flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition",
              searchMode === "career"
                ? "border-brand-purple bg-[rgba(122,77,255,0.16)] shadow-[0_0_0_1px_rgba(122,77,255,0.4)]"
                : "border-border bg-[color:var(--ds-surface-2)] hover:border-brand-purple/40",
            )}
          >
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                searchMode === "career"
                  ? "bg-[rgba(122,77,255,0.28)] text-brand-purple"
                  : "bg-[rgba(79,107,255,0.14)] text-brand-blue",
              )}
            >
              <Briefcase className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-body font-semibold text-text">Por profissão</span>
              <span className="block text-small text-muted">Escolha a área primeiro</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSearchMode("contest")}
            className={cn(
              "group relative flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition",
              searchMode === "contest"
                ? "border-brand-purple bg-[rgba(122,77,255,0.16)] shadow-[0_0_0_1px_rgba(122,77,255,0.4)]"
                : "border-border bg-[color:var(--ds-surface-2)] hover:border-brand-purple/40",
            )}
          >
            {searchMode === "contest" ? (
              <span className="absolute -top-2 right-3 rounded-full bg-brand-purple px-2 py-0.5 text-tiny font-semibold uppercase tracking-[0.12em] text-white">
                Ativo
              </span>
            ) : null}
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                searchMode === "contest"
                  ? "bg-[rgba(122,77,255,0.28)] text-brand-purple"
                  : "bg-[rgba(79,107,255,0.14)] text-brand-blue",
              )}
            >
              <Landmark className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-body font-semibold text-text">Direto ao concurso</span>
              <span className="block text-small text-muted">Pule para os concursos</span>
            </span>
          </button>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="button" onClick={handleContinue} className="rounded-full px-6">
          Continuar
        </Button>
      </div>
    </main>
  )
}

