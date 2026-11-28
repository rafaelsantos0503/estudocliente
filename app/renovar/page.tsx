"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { redirect, useSearchParams } from "next/navigation"
import { PAYMENTS_ENABLED } from "@/lib/features"
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  CircleAlert,
  Database,
  Filter,
  ListChecks,
  Loader2,
  Medal,
  NotebookPen,
  PenLine,
  Radar,
  RotateCcw,
  Star,
  Trophy,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { ApiError, apiFetch } from "@/lib/http"
import { clearRenewalContext, readRenewalContext, type RenewalReason } from "@/lib/renewal"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

type PlanFeatures = {
  careers_limit: number
  simulations_per_week: number | null
  reports_limit_type: string
}

type PlanApi = {
  codigo: string
  baseCode?: string
  nome: string
  precoCentavos: number
  moeda: string
  periodicidade: "mensal" | "anual"
  careers_limit?: number
  simulations_per_week?: number | null
  reports_limit_type?: string
}

type PlanGroupResponse = {
  code: string
  name: string
  monthly_price: number | null
  annual_price: number | null
  currency: string
  features?: PlanFeatures | null
  is_active: boolean
  sort_order?: number
}

type PlansResponse = {
  plans?: PlanGroupResponse[]
  planos?: PlanApi[]
}

type CheckoutResponse = {
  checkoutUrl: string
}

type BillingPeriod = "mensal" | "anual"

type PlanPairKey = string

const REASON_COPY: Record<RenewalReason, string> = {
  expired: "Sua assinatura expirou.",
  inactive: "Sua assinatura está inativa.",
  cancelled: "Sua assinatura foi cancelada.",
}

const formatCurrency = (valueInCents: number, currency = "BRL") =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(valueInCents / 100)

const normalizeEmail = (value: string | null): string => (value ?? "").trim().toLowerCase()

const normalizeReason = (value: string | null): RenewalReason | null => {
  const normalized = (value ?? "").trim().toLowerCase()
  if (normalized === "expired" || normalized === "inactive" || normalized === "cancelled") {
    return normalized
  }
  if (normalized === "expirada") return "expired"
  if (normalized === "inativa") return "inactive"
  if (normalized === "cancelada") return "cancelled"
  return null
}

const ensurePlanCodePeriod = (code: string, periodicidade: "mensal" | "anual") => {
  const token =
    periodicidade === "mensal" ? /(^|[_-])(mensal|monthly|month)($|[_-])/i : /(^|[_-])(anual|annual|year|yr)($|[_-])/i
  if (token.test(code)) return code
  return `${code}_${periodicidade === "mensal" ? "MENSAL" : "ANUAL"}`
}

const stripPlanCodePeriod = (code: string) =>
  code.replace(/[_-]?(mensal|monthly|month|anual|annual|year|yr)$/i, "")

const normalizeFeatures = (features?: PlanFeatures | null): PlanFeatures => ({
  careers_limit: features?.careers_limit ?? 0,
  simulations_per_week: features?.simulations_per_week ?? null,
  reports_limit_type: features?.reports_limit_type ?? "NONE",
})

const normalizePlansResponse = (response: PlansResponse): PlanApi[] => {
  if (response.planos && response.planos.length > 0) {
    return response.planos.map((plan) => ({
      ...plan,
      baseCode: plan.baseCode ?? stripPlanCodePeriod(plan.codigo),
    }))
  }

  const plans = response.plans ?? []
  const normalized: PlanApi[] = []
  plans
    .filter((plan) => plan.is_active)
    .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
    .forEach((plan) => {
      const features = normalizeFeatures(plan.features)
      if (plan.monthly_price !== null) {
        normalized.push({
          codigo: ensurePlanCodePeriod(plan.code.toUpperCase(), "mensal"),
          baseCode: plan.code,
          nome: plan.name,
          precoCentavos: Math.round(plan.monthly_price * 100),
          moeda: plan.currency,
          periodicidade: "mensal",
          ...features,
        })
      }
      if (plan.annual_price !== null) {
        normalized.push({
          codigo: ensurePlanCodePeriod(plan.code.toUpperCase(), "anual"),
          baseCode: plan.code,
          nome: plan.name,
          precoCentavos: Math.round(plan.annual_price * 100),
          moeda: plan.currency,
          periodicidade: "anual",
          ...features,
        })
      }
    })

  return normalized.sort((a, b) => a.precoCentavos - b.precoCentavos)
}

const sharedPlanBenefits = [
  "Banco de questões",
  "Filtros por banca, matéria e dificuldade",
  "Revisão de erros e acompanhamento do progresso",
  "Cronograma de estudos",
  "Radar de concursos",
  "Metas diárias e semanais de questões",
  "Anotações de estudo",
  "Ranking por desempenho",
  "Conquistas e marcos de evolução",
  "Favoritos e alertas de concursos",
] as const

const planBenefitsByTier = {
  essencial: [
    "5.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (1 geração por concurso por mês)",
    ...sharedPlanBenefits,
  ],
  premium: [
    "10.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (2 gerações por concurso por mês)",
    ...sharedPlanBenefits,
  ],
  concurseiro: [
    "20.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (4 gerações por concurso por mês)",
    ...sharedPlanBenefits,
  ],
} as const

type PlanTier = keyof typeof planBenefitsByTier

const inferPlanTierFromIdentity = (plan: Pick<PlanApi, "nome" | "codigo" | "baseCode">): PlanTier | null => {
  const tokens = `${plan.nome ?? ""} ${plan.codigo ?? ""} ${plan.baseCode ?? ""}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

  if (tokens.includes("essencial") || tokens.includes("essential")) return "essencial"
  if (tokens.includes("premium")) return "premium"
  if (tokens.includes("concurseiro") || tokens.includes("pro")) return "concurseiro"
  return null
}

const formatReportsLimit = (value?: string) => {
  const normalized = (value ?? "NONE").trim().toUpperCase()
  if (normalized === "UNLIMITED") return "Relatórios ilimitados"
  if (normalized === "MONTHLY") return "Relatórios mensais"
  if (normalized === "WEEKLY") return "Relatórios semanais"
  if (normalized === "DAILY") return "Relatórios diários"
  if (normalized === "NONE") return "Sem relatórios"
  return `Relatórios: ${normalized.toLowerCase().replace(/_/g, " ")}`
}

const buildPlanBenefits = (plan: PlanApi) => {
  const tier = inferPlanTierFromIdentity(plan)
  if (tier) {
    return planBenefitsByTier[tier]
  }

  return [
    `Carreiras: até ${plan.careers_limit ?? 0}`,
    plan.simulations_per_week === null || plan.simulations_per_week === undefined
      ? "Simulados ilimitados"
      : `${plan.simulations_per_week} simulados por semana`,
    formatReportsLimit(plan.reports_limit_type),
  ]
}

const planTierSortWeight: Record<PlanTier, number> = {
  essencial: 1,
  premium: 2,
  concurseiro: 3,
}

const resolveBillingPeriod = (plan: PlanApi): BillingPeriod => {
  const normalized = (plan.periodicidade ?? "").toLowerCase()
  if (normalized === "mensal" || normalized === "anual") {
    return normalized as BillingPeriod
  }

  const fallbackKey = `${plan.codigo ?? ""} ${plan.nome ?? ""}`.toLowerCase()
  if (fallbackKey.includes("anual") || fallbackKey.includes("annual") || fallbackKey.includes("year")) {
    return "anual"
  }
  return "mensal"
}

const getPlanPairKey = (plan: PlanApi): PlanPairKey => {
  const raw = `${plan.codigo ?? ""} ${plan.nome ?? ""}`.toLowerCase()
  return raw
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((token) => !["mensal", "monthly", "month", "anual", "annual", "year", "yr"].includes(token))
    .join("-")
}

const getTierMarketingCopy = (plan: PlanApi) => {
  const tier = inferPlanTierFromIdentity(plan)
  if (tier === "essencial") return "Para quem está começando e quer consistência."
  if (tier === "premium") return "Para estudar forte e evoluir mais rápido."
  if (tier === "concurseiro") return "Para manter ritmo forte com os recursos completos da plataforma."
  return "Escolha o plano ideal para retomar seu ritmo de estudos."
}

const defaultBenefitIcons: LucideIcon[] = [
  Database,
  PenLine,
  TrendingUp,
  BarChart3,
  Filter,
  RotateCcw,
  CalendarDays,
  Radar,
  ListChecks,
  NotebookPen,
  Trophy,
  Medal,
  Star,
]

const resolveBenefitIcon = (benefit: string, index: number): LucideIcon => {
  if (/relat[oó]rios?/i.test(benefit)) return TrendingUp
  return defaultBenefitIcons[index] ?? BookOpen
}

export default function RenewalPage() {
  if (!PAYMENTS_ENABLED) redirect("/")
  return <RenewalPageContent />
}

function RenewalPageContent() {
  const searchParams = useSearchParams()
  const [plans, setPlans] = useState<PlanApi[]>([])
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("mensal")
  const [email, setEmail] = useState("")
  const [reason, setReason] = useState<RenewalReason | null>(null)
  const [isLoadingPlans, setIsLoadingPlans] = useState(true)
  const [isCheckoutBusy, setIsCheckoutBusy] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const queryEmail = normalizeEmail(searchParams.get("email"))
    const queryReason = normalizeReason(searchParams.get("reason"))
    const storedContext = readRenewalContext()

    setEmail(queryEmail || storedContext?.email || "")
    setReason(queryReason ?? storedContext?.reason ?? null)
    clearRenewalContext()
  }, [searchParams])

  useEffect(() => {
    let mounted = true
    const loadPlans = async () => {
      setIsLoadingPlans(true)
      setErrorMessage(null)
      try {
        const response = await apiFetch<PlansResponse>("/plans", { method: "GET", cache: "no-store" })
        if (!mounted) return
        setPlans(normalizePlansResponse(response))
      } catch (error) {
        if (!mounted) return
        const message =
          error instanceof ApiError ? error.message : "Não foi possível carregar os planos de renovação."
        setErrorMessage(message)
      } finally {
        if (mounted) setIsLoadingPlans(false)
      }
    }

    void loadPlans()
    return () => {
      mounted = false
    }
  }, [])

  const reasonCopy = useMemo(() => (reason ? REASON_COPY[reason] : null), [reason])
  const plansByPeriod = useMemo(() => {
    const grouped: Record<BillingPeriod, PlanApi[]> = {
      mensal: [],
      anual: [],
    }

    plans.forEach((plan) => {
      grouped[resolveBillingPeriod(plan)].push(plan)
    })

    const sortPlans = (items: PlanApi[]) =>
      items.slice().sort((a, b) => {
        const tierA = inferPlanTierFromIdentity(a)
        const tierB = inferPlanTierFromIdentity(b)
        const rankA = tierA ? planTierSortWeight[tierA] : 99
        const rankB = tierB ? planTierSortWeight[tierB] : 99
        if (rankA !== rankB) return rankA - rankB
        if (a.precoCentavos !== b.precoCentavos) return a.precoCentavos - b.precoCentavos
        return a.nome.localeCompare(b.nome)
      })

    return {
      mensal: sortPlans(grouped.mensal),
      anual: sortPlans(grouped.anual),
    }
  }, [plans])

  const monthlyPlansByKey = useMemo(() => {
    const map = new Map<PlanPairKey, PlanApi>()
    plansByPeriod.mensal.forEach((plan) => {
      map.set(getPlanPairKey(plan), plan)
    })
    return map
  }, [plansByPeriod.mensal])

  const visiblePlans = plansByPeriod[billingPeriod]
  const hasBothBillingPeriods = plansByPeriod.mensal.length > 0 && plansByPeriod.anual.length > 0

  const annualSavingsPercent = useMemo(() => {
    const savings = plansByPeriod.anual
      .map((annualPlan) => {
        const monthlyPlan = monthlyPlansByKey.get(getPlanPairKey(annualPlan))
        if (!monthlyPlan) return null
        const baseline = monthlyPlan.precoCentavos * 12
        if (baseline <= 0 || baseline <= annualPlan.precoCentavos) return null
        return Math.round(((baseline - annualPlan.precoCentavos) / baseline) * 100)
      })
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value))

    if (savings.length === 0) return null
    return Math.round(savings.reduce((acc, value) => acc + value, 0) / savings.length)
  }, [monthlyPlansByKey, plansByPeriod.anual])

  useEffect(() => {
    if (plans.length === 0) return
    if (plansByPeriod[billingPeriod].length > 0) return
    if (plansByPeriod.mensal.length > 0) {
      setBillingPeriod("mensal")
      return
    }
    if (plansByPeriod.anual.length > 0) {
      setBillingPeriod("anual")
    }
  }, [billingPeriod, plans, plansByPeriod])

  const handleCheckout = async (plan: PlanApi) => {
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) {
      setErrorMessage("Informe o e-mail da sua conta para continuar.")
      return
    }

    setErrorMessage(null)
    setIsCheckoutBusy(plan.codigo)
    try {
      const response = await apiFetch<CheckoutResponse>("/checkout", {
        method: "POST",
        body: JSON.stringify({
          planCode: plan.codigo,
          renewalEmail: normalizedEmail,
        }),
      })

      if (response.checkoutUrl) {
        window.location.assign(response.checkoutUrl)
        return
      }

      setErrorMessage("Não foi possível iniciar o checkout.")
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Não foi possível iniciar o checkout."
      setErrorMessage(message)
      toast.error(message)
    } finally {
      setIsCheckoutBusy(null)
    }
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(160deg,#eef2ff_0%,#f8fafc_48%,#eff6ff_100%)] px-6 py-10 sm:py-16">
      <section className="mx-auto w-full max-w-5xl rounded-[28px] border border-border bg-white/95 p-8 shadow-[0_28px_64px_rgba(15,23,42,0.14)] sm:p-10">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-ui text-amber-800">
          <CircleAlert className="h-4 w-4" />
          Renovação necessária
        </div>

        <h1 className="text-title text-text">Renove sua assinatura para voltar ao app</h1>
        <p className="mt-3 text-body text-muted">
          Escolha um plano e conclua o pagamento para liberar novamente seu acesso.
        </p>
        {reasonCopy ? <p className="mt-2 text-small text-muted">{reasonCopy}</p> : null}

        <div className="mt-8 rounded-2xl border border-border bg-[color:var(--ds-surface)] p-4 sm:p-5">
          <label htmlFor="renewal-email" className="text-label text-muted">
            E-mail da conta
          </label>
          <input
            id="renewal-email"
            type="email"
            autoComplete="email"
            value={email}
            disabled
            readOnly
            placeholder="seuemail@dominio.com"
            className="mt-2 h-11 w-full rounded-md border border-border bg-slate-100 px-3 text-body text-text opacity-100 outline-none"
          />
        </div>

        {errorMessage ? (
          <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-small text-red-700">
            {errorMessage}
          </div>
        ) : null}

        {hasBothBillingPeriods ? (
          <div className="mt-8 flex flex-col items-center gap-3">
            <div
              role="radiogroup"
              aria-label="Período de cobrança"
              className="inline-flex items-center rounded-full border border-brand-blue/25 bg-[color:var(--ds-surface-2)] p-1 shadow-[0_12px_24px_rgba(30,42,79,0.12)]"
            >
              {([
                { value: "mensal", label: "Mensal" },
                { value: "anual", label: "Anual" },
              ] as const).map((option) => {
                const isActive = billingPeriod === option.value
                const isAnnual = option.value === "anual"
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setBillingPeriod(option.value)}
                    className={[
                      "flex min-w-[130px] items-center justify-center gap-2 rounded-full px-5 py-2 text-ui font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue",
                      isActive ? "bg-white text-text shadow-sm" : "text-muted hover:text-text",
                    ].join(" ")}
                  >
                    <span>{option.label}</span>
                    {isAnnual && annualSavingsPercent ? (
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-micro font-semibold text-white">
                        -{annualSavingsPercent}%
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
            {annualSavingsPercent ? (
              <p className="text-body text-muted">Economize {annualSavingsPercent}% com plano anual</p>
            ) : (
              <p className="text-body text-muted">Alterne entre mensal e anual para comparar</p>
            )}
          </div>
        ) : null}

        {isLoadingPlans ? (
          <div className="mt-8 flex items-center gap-2 text-small text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando planos...
          </div>
        ) : visiblePlans.length === 0 ? (
          <Card className="mt-8 border-border bg-white">
            <CardContent className="p-5 text-small text-muted">
              Nenhum plano {billingPeriod} disponível no momento.
            </CardContent>
          </Card>
        ) : (
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((plan) => {
              const benefits = buildPlanBenefits(plan)
              const tier = inferPlanTierFromIdentity(plan)
              const isFeatured = tier === "premium"
              const planPeriod = resolveBillingPeriod(plan)
              const monthlyEquivalentCents =
                planPeriod === "anual" ? Math.round(plan.precoCentavos / 12) : null
              const displayedPriceCents =
                planPeriod === "anual" ? monthlyEquivalentCents ?? Math.round(plan.precoCentavos / 12) : plan.precoCentavos
              return (
                <Card
                  key={plan.codigo}
                  className={[
                    "relative h-full border-border bg-white transition-all duration-200",
                    isFeatured
                      ? "border-2 border-[color:var(--brand-blue-dark)] shadow-[0_22px_46px_rgba(4,1,108,0.18)]"
                      : "shadow-[0_14px_34px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_40px_rgba(15,23,42,0.12)]",
                  ].join(" ")}
                >
                  {isFeatured ? (
                    <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-gradient px-5 py-1 text-ui font-semibold text-white shadow-md">
                      Mais Popular
                    </div>
                  ) : null}

                  <CardContent className={["flex h-full flex-col gap-4 p-5", isFeatured ? "pt-7" : ""].join(" ")}>
                    <div className="space-y-2 text-center">
                      <p className="font-display text-h2 text-text">{plan.nome}</p>
                      <p className="text-h4 text-text">
                        {formatCurrency(displayedPriceCents, plan.moeda)}
                        <span className="ml-1 text-body text-muted">/mês</span>
                      </p>
                      <p className="text-body text-muted">{getTierMarketingCopy(plan)}</p>
                    </div>

                    <ul className="mt-2 flex-1 space-y-2 text-small leading-relaxed text-muted">
                      {benefits.map((benefit, index) => {
                        const BenefitIcon = resolveBenefitIcon(benefit, index)
                        return (
                        <li key={`${plan.codigo}-${benefit}`} className="flex items-start gap-2">
                            <BenefitIcon className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand-blue-dark)]" />
                          <span className="break-words">{benefit}</span>
                        </li>
                        )
                      })}
                    </ul>
                    <div className="mt-4 pt-2">
                      <Button
                        className="w-full"
                        disabled={isCheckoutBusy !== null}
                        onClick={() => void handleCheckout(plan)}
                      >
                        {isCheckoutBusy === plan.codigo ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Redirecionando...
                          </>
                        ) : (
                          <>
                            Renovar
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3 text-small text-muted">
          <span>Se preferir, você também pode usar a área de planos autenticada.</span>
          <Link href="/login" className="text-brand-blue hover:underline">
            Voltar ao login
          </Link>
        </div>
      </section>
    </main>
  )
}
