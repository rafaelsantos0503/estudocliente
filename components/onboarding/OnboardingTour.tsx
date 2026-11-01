"use client"

import { useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"

const TOUR_KEY = "qs_onboarding_tour_pending"
const AUTH_EVENT = "qs-auth-change"
const USER_KEY = "qs_user_profile_v1"

type TourStep = {
  id: string
  title: string
  description: string
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "inicio",
    title: "In\u00edcio",
    description: "Seu painel principal com atalhos para acompanhar tudo em tempo real.",
  },
  {
    id: "questoes",
    title: "Quest\u00f5es",
    description: "Treine com milhares de quest\u00f5es filtradas para seu concurso.",
  },
  {
    id: "revisao",
    title: "Revis\u00e3o",
    description: "Revise seus erros para aumentar reten\u00e7\u00e3o e consolidar aprendizado.",
  },
  {
    id: "anotacoes",
    title: "Anota\u00e7\u00f5es",
    description: "Organize insights, resumos e lembretes das mat\u00e9rias.",
  },
  {
    id: "cronograma",
    title: "Cronograma",
    description: "Acesse seu planejamento e acompanhe o que estudar em cada dia.",
  },
  {
    id: "estatisticas",
    title: "Desempenho",
    description: "Veja indicadores de evolu\u00e7\u00e3o, consist\u00eancia e metas.",
  },
  {
    id: "ranking",
    title: "Ranking",
    description: "Compare sua performance no concurso e na plataforma.",
  },
  {
    id: "conquistas",
    title: "Conquistas",
    description: "Acompanhe seus marcos e recompensas de progresso.",
  },
  {
    id: "concursos",
    title: "Concursos",
    description: "Fique de olho nos editais, alertas e atualiza\u00e7\u00f5es mais importantes.",
  },
  {
    id: "taf",
    title: "TAF",
    description: "Atalho para o m\u00f3dulo TAF quando dispon\u00edvel no seu perfil.",
  },
  {
    id: "scanner",
    title: "Scanner",
    description: "Atalho para analisar recorr\u00eancia de mat\u00e9rias e comparar edi\u00e7\u00f5es.",
  },
  {
    id: "toolbox-toggle",
    title: "Caixa de ferramentas",
    description: "Use este bot\u00e3o para abrir e fechar os atalhos r\u00e1pidos da lateral direita.",
  },
  {
    id: "toolbox-subjects",
    title: "Caixa de ferramentas: Mat\u00e9rias",
    description: "Abre um resumo de mat\u00e9rias com foco, revis\u00e3o e prioridades.",
  },
  {
    id: "toolbox-achievements",
    title: "Caixa de ferramentas: Conquistas",
    description: "Mostra seus desbloqueios recentes e progresso por metas.",
  },
  {
    id: "toolbox-review",
    title: "Caixa de ferramentas: Revis\u00e3o",
    description: "Acesso r\u00e1pido \u00e0 fila de quest\u00f5es erradas para revisar.",
  },
  {
    id: "toolbox-cronograma",
    title: "Caixa de ferramentas: Cronograma",
    description: "Exibe atalhos do cronograma de estudos e a agenda atual.",
  },
  {
    id: "toolbox-ranking",
    title: "Caixa de ferramentas: Ranking",
    description: "Mostra sua posi\u00e7\u00e3o e o top do ranking do concurso.",
  },
  {
    id: "toolbox-pomodoro",
    title: "Caixa de ferramentas: Pomodoro",
    description: "Inicie ciclos de foco para estudar com ritmo e pausas planejadas.",
  },
]

const updateLocalFirstAccess = () => {
  if (typeof window === "undefined") return
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    window.localStorage.setItem(
      USER_KEY,
      JSON.stringify({ ...parsed, firstAccess: false })
    )
    window.dispatchEvent(new CustomEvent(AUTH_EVENT))
  } catch {
    return
  }
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

const getStoredUserFirstName = () => {
  if (typeof window === "undefined") return ""
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return ""
  try {
    const parsed = JSON.parse(raw) as { nomeCompleto?: string }
    const normalized = parsed.nomeCompleto?.trim() ?? ""
    if (!normalized) return ""
    return normalized.split(/\s+/)[0] ?? ""
  } catch {
    return ""
  }
}

export function OnboardingTour() {
  const pathname = usePathname()
  const [phase, setPhase] = useState<"idle" | "prompt" | "running">("idle")
  const [stepIndex, setStepIndex] = useState(0)
  const [visibleSteps, setVisibleSteps] = useState<TourStep[]>([])
  const [isEligible, setIsEligible] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null)
  const [userFirstName, setUserFirstName] = useState("")

  const activeSteps = visibleSteps.length ? visibleSteps : TOUR_STEPS
  const currentStep = activeSteps[stepIndex] ?? activeSteps[0] ?? TOUR_STEPS[0]
  const totalSteps = activeSteps.length
  const isLastStep = stepIndex >= totalSteps - 1

  useEffect(() => {
    if (typeof window === "undefined") return

    const sync = () => {
      const session = getStoredSession()
      const validSession = isSessionValid(session)
      const roleId = session?.accessToken ? getJwtRoleId(session.accessToken) : null
      const pending = window.localStorage.getItem(TOUR_KEY) === "1"
      setUserFirstName(getStoredUserFirstName())
      setIsPending(pending)
      setIsEligible(
        validSession &&
          roleId !== 5 &&
          pathname !== "/login" &&
          !pathname.startsWith("/onboarding")
      )
    }

    sync()
    window.addEventListener(AUTH_EVENT, sync as EventListener)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(AUTH_EVENT, sync as EventListener)
      window.removeEventListener("storage", sync)
    }
  }, [pathname])

  useEffect(() => {
    if (!isEligible) {
      if (phase !== "idle") setPhase("idle")
      return
    }
    if (!isPending) return
    if (phase === "idle") {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(TOUR_KEY)
      }
      setPhase("prompt")
    }
  }, [isEligible, isPending, phase])

  useEffect(() => {
    if (phase === "idle") return
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previous
    }
  }, [phase])

  useEffect(() => {
    if (phase !== "running") return

    const updateTarget = () => {
      if (!currentStep) {
        setTargetRect(null)
        return
      }

      if (currentStep.id.startsWith("toolbox-") && currentStep.id !== "toolbox-toggle") {
        const toggleButton = document.querySelector(
          '[data-tour-id="toolbox-toggle"]'
        ) as HTMLButtonElement | null
        const shouldOpenToolbox = toggleButton?.getAttribute("aria-label")?.includes("Abrir atalhos")
        if (toggleButton && shouldOpenToolbox) {
          toggleButton.click()
        }
      }

      const element = document.querySelector(
        `[data-tour-id="${currentStep.id}"]`
      ) as HTMLElement | null
      if (!element) {
        setTargetRect(null)
        return
      }
      const rect = element.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        setTargetRect(null)
        return
      }
      setTargetRect(rect)
    }

    updateTarget()
    window.addEventListener("resize", updateTarget)
    window.addEventListener("scroll", updateTarget, true)
    return () => {
      window.removeEventListener("resize", updateTarget)
      window.removeEventListener("scroll", updateTarget, true)
    }
  }, [currentStep, phase])

  const tooltipStyle = useMemo(() => {
    if (typeof window === "undefined") return {}
    const width = Math.min(340, window.innerWidth - 32)
    const height = 190
    if (!targetRect) {
      return {
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width,
      }
    }

    const padding = 16
    const hasSpaceBelow = targetRect.bottom + height + 16 < window.innerHeight
    const top = hasSpaceBelow
      ? targetRect.bottom + 16
      : targetRect.top - height - 16
    const left = targetRect.left + targetRect.width / 2 - width / 2

    return {
      top: clamp(top, padding, window.innerHeight - height - padding),
      left: clamp(left, padding, window.innerWidth - width - padding),
      width,
    }
  }, [targetRect])

  const completeTour = () => {
    if (typeof window === "undefined") return
    window.localStorage.removeItem(TOUR_KEY)
    updateLocalFirstAccess()
    window.dispatchEvent(new CustomEvent(AUTH_EVENT))
    setPhase("idle")
    setStepIndex(0)
    setVisibleSteps([])
  }

  const startTour = () => {
    const availableSteps = TOUR_STEPS.filter((step) => {
      const target = document.querySelector(`[data-tour-id="${step.id}"]`) as
        | HTMLElement
        | HTMLButtonElement
        | null
      if (!target) return false
      const isAriaDisabled = target.getAttribute("aria-disabled") === "true"
      const isNativeDisabled = "disabled" in target && Boolean(target.disabled)
      return !isAriaDisabled && !isNativeDisabled
    })
    if (!availableSteps.length) {
      completeTour()
      return
    }
    setVisibleSteps(availableSteps)
    setStepIndex(0)
    setPhase("running")
  }

  const handleNext = () => {
    if (isLastStep) {
      completeTour()
      return
    }
    setStepIndex((prev) => Math.min(prev + 1, totalSteps - 1))
  }

  const handlePrevious = () => {
    setStepIndex((prev) => Math.max(prev - 1, 0))
  }

  if (phase === "idle") return null

  return (
    <>
      {phase === "prompt" ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" aria-hidden="true" />
          <div className="relative w-full max-w-md rounded-[28px] border border-white/30 bg-white p-6 shadow-2xl">
            <div className="text-md font-semibold text-muted">
              {userFirstName ? `Seja bem-vindo(a), ${userFirstName}` : "Seja bem-vindo(a)"}
            </div>
            <h2 className="mt-3 font-display text-2xl text-text">
              {"Gostaria de fazer um tour?"}
            </h2>
            <p className="mt-2 text-sm text-muted">
              {"Vamos passar pelo menu lateral e pela caixa de ferramentas para você conhecer cada funcionalidade."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={startTour} className="rounded-full">
                Fazer tour
              </Button>
              <Button variant="outline" onClick={completeTour} className="rounded-full">
                {"N\u00e3o quero"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {phase === "running" ? (
        <div className="fixed inset-0 z-[2100]">
          <div className="absolute inset-0" aria-hidden="true" />
          {targetRect ? (
            <div
              className="absolute rounded-2xl border-2 border-white/90 shadow-[0_0_0_1px_rgba(255,255,255,0.25)]"
              style={{
                top: Math.max(targetRect.top - 8, 8),
                left: Math.max(targetRect.left - 8, 8),
                width: targetRect.width + 16,
                height: targetRect.height + 16,
                boxShadow: "0 0 0 9999px rgba(15,23,42,0.55)",
              }}
            />
          ) : (
            <div className="absolute inset-0 bg-slate-950/55" aria-hidden="true" />
          )}

          <div
            className="absolute rounded-[22px] border border-white/30 bg-white p-5 shadow-2xl"
            style={tooltipStyle}
          >
            <h3 className="text-lg font-semibold text-text">{currentStep.title}</h3>
            <p className="mt-2 text-sm text-muted">{currentStep.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={completeTour} className="rounded-full">
                Pular tour
              </Button>
              {stepIndex > 0 ? (
                <Button variant="ghost" size="sm" onClick={handlePrevious} className="rounded-full">
                  Voltar
                </Button>
              ) : null}
              <Button size="sm" onClick={handleNext} className="rounded-full">
                {isLastStep ? "Concluir" : "Pr\u00f3ximo"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
