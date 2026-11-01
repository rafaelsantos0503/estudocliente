"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { CheckCircle2, Circle, Info, Lock, Play, Settings2 } from "lucide-react"

interface StartStepsProps {
  questionCountValue: string
  durationMinValue: string
  canStart: boolean
  isBusy?: boolean
  onOpenConfig: () => void
  onStart: () => void
}

const toLabel = (value: string, suffix: string) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return "Não definido"
  return `${parsed} ${suffix}`
}

export function StartSteps({
  questionCountValue,
  durationMinValue,
  canStart,
  isBusy,
  onOpenConfig,
  onStart,
}: StartStepsProps) {
  const hasConfig = canStart
  const showStep3 = hasConfig

  return (
    <Card className="border-0 shadow-md bg-surface overflow-hidden">
      <div className="h-1 bg-brand-gradient" />
      <CardContent className="p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-title text-text">
              Comece sua jornada em 3 passos
            </h1>
            <div className="mt-1 text-muted font-normal text-[16px] leading-[28px] font-sans">
              Mantenha a mesma regra, apenas siga o fluxo abaixo para iniciar.
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="start-steps-card start-steps-card--delay-1 rounded-xl border border-[rgba(14,165,233,0.55)] bg-[linear-gradient(135deg,rgba(14,165,233,0.45)_0%,rgba(59,130,246,0.32)_50%,rgba(99,102,241,0.28)_100%)] p-4 transition">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-small font-semibold text-muted uppercase tracking-wide">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ds-primary)] text-center text-[11px] font-semibold leading-none text-white shadow-sm">
                  1
                </span>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            </div>
            <div className="mt-3 rounded-lg border border-white/60 bg-white/85 p-2 text-[rgba(15,23,42,0.9)] shadow-sm">
              <div className="text-ui font-semibold">Escolha filtros</div>
              <div className="mt-1 flex items-start gap-2 text-small text-muted">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[rgba(148,163,184,0.6)] bg-white/80 text-[rgba(107,114,128,1)]">
                  <Info className="h-3 w-3" />
                </span>
                <span>🔎 Refine por carreira, concurso, matéria e dificuldade.</span>
              </div>
            </div>
          </div>

          <div
            className={`start-steps-card start-steps-card--delay-2 rounded-xl border p-4 transition ${
              hasConfig
                ? "border-[rgba(34,197,94,0.55)] bg-[linear-gradient(135deg,rgba(34,197,94,0.45)_0%,rgba(16,185,129,0.32)_50%,rgba(59,130,246,0.28)_100%)]"
                : "border-[rgba(79,107,255,0.55)] bg-[linear-gradient(135deg,rgba(79,107,255,0.45)_0%,rgba(139,76,255,0.32)_50%,rgba(236,72,153,0.24)_100%)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-small font-semibold text-muted uppercase tracking-wide">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ds-primary)] text-center text-[11px] font-semibold leading-none text-white shadow-sm">
                  2
                </span>
              </div>
              {hasConfig ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <Circle className="h-5 w-5 text-brand-blue" />
              )}
            </div>
            <div className="mt-3 rounded-lg border border-white/60 bg-white/85 p-2 text-[rgba(15,23,42,0.9)] shadow-sm">
              <div className="text-ui font-semibold">Defina tempo e quantidade</div>
              <div className="mt-1 flex items-start gap-2 text-small text-muted">
                <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[rgba(148,163,184,0.6)] bg-white/80 text-[rgba(107,114,128,1)]">
                  <Info className="h-3 w-3" />
                </span>
                <span>⏱️ Configure o ritmo e o total de questões.</span>
              </div>
              <div className="mt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={`btn btn-primary w-full justify-center ${
                    hasConfig ? "" : "animate-pulse"
                  }`}
                  onClick={onOpenConfig}
                  disabled={!!isBusy}
                >
                  <Settings2 className="h-4 w-4" />
                  Configurar
                </Button>
              </div>
            </div>
          </div>

          {showStep3 ? (
            <div className="start-steps-card start-steps-card--delay-3 rounded-xl border border-[rgba(34,197,94,0.55)] bg-[linear-gradient(135deg,rgba(34,197,94,0.45)_0%,rgba(16,185,129,0.32)_100%)] p-4 transition">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-small font-semibold text-muted uppercase tracking-wide">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ds-primary)] text-center text-[11px] font-semibold leading-none text-white shadow-sm">
                    3
                  </span>
                </div>
                <Circle className="h-5 w-5 text-brand-blue" />
              </div>
              <div className="mt-3 rounded-lg border border-white/60 bg-white/85 p-2 text-[rgba(15,23,42,0.9)] shadow-sm">
                <div className="text-ui font-semibold">Inicie a sessão</div>
                <div className="mt-1 flex items-start gap-2 text-small text-muted">
                  <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[rgba(148,163,184,0.6)] bg-white/80 text-[rgba(107,114,128,1)]">
                    <Info className="h-3 w-3" />
                  </span>
                  <span>🚀 Receba a primeira questão e comece.</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="start-steps-card start-steps-card--delay-3 rounded-xl border border-[rgba(79,107,255,0.55)] bg-[linear-gradient(135deg,rgba(79,107,255,0.35)_0%,rgba(16,185,129,0.22)_100%)] p-4 transition">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-small font-semibold text-muted uppercase tracking-wide">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--ds-primary)] text-center text-[11px] font-semibold leading-none text-white shadow-sm">
                    3
                  </span>
                </div>
                <Lock className="h-5 w-5 text-muted" />
              </div>
              <div className="mt-3 rounded-lg border border-white/60 bg-white/85 p-2 text-[rgba(15,23,42,0.9)] shadow-sm">
                <div className="text-ui font-semibold">Inicie a sessão</div>
                <div className="mt-1 flex items-start gap-2 text-small text-muted">
                  <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[rgba(148,163,184,0.6)] bg-white/80 text-[rgba(107,114,128,1)]">
                    <Info className="h-3 w-3" />
                  </span>
                  <span>🔒 Defina tempo e quantidade para liberar este passo.</span>
                </div>
              </div>
            </div>
          )}
        </div>

      </CardContent>
    </Card>
  )
}

