"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useEffect, useRef } from "react"
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Play,
  Settings2,
  Square,
  X,
  XCircle,
} from "lucide-react"

interface StatsPanelProps {
  answeredCount: number
  totalQuestions: number
  acertos: number
  erros: number
  timeBadgeLabel: string
  isSessionRunning: boolean
  isBusy?: boolean
  canStart: boolean
  configOpen: boolean
  onConfigOpenChange: (open: boolean) => void
  onToggleSession: () => void
  questionCountValue: string
  durationMinValue: string
  onQuestionCountChange: (value: string) => void
  onDurationMinChange: (value: string) => void
}

export function StatsPanel({
  answeredCount,
  totalQuestions,
  acertos,
  erros,
  timeBadgeLabel,
  isSessionRunning,
  isBusy,
  canStart,
  configOpen,
  onConfigOpenChange,
  onToggleSession,
  questionCountValue,
  durationMinValue,
  onQuestionCountChange,
  onDurationMinChange,
}: StatsPanelProps) {
  const totalRespondidas = acertos + erros
  const percentAcerto = totalRespondidas > 0 ? Math.round((acertos / totalRespondidas) * 100) : 0
  const disabled = !isSessionRunning && !canStart
  const clickBlocked = !!isBusy
  const popoverRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!configOpen) return

    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (popoverRef.current?.contains(target)) return
      onConfigOpenChange(false)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onConfigOpenChange(false)
    }

    document.addEventListener("mousedown", onMouseDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onMouseDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [configOpen, onConfigOpenChange])

  return (
    <div className="space-y-4">
      <Card className="border-0 shadow-md bg-surface overflow-hidden">
        <div className="h-1 bg-brand-gradient" />
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-4">

            <div className="relative ml-auto" ref={popoverRef}>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="bg-[color:var(--ds-surface-2)] text-muted border-border"
                >
                  <Clock className="w-3 h-3 mr-1" />
                  {timeBadgeLabel}
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-[color:var(--ds-surface-2)] text-muted border-border"
                >
                  <BookOpen className="w-3 h-3 mr-1" />
                  {totalQuestions} questões
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 rounded-xl text-muted hover:text-text"
                  onClick={() => onConfigOpenChange(!configOpen)}
                  disabled={!!isBusy || isSessionRunning}
                  aria-label="Configurar sessão"
                  title={isSessionRunning ? "Pare a sessão para configurar" : "Configurar sessão"}
                >
                  <Settings2 className="h-4 w-4" />
                </Button>
              </div>

              {configOpen ? (
                <div className="absolute right-0 top-full z-[60] w-[320px] mt-2 rounded-xl border border-border bg-surface shadow-lg">
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-ui font-semibold text-text">Configurar</div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-lg text-muted hover:text-text"
                        onClick={() => onConfigOpenChange(false)}
                        aria-label="Fechar"
                        title="Fechar"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                        Tempo
                      </Label>
                      <Select value={durationMinValue} onValueChange={onDurationMinChange}>
                      <SelectTrigger className="h-10 cursor-pointer bg-[color:var(--ds-surface-2)] pr-9 appearance-none bg-no-repeat bg-[length:14px_14px] bg-[right_0.75rem_center] bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2020%2020%27%3E%3Cpath%20d=%27M5.5%207.5%2010%2012l4.5-4.5%27%20fill=%27none%27%20stroke=%27%236B7280%27%20stroke-width=%271.8%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27/%3E%3C/svg%3E')]">
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          {[1, 10, 20, 30, 40, 50, 60].map((minutes) => (
                            <SelectItem key={minutes} value={String(minutes)}>
                              {`${minutes} minutos`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                        Quantidade de Questões
                      </Label>
                      <Select value={questionCountValue} onValueChange={onQuestionCountChange}>
                      <SelectTrigger className="h-10 cursor-pointer bg-[color:var(--ds-surface-2)] pr-9 appearance-none bg-no-repeat bg-[length:14px_14px] bg-[right_0.75rem_center] bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%2020%2020%27%3E%3Cpath%20d=%27M5.5%207.5%2010%2012l4.5-4.5%27%20fill=%27none%27%20stroke=%27%236B7280%27%20stroke-width=%271.8%27%20stroke-linecap=%27round%27%20stroke-linejoin=%27round%27/%3E%3C/svg%3E')]">
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          {[25, 50, 100, 150, 200].map((count) => (
                            <SelectItem key={count} value={String(count)}>
                              {`${count} questões`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div
            className={`grid grid-cols-3 gap-3 mb-4 ${!isSessionRunning ? "opacity-60" : ""}`}
          >
            <div className="text-center p-3 rounded-xl border border-border bg-[linear-gradient(90deg,#E8FFF7_0%,#D6FFF0_100%)] dark:bg-[linear-gradient(90deg,rgba(6,78,59,0.55)_0%,rgba(4,120,87,0.48)_100%)]">
              <div className="text-label font-semibold uppercase tracking-wide mb-1 text-text/80 dark:text-slate-100/85">
                Acertos
              </div>
              <div className="flex items-center justify-center gap-1 text-text">
                <span className="text-xl font-bold">{acertos}</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
              </div>
            </div>
            <div className="text-center p-3 rounded-xl border border-border bg-[linear-gradient(90deg,#FFECEC_0%,#FFE1DA_100%)] dark:bg-[linear-gradient(90deg,rgba(127,29,29,0.55)_0%,rgba(153,27,27,0.45)_100%)]">
              <div className="text-label font-semibold uppercase tracking-wide mb-1 text-text/80 dark:text-slate-100/85">
                Erros
              </div>
              <div className="flex items-center justify-center gap-1 text-text">
                <span className="text-xl font-bold">{erros}</span>
                <XCircle className="w-4 h-4 text-red-600 dark:text-red-300" />
              </div>
            </div>
            <div className="text-center p-3 rounded-xl border border-border bg-[linear-gradient(90deg,#EAF0FF_0%,#DCE6FF_100%)] dark:bg-[linear-gradient(90deg,rgba(30,58,138,0.55)_0%,rgba(29,78,216,0.45)_100%)]">
              <div className="text-label font-semibold uppercase tracking-wide mb-1 text-text/80 dark:text-slate-100/85">
                Questões
              </div>
              <div className="text-xl font-bold text-text">
                {answeredCount}/{totalQuestions}
              </div>
            </div>
          </div>

          <div
            className={`p-3 rounded-xl bg-[color:var(--ds-surface-2)] border border-border ${
              !isSessionRunning ? "opacity-60" : ""
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-small font-semibold text-muted">Taxa de acerto</span>
              <span className="text-lg font-bold text-brand-blue">{percentAcerto}%</span>
            </div>
            <Progress value={percentAcerto} className="h-2" />
          </div>

          <div className="mt-4">
            <Button
              type="button"
              onClick={() => {
                if (clickBlocked) return
                onToggleSession()
              }}
              disabled={disabled}
              aria-disabled={disabled || clickBlocked}
              className={`w-full h-11 shadow-md ${
                isSessionRunning
                  ? "bg-[linear-gradient(135deg,rgba(239,68,68,1)_0%,rgba(220,38,38,1)_100%)] text-white hover:opacity-90"
                  : "bg-[linear-gradient(135deg,#079E6E_0%,#24D19B_100%)] text-white hover:opacity-90"
              }`}
            >
              {isSessionRunning ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isSessionRunning ? "Parar" : "Iniciar"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
