"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "../../lib/http"
import { cn } from "../../lib/cn"
import { Card, CardContent } from "../ui/card"
import { Button } from "../ui/button"
import { Badge } from "../ui/badge"

type PlanApi = {
  codigo: string
  baseCode?: string
  nome: string
  precoCentavos: number
  moeda: string
  periodicidade: "mensal" | "anual"
  careers_limit: number
  simulations_per_week: number | null
  reports_limit_type: string
}

type PlanFeatures = {
  careers_limit: number
  simulations_per_week: number | null
  reports_limit_type: string
}

type PlanGroupResponse = {
  code: string
  name: string
  monthly_price: number | null
  annual_price: number | null
  currency: string
  features: PlanFeatures
  is_active: boolean
  sort_order: number
}

type BillingPeriod = "mensal" | "anual"
type PlanPairKey = string
type ActivePlan = {
  id: string
  code: string
  name: string
  price_cents: number
  currency: string
  periodicity: BillingPeriod
  careers_limit: number
  simulations_per_week: number | null
  reports_limit_type: string
}

type SubscriptionApi = {
  id: string
  status: "active" | "trial" | "past_due" | "inactive" | "cancelled" | "expired" | string
  trial_ends_at: string | null
  current_period_start: string | null
  current_period_end: string | null
  cancel_at_period_end: boolean
  canceled_at: string | null
  mp_preapproval_id: string | null
  provider_status: string | null
  checkout_external_reference: string | null
}

type PaymentApi = {
  mp_payment_id: string | null
  mp_merchant_order_id?: string | null
  external_reference?: string | null
  status: string
  paid_at: string | null
  amount: number
  currency: string
  created_at: string | null
  payment_method_id?: string | null
  payment_type_id?: string | null
  payment_method_label?: string | null
  payment_type_label?: string | null
  card_last_four_digits?: string | null
  due_at?: string | null
}

type PaymentStatusFilter = "all" | "approved" | "pending" | "rejected" | "refunded"

type PaymentPagination = {
  page: number
  page_size: number
  total: number
  total_pages: number
}

type SubscriptionPaymentsResponse = {
  payments: PaymentApi[]
  pagination: PaymentPagination
  filters: {
    from: string | null
    to: string | null
    status: string[]
  }
  server_time: string
}

type MeSubscriptionResponse = {
  subscription: SubscriptionApi | null
  plan: {
    id: string
    code: string
    name: string
    price_cents?: number
    price?: number
    currency: string
    periodicity?: "mensal" | "anual"
    billing_period?: "MONTHLY" | "ANNUAL"
    careers_limit?: number
    simulations_per_week?: number | null
    reports_limit_type?: string
    features?: PlanFeatures
  } | null
  pending_change?: {
    id: string
    change_type: "DOWNGRADE" | "UPGRADE"
    status: string
    effective_at: string | null
    target_plan?: {
      id: string
      code: string
      name: string
      billing_period?: "MONTHLY" | "ANNUAL"
      price?: number
    } | null
  } | null
  last_plan_change_at?: string | null
  payments: PaymentApi[]
  server_time: string
}

type QuestionQuotaSummary = {
  scope?: "MONTHLY" | "TRIAL"
  limit_type?: string
  limitType?: string
  limit?: number
  used?: number
  remaining?: number
  additional_remaining?: number
  remaining_total?: number
}

type StatsQuotaResponse = {
  questions?: QuestionQuotaSummary | null
  performance_insights?: QuestionQuotaSummary | null
}

type PlansResponse = {
  plans?: PlanGroupResponse[]
  planos?: PlanApi[]
}

type CheckoutResponse = {
  checkoutUrl: string
}

type PlanChangeUpgrade = {
  mode: "UPGRADE_CHARGED"
  charge_amount: number
  credit_applied: number
  new_period_end: string
  checkout_url: string | null
  checkoutUrl?: string | null
}

type PlanChangeDowngrade = {
  mode: "DOWNGRADE_SCHEDULED"
  effective_at: string
}

type PlanChangeResponse = PlanChangeUpgrade | PlanChangeDowngrade

const INACTIVE_SUBSCRIPTION_STATUSES = new Set(["inactive", "cancelled", "canceled", "expired"])

const formatDate = (value?: string | null) => {
  if (!value) return "-"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "-"
  return date.toLocaleDateString("pt-BR")
}

const normalizeCurrencySpacing = (value: string) => value.replace(/\u00a0/g, " ")

const formatCurrency = (valueInCents: number, currency = "BRL") => {
  const value = valueInCents / 100
  return normalizeCurrencySpacing(
    new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value),
  )
}

const formatAmount = (amount: number, currency = "BRL") => {
  return normalizeCurrencySpacing(
    new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(amount),
  )
}

const toNonNegativeInt = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  return Math.max(0, Math.floor(value))
}

const resolvePaymentMethodText = (payment: PaymentApi) => {
  const base = payment.payment_method_label ?? payment.payment_method_id ?? "-"
  if (!base || base === "-") return "-"
  if (!payment.card_last_four_digits) return base
  return `${base} **** ${payment.card_last_four_digits}`
}

const resolvePaymentTypeText = (payment: PaymentApi) => {
  return payment.payment_type_label ?? payment.payment_type_id ?? "-"
}

const formatReportsLimit = (value: string) => {
  const normalized = value.trim().toUpperCase()
  if (normalized === "UNLIMITED") return "Relatórios ilimitados"
  if (normalized === "MONTHLY") return "Relatórios mensais"
  if (normalized === "WEEKLY") return "Relatórios semanais"
  if (normalized === "DAILY") return "Relatórios diários"
  if (normalized === "NONE") return "Sem relatórios"
  return `Relatórios: ${normalized.toLowerCase().replace(/_/g, " ")}`
}

const normalizeBillingPeriodValue = (value?: string | null): BillingPeriod | null => {
  if (!value) return null
  const normalized = value.trim().toUpperCase()
  if (normalized === "MENSAL" || normalized === "MONTHLY" || normalized === "MONTH") return "mensal"
  if (normalized === "ANUAL" || normalized === "ANNUAL" || normalized === "YEAR" || normalized === "YR") {
    return "anual"
  }
  return null
}

const inferBillingPeriodFromCode = (code: string) => {
  const normalized = code.toLowerCase()
  if (normalized.includes("anual") || normalized.includes("annual") || normalized.includes("year")) {
    return "anual"
  }
  return "mensal"
}

const ensurePlanCodePeriod = (code: string, period: BillingPeriod) => {
  const suffixToken =
    period === "mensal" ? /(^|[_-])(mensal|monthly|month)($|[_-])/i : /(^|[_-])(anual|annual|year|yr)($|[_-])/i
  if (suffixToken.test(code)) return code
  return `${code}_${period === "mensal" ? "MENSAL" : "ANUAL"}`
}

const stripPlanCodePeriod = (code: string) =>
  code.replace(/[_-]?(mensal|monthly|month|anual|annual|year|yr)$/i, "")

const toCents = (value?: number | null) => {
  if (value === null || value === undefined || Number.isNaN(value)) return 0
  return Math.round(value * 100)
}

const normalizeFeatures = (features?: PlanFeatures | null) => ({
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

  const normalized: PlanApi[] = []
  const plans = response.plans ?? []
  plans
    .filter((plan) => plan.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .forEach((plan) => {
      const shared = normalizeFeatures(plan.features)
      if (plan.monthly_price !== null) {
        normalized.push({
          codigo: ensurePlanCodePeriod(plan.code, "mensal"),
          baseCode: plan.code,
          nome: plan.name,
          precoCentavos: toCents(plan.monthly_price),
          moeda: plan.currency,
          periodicidade: "mensal",
          ...shared,
        })
      }
      if (plan.annual_price !== null) {
        normalized.push({
          codigo: ensurePlanCodePeriod(plan.code, "anual"),
          baseCode: plan.code,
          nome: plan.name,
          precoCentavos: toCents(plan.annual_price),
          moeda: plan.currency,
          periodicidade: "anual",
          ...shared,
        })
      }
    })
  return normalized
}

const normalizeActivePlan = (plan: MeSubscriptionResponse["plan"] | null): ActivePlan | null => {
  if (!plan) return null
  const period =
    normalizeBillingPeriodValue(plan.periodicity) ??
    normalizeBillingPeriodValue(plan.billing_period) ??
    inferBillingPeriodFromCode(plan.code)
  const features = normalizeFeatures(
    plan.features ?? {
      careers_limit: plan.careers_limit ?? 0,
      simulations_per_week: plan.simulations_per_week ?? null,
      reports_limit_type: plan.reports_limit_type ?? "NONE",
    },
  )
  const priceCents = plan.price_cents ?? toCents(plan.price)
  return {
    id: plan.id,
    code: ensurePlanCodePeriod(plan.code, period),
    name: plan.name,
    price_cents: priceCents,
    currency: plan.currency,
    periodicity: period,
    ...features,
  }
}

const planPairStopwords = new Set([
  "plano",
  "mensal",
  "monthly",
  "month",
  "mes",
  "1m",
  "anual",
  "annual",
  "year",
  "yr",
  "12m",
  "12mes",
  "12meses",
])

const getPlanPairKey = (plan: PlanApi): PlanPairKey => {
  // Deterministic pairing helper: removes period tokens from code/name to match monthly<->annual tiers.
  const raw = `${plan.codigo ?? ""} ${plan.nome ?? ""}`.toLowerCase()
  const tokens = raw.split(/[^a-z0-9]+/).filter(Boolean)
  return tokens.filter((token) => !planPairStopwords.has(token)).join("-")
}

const resolveBillingPeriod = (plan: PlanApi): BillingPeriod => {
  const normalizedPeriod = (plan.periodicidade ?? "").toLowerCase()
  if (normalizedPeriod === "mensal" || normalizedPeriod === "anual") {
    return normalizedPeriod as BillingPeriod
  }

  // Fallback: if the API stops sending periodicidade, infer from code/name.
  const fallbackKey = `${plan.codigo ?? ""} ${plan.nome ?? ""}`.toLowerCase()
  if (fallbackKey.includes("anual") || fallbackKey.includes("annual") || fallbackKey.includes("year")) {
    return "anual"
  }
  return "mensal"
}

const sharedPlanFeatures = [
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

const landingPlanFeaturesByTier = {
  essencial: [
    "5.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (1 geração por concurso por mês)",
    ...sharedPlanFeatures,
  ],
  premium: [
    "10.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (2 gerações por concurso por mês)",
    ...sharedPlanFeatures,
  ],
  concurseiro: [
    "20.000 questões respondidas por mês",
    "Simulados personalizados",
    "Relatórios e estatísticas de desempenho (4 gerações por concurso por mês)",
    ...sharedPlanFeatures,
  ],
} as const

type PlanTier = keyof typeof landingPlanFeaturesByTier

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

const tierOrder = ["essencial", "premium", "concurseiro"] as const

const getTierRank = (name?: string, code?: string) => {
  const key = `${name ?? ""} ${code ?? ""}`.toLowerCase()
  const index = tierOrder.findIndex((tier) => key.includes(tier))
  return index === -1 ? 99 : index
}

const buildStatusBadge = (subscription: SubscriptionApi | null) => {
  if (!subscription) {
    return {
      label: "Sem assinatura",
      className: "!bg-[color:var(--ds-surface-2)] !text-text !border-border",
    }
  }

  if (subscription.cancel_at_period_end && !INACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status)) {
    return {
      label: "Cancelamento agendado",
      className: "!bg-amber-100 !text-amber-800 !border-amber-200",
    }
  }

  switch (subscription.status) {
    case "active":
      return { label: "Ativa", className: "!bg-emerald-100 !text-emerald-800 !border-emerald-200" }
    case "trial":
      return { label: "Trial", className: "!bg-sky-100 !text-sky-800 !border-sky-200" }
    case "past_due":
      return { label: "Em atraso", className: "!bg-amber-100 !text-amber-800 !border-amber-200" }
    case "inactive":
      return { label: "Inativa", className: "!bg-slate-100 !text-slate-700 !border-slate-200" }
    case "cancelled":
    case "canceled":
      return { label: "Cancelada", className: "!bg-slate-100 !text-slate-700 !border-slate-200" }
    case "expired":
      return { label: "Expirada", className: "!bg-slate-100 !text-slate-700 !border-slate-200" }
    default:
      return { label: "", className: "!bg-slate-100 !text-slate-700 !border-slate-200" }
  }
}

export const shouldUseCheckoutForSubscription = (subscription: SubscriptionApi | null): boolean =>
  Boolean(subscription && INACTIVE_SUBSCRIPTION_STATUSES.has(subscription.status))

const buildPaymentStatus = (status: string) => {
  const normalized = status.trim().toLowerCase()
  if (normalized === "approved") {
    return { label: "Aprovado", className: "!bg-emerald-100 !text-emerald-800 !border-emerald-200" }
  }
  if (normalized === "pending" || normalized === "in_process") {
    return { label: "Pendente", className: "!bg-amber-100 !text-amber-800 !border-amber-200" }
  }
  if (normalized === "refunded") {
    return { label: "Reembolsado", className: "!bg-sky-100 !text-sky-800 !border-sky-200" }
  }
  if (normalized === "chargeback" || normalized === "charged_back") {
    return { label: "Chargeback", className: "!bg-rose-100 !text-rose-800 !border-rose-200" }
  }
  if (normalized === "rejected" || normalized === "cancelled") {
    return { label: "Recusado", className: "!bg-rose-100 !text-rose-800 !border-rose-200" }
  }
  return { label: status, className: "!bg-slate-100 !text-slate-700 !border-slate-200" }
}

const PAYMENTS_PAGE_SIZE_DEFAULT = 10

const DEFAULT_PAYMENT_PAGINATION: PaymentPagination = {
  page: 1,
  page_size: PAYMENTS_PAGE_SIZE_DEFAULT,
  total: 0,
  total_pages: 0,
}

const PAYMENT_STATUS_OPTIONS: Array<{ value: PaymentStatusFilter; label: string; apiValue: string | null }> = [
  { value: "all", label: "Todos", apiValue: null },
  { value: "approved", label: "Aprovado", apiValue: "approved" },
  { value: "pending", label: "Pendente", apiValue: "pending,in_process" },
  { value: "rejected", label: "Recusado", apiValue: "rejected,cancelled" },
  { value: "refunded", label: "Reembolsado", apiValue: "refunded" },
]

const PLAN_CHIP_CLASS = "inline-flex items-center rounded-none px-3 py-1.5 text-base font-semibold leading-none"
const PLAN_CHIP_STYLE = { backgroundColor: "#E8F4EC", color: "#007A4D" }

const resolvePaymentStatusApiValue = (value: PaymentStatusFilter): string | null =>
  PAYMENT_STATUS_OPTIONS.find((option) => option.value === value)?.apiValue ?? null

const parseDateInputStart = (value: string): string | null => {
  if (!value) return null
  const date = new Date(`${value}T00:00:00`)
  if (!Number.isFinite(date.getTime())) return null
  return date.toISOString()
}

const parseDateInputEnd = (value: string): string | null => {
  if (!value) return null
  const date = new Date(`${value}T23:59:59.999`)
  if (!Number.isFinite(date.getTime())) return null
  return date.toISOString()
}

const buildPlanFeatures = (plan: PlanApi) => {
  const tier = inferPlanTierFromIdentity(plan)
  if (tier) {
    return landingPlanFeaturesByTier[tier]
  }

  const features = [
    `Carreiras: até ${plan.careers_limit}`,
    plan.simulations_per_week === null
      ? "Simulados ilimitados"
      : `${plan.simulations_per_week} simulados por semana`,
    formatReportsLimit(plan.reports_limit_type),
  ]
  return features
}

type TrialInfo = {
  isActive: boolean
  isImplicit: boolean
}

const getTrialInfo = (subscription: SubscriptionApi | null): TrialInfo => {
  if (!subscription) {
    return {
      isActive: true,
      isImplicit: true,
    }
  }

  const normalizedStatus = subscription.status.trim().toLowerCase()
  if (normalizedStatus !== "trial") {
    return {
      isActive: false,
      isImplicit: false,
    }
  }

  return {
    isActive: true,
    isImplicit: false,
  }
}

type PlanBillingToggleProps = {
  value: BillingPeriod
  onChange: (value: BillingPeriod) => void
}

const PlanBillingToggle = ({ value, onChange }: PlanBillingToggleProps) => (
  <div
    role="radiogroup"
    aria-label="Período de cobrança"
    className="inline-flex items-center rounded-full border border-border bg-[color:var(--ds-surface-2)] p-1"
  >
    {([
      { value: "mensal", label: "Mensal" },
      { value: "anual", label: "Anual" },
    ] as const).map((option) => {
      const isActive = value === option.value
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={isActive}
          onClick={() => onChange(option.value)}
          data-testid={`billing-period-${option.value}`}
          className={cn(
            "min-w-[110px] rounded-full px-4 py-2 text-ui font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue",
            isActive
              ? "bg-white text-text shadow-sm"
              : "text-muted hover:text-text",
          )}
        >
          {option.label}
        </button>
      )
    })}
  </div>
)

type PlanCardProps = {
  plan: PlanApi
  isCurrent: boolean
  isTrialActive: boolean
  isCheckoutBusy: boolean
  currentTierRank: number | null
  monthlyComparison?: PlanApi | null
  isTransitioning: boolean
  highlightEquivalent: boolean
  onSelect: (plan: PlanApi) => void
}

const PlanCard = ({
  plan,
  isCurrent,
  isTrialActive,
  isCheckoutBusy,
  currentTierRank,
  monthlyComparison,
  isTransitioning,
  highlightEquivalent,
  onSelect,
}: PlanCardProps) => {
  const features = buildPlanFeatures(plan)
  const planRank = getTierRank(plan.nome, plan.codigo)
  const hasTierInfo = currentTierRank !== null && currentTierRank < 90 && planRank < 90
  const isUpgrade = hasTierInfo ? planRank > currentTierRank : false
  const isCurrentTrialAction = isCurrent && isTrialActive
  const actionLabel = isCurrent
    ? isCurrentTrialAction
      ? "Finalizar pagamento"
      : "Plano atual"
    : isUpgrade
      ? "Fazer upgrade"
      : "Escolher este plano"
  const isActionDisabled = isCurrent ? !isTrialActive : false
  const isBusyDisabled = isCurrentTrialAction && isCheckoutBusy
  const planPeriod = resolveBillingPeriod(plan)
  const isAnnual = planPeriod === "anual"
  const billingLabel = isAnnual ? "Plano anual" : "Plano mensal"
  const monthlyEquivalentCents = isAnnual ? Math.round(plan.precoCentavos / 12) : null
  const primaryPriceCents = isAnnual ? monthlyEquivalentCents ?? plan.precoCentavos : plan.precoCentavos
  const primaryPrice = formatCurrency(primaryPriceCents, plan.moeda)
  const annualEquivalent = isAnnual ? formatCurrency(plan.precoCentavos, plan.moeda) : null
  const annualBaselineCents = monthlyComparison ? monthlyComparison.precoCentavos * 12 : null
  const savingsCents =
    monthlyComparison && annualBaselineCents !== null
      ? annualBaselineCents - plan.precoCentavos
      : null
  const showSavingsBadge = Boolean(savingsCents && savingsCents > 0)
  const savingsLabel = showSavingsBadge ? formatCurrency(savingsCents ?? 0, plan.moeda) : null
  const savingsPercent = showSavingsBadge
    ? Math.round((savingsCents ?? 0) / (annualBaselineCents ?? 1) * 100)
    : null

  return (
    <Card
      className={cn(
        "transition-shadow md:h-full",
        isTransitioning ? "plan-card-animate" : undefined,
        isCurrent
          ? isTrialActive
            ? "!border-amber-300 !bg-amber-50 ring-1 ring-amber-200 shadow-md dark:!border-amber-400/65 dark:!bg-amber-950/45 dark:ring-amber-400/35"
            : "!border-emerald-400 !bg-emerald-50 ring-1 ring-emerald-200 shadow-md dark:!border-emerald-400/65 dark:!bg-emerald-950/40 dark:ring-emerald-400/35"
          : "hover:shadow-md",
      )}
      data-testid={`plan-card-${plan.codigo}`}
    >
      <CardContent className="flex flex-col gap-4 md:h-full">
        <div className="flex items-start justify-between gap-3">
          <div>
            {isCurrent ? (
              <div
                className={cn(
                  "mb-1 inline-flex items-center text-[12px] font-semibold",
                  isTrialActive
                    ? "text-amber-800 dark:text-amber-200"
                    : "text-emerald-700 dark:text-emerald-200",
                )}
              >
                <span>{isTrialActive ? "Finalize o pagamento" : "Plano atual"}</span>
              </div>
            ) : null}
            <div className="text-h5 font-display text-text">{plan.nome}</div>
            <div className="mt-1 text-small text-muted">{billingLabel}</div>
          </div>
          {isCurrent ? (
            <Badge
              variant="outline"
              className={cn(
                "border",
                isTrialActive
                  ? "!bg-amber-200 !text-amber-900 !border-amber-300 dark:!bg-amber-500/20 dark:!text-amber-100 dark:!border-amber-400/55"
                  : "!bg-emerald-600 !text-white !border-emerald-600 dark:!bg-emerald-500/20 dark:!text-emerald-100 dark:!border-emerald-400/55",
              )}
            >
              {isTrialActive ? "Trial" : "Atual"}
            </Badge>
          ) : null}
        </div>

        <div>
          <div className="text-h4 text-text" data-testid={`plan-primary-${plan.codigo}`}>
            <span className={cn(isAnnual && highlightEquivalent ? "plan-equivalent-highlight" : undefined)}>
              {primaryPrice}
            </span>{" "}
            <span className="text-small text-muted">/ mês</span>
          </div>
          {isAnnual && annualEquivalent ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="text-small text-muted" data-testid={`plan-equivalent-${plan.codigo}`}>
                Equivalente a {annualEquivalent} / ano
              </div>
              {showSavingsBadge && savingsLabel ? (
                <span
                  className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"
                  data-testid={`plan-savings-${plan.codigo}`}
                >
                  Economize {savingsLabel} ({savingsPercent}%)
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <ul className="flex-1 space-y-2.5 text-small leading-relaxed text-muted">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <span className="mt-1 h-2 w-2 rounded-full bg-brand-blue" />
              <span className="break-words">{feature}</span>
            </li>
          ))}
        </ul>

        <div className="mt-auto">
          <Button
            className={cn(
              "w-full",
              isCurrent
                ? isTrialActive
                  ? "!border-amber-300 !bg-amber-100 !text-amber-900 shadow-sm dark:!border-amber-400/65 dark:!bg-amber-500/18 dark:!text-amber-50 disabled:opacity-100 disabled:cursor-default"
                  : "!border-emerald-300 !bg-emerald-100 !text-emerald-800 shadow-sm dark:!border-emerald-400/65 dark:!bg-emerald-500/18 dark:!text-emerald-50 disabled:opacity-100 disabled:cursor-default"
                : undefined,
            )}
            variant={isCurrent ? "outline" : "default"}
            onClick={() => onSelect(plan)}
            disabled={isActionDisabled || isBusyDisabled}
            data-testid={`select-plan-${plan.codigo}`}
          >
            {actionLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

type PlanGridProps = {
  plans: PlanApi[]
  billingPeriod: BillingPeriod
  currentPlanCode: string | null
  isTrialActive: boolean
  isCheckoutBusy: boolean
  currentTierRank: number | null
  monthlyPlansByKey: Map<PlanPairKey, PlanApi>
  isPeriodTransitioning: boolean
  highlightAnnualEquivalent: boolean
  embedded?: boolean
  onSelect: (plan: PlanApi) => void
}

const PlanGrid = ({
  plans,
  billingPeriod,
  currentPlanCode,
  isTrialActive,
  isCheckoutBusy,
  currentTierRank,
  monthlyPlansByKey,
  isPeriodTransitioning,
  highlightAnnualEquivalent,
  embedded = false,
  onSelect,
}: PlanGridProps) => {
  const renderPlanCard = (plan: PlanApi) => {
    const planMatchCode = ensurePlanCodePeriod(plan.codigo, resolveBillingPeriod(plan))
    const isCurrent = planMatchCode === currentPlanCode
    const comparisonKey = getPlanPairKey(plan)
    const monthlyComparison =
      resolveBillingPeriod(plan) === "anual"
        ? monthlyPlansByKey.get(comparisonKey) ?? null
        : null

    return (
      <PlanCard
        plan={plan}
        isCurrent={isCurrent}
        isTrialActive={isTrialActive && isCurrent}
        isCheckoutBusy={isCheckoutBusy}
        currentTierRank={currentTierRank}
        monthlyComparison={monthlyComparison}
        isTransitioning={isPeriodTransitioning}
        highlightEquivalent={highlightAnnualEquivalent && billingPeriod === "anual"}
        onSelect={onSelect}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div
        className="grid grid-cols-1 gap-3 pb-2 md:grid-cols-2 lg:grid-cols-3"
        data-testid={embedded ? "plan-cards-embedded-grid" : "plan-cards-grid"}
      >
        {plans.map((plan) => (
          <div key={`${embedded ? "embedded" : "plan"}-${plan.codigo}`} className="h-full w-full min-w-0">
            {renderPlanCard(plan)}
          </div>
        ))}
      </div>
    </div>
  )
}

type SubscriptionCardProps = {
  subscription: SubscriptionApi | null
  activePlan: ActivePlan | null
  pendingChange: MeSubscriptionResponse["pending_change"] | null
  questionQuota: QuestionQuotaSummary | null
  performanceInsightsQuota: QuestionQuotaSummary | null
  statusBadge: { label: string; className: string }
  trialInfo: TrialInfo
  allowTrialDetails: boolean
  hasSubscription: boolean
  hasPlans: boolean
  canCancel: boolean
  canReactivate: boolean
  activeTab: "subscription" | "payments"
  showTabSelector: boolean
  payments: PaymentApi[]
  isPaymentsLoading: boolean
  paymentsError: string | null
  paymentsPagination: PaymentPagination
  paymentsFilterFrom: string
  paymentsFilterTo: string
  paymentsFilterStatus: PaymentStatusFilter
  isCancelPendingBusy: boolean
  onTabChange: (tab: "subscription" | "payments") => void
  onPaymentsFilterFromChange: (value: string) => void
  onPaymentsFilterToChange: (value: string) => void
  onPaymentsFilterStatusChange: (value: PaymentStatusFilter) => void
  onClearPaymentsFilters: () => void
  onPreviousPaymentsPage: () => void
  onNextPaymentsPage: () => void
  onCancel: () => void
  onCancelPendingChange: () => void
  onReactivate: () => void
  onManagePlan?: () => void
}

const SubscriptionCard = ({
  subscription,
  activePlan,
  pendingChange,
  questionQuota,
  performanceInsightsQuota,
  statusBadge,
  trialInfo,
  allowTrialDetails,
  hasSubscription,
  hasPlans,
  canCancel,
  canReactivate,
  activeTab,
  showTabSelector,
  payments,
  isPaymentsLoading,
  paymentsError,
  paymentsPagination,
  paymentsFilterFrom,
  paymentsFilterTo,
  paymentsFilterStatus,
  isCancelPendingBusy,
  onTabChange,
  onPaymentsFilterFromChange,
  onPaymentsFilterToChange,
  onPaymentsFilterStatusChange,
  onClearPaymentsFilters,
  onPreviousPaymentsPage,
  onNextPaymentsPage,
  onCancel,
  onCancelPendingChange,
  onReactivate,
  onManagePlan,
}: SubscriptionCardProps) => {
  const isSubscriptionTab = activeTab === "subscription"
  const isCompactLayout = !showTabSelector
  const showSubscriptionPanel = showTabSelector ? isSubscriptionTab : activeTab === "subscription"
  const showPaymentsPanel = showTabSelector ? !isSubscriptionTab : activeTab === "payments"
  const shouldRenderBillingDetails = !trialInfo.isActive || allowTrialDetails
  const showPendingChange = Boolean(pendingChange && pendingChange.status === "SCHEDULED")
  const pendingTargetName = pendingChange?.target_plan?.name ?? "novo plano"
  const pendingEffectiveAt = pendingChange?.effective_at
    ? formatDate(pendingChange.effective_at)
    : "-"
  const currentPage = paymentsPagination.page
  const totalPages = paymentsPagination.total_pages
  const hasPreviousPage = currentPage > 1
  const hasNextPage = currentPage < totalPages
  const selectedStatusLabel =
    PAYMENT_STATUS_OPTIONS.find((option) => option.value === paymentsFilterStatus)?.label ?? "Todos"
  const hasFiltersApplied =
    paymentsFilterFrom.trim().length > 0 ||
    paymentsFilterTo.trim().length > 0 ||
    paymentsFilterStatus !== "all"
  const latestPayment = payments.find((entry) => entry.status.toLowerCase() === "approved") ?? payments[0] ?? null
  const paymentMethodText = latestPayment ? resolvePaymentMethodText(latestPayment) : "-"
  const paymentTypeText = latestPayment ? resolvePaymentTypeText(latestPayment) : "-"
  const paymentMethodDisplay = trialInfo.isActive ? "Disponível após pagamento" : paymentMethodText
  const paymentTypeDisplay = trialInfo.isActive ? "Disponível após pagamento" : paymentTypeText
  const periodLabel = activePlan?.periodicity === "anual" ? "Anual" : "Mensal"
  const shouldShowStatusBadge = Boolean(statusBadge.label) && statusBadge.label !== "Ativa"
  const resolveQuotaDisplay = (quota: QuestionQuotaSummary | null) => {
    const limit = toNonNegativeInt(quota?.limit)
    const used = toNonNegativeInt(quota?.used)
    const remainingFromApi = toNonNegativeInt(quota?.remaining)
    const additionalRemaining = Math.max(0, toNonNegativeInt(quota?.additional_remaining) ?? 0)
    const remainingTotalFromApi = toNonNegativeInt(quota?.remaining_total)
    const hasQuota = limit !== null && limit > 0 && used !== null
    const remainingPlan =
      hasQuota && limit !== null && used !== null
        ? Math.max(0, Math.min(limit, remainingFromApi ?? limit - used))
        : 0
    const remainingTotal =
      remainingTotalFromApi !== null ? Math.max(0, remainingTotalFromApi) : remainingPlan + additionalRemaining

    return {
      hasQuota,
      limit,
      used,
      remainingPlan,
      additionalRemaining,
      remainingTotal,
      scopeLabel: quota?.scope === "TRIAL" ? "do trial" : "do ciclo atual",
      limitLabel: limit !== null ? limit.toLocaleString("pt-BR") : "--",
      usedLabel: used !== null ? used.toLocaleString("pt-BR") : "--",
      remainingPlanLabel: remainingPlan.toLocaleString("pt-BR"),
      additionalRemainingLabel: additionalRemaining.toLocaleString("pt-BR"),
      remainingTotalLabel: remainingTotal.toLocaleString("pt-BR"),
    }
  }

  const questionCredits = resolveQuotaDisplay(questionQuota)
  const reportCredits = resolveQuotaDisplay(performanceInsightsQuota)
  const reportQuotaDescription = (() => {
    if (!reportCredits.hasQuota) {
      return "Não foi possível carregar a regra de quota de relatórios no momento."
    }

    const reportWord = reportCredits.limit === 1 ? "relatório" : "relatórios"
    if (performanceInsightsQuota?.scope === "TRIAL") {
      return `${reportCredits.limitLabel} ${reportWord} de concurso durante o trial.`
    }

    return `${reportCredits.limitLabel} ${reportWord} de concurso por mês.`
  })()
  const questionRemainingPercent =
    questionCredits.hasQuota && questionCredits.limit
      ? Math.min(100, Math.round((questionCredits.remainingPlan / questionCredits.limit) * 100))
      : 0
  const questionCircleBackground = questionCredits.hasQuota
    ? `conic-gradient(#10A37F ${questionRemainingPercent}%, rgba(148, 163, 184, 0.24) ${questionRemainingPercent}% 100%)`
    : "conic-gradient(rgba(148, 163, 184, 0.24) 0%, rgba(148, 163, 184, 0.24) 100%)"

  const content = (
    <>
      {!isCompactLayout ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-h5 font-display text-text">Sua assinatura</div>
            </div>
            {shouldShowStatusBadge ? (
              <Badge variant="outline" className={cn("border", statusBadge.className)}>
                {statusBadge.label}
              </Badge>
            ) : null}
          </div>
      ) : null}

      {shouldRenderBillingDetails ? (
        <>
            {showTabSelector ? (
              <div
                className="inline-flex items-center rounded-full border border-border bg-[color:var(--ds-surface-2)] p-1"
                role="tablist"
                aria-label="Detalhes de faturamento"
              >
                <button
                  type="button"
                  role="tab"
                  id="subscription-tab"
                  aria-selected={isSubscriptionTab}
                  aria-controls="subscription-panel"
                  onClick={() => onTabChange("subscription")}
                  data-testid="subscription-tab"
                  className={cn(
                    "min-w-[120px] rounded-full px-4 py-2 text-ui font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue",
                    isSubscriptionTab ? "bg-white text-text shadow-sm" : "text-muted hover:text-text",
                  )}
                >
                  Plano
                </button>
                <button
                  type="button"
                  role="tab"
                  id="payments-tab"
                  aria-selected={!isSubscriptionTab}
                  aria-controls="payments-panel"
                  onClick={() => onTabChange("payments")}
                  data-testid="payments-tab"
                  className={cn(
                    "min-w-[120px] rounded-full px-4 py-2 text-ui font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue",
                    !isSubscriptionTab ? "bg-white text-text shadow-sm" : "text-muted hover:text-text",
                  )}
                >
                  Faturas
                </button>
              </div>
            ) : null}

            <div
              role="tabpanel"
              id="subscription-panel"
              aria-labelledby="subscription-tab"
              hidden={!showSubscriptionPanel}
              className={cn(isCompactLayout ? "space-y-4" : "space-y-6")}
            >
              {hasSubscription ? (
                isCompactLayout ? (
                  <div className="rounded-xl border border-border p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-2 sm:min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-[22px] font-semibold leading-[1.15] text-text">
                            {`Plano ${activePlan?.name ?? "Atual"}`}
                          </h3>
                          <span
                            className="inline-flex h-6 items-center rounded-none px-2 text-[11px] font-semibold leading-none sm:h-8 sm:px-3 sm:text-[15px]"
                            style={PLAN_CHIP_STYLE}
                          >
                            {periodLabel}
                          </span>
                          {shouldShowStatusBadge ? (
                            <span
                              className={cn(
                                "inline-flex h-6 items-center rounded-none px-2 text-[11px] font-semibold leading-none border sm:h-8 sm:px-3 sm:text-[15px]",
                                statusBadge.className,
                              )}
                            >
                              {statusBadge.label}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-small text-muted">
                          {trialInfo.isActive
                            ? `Trial ate ${formatDate(subscription?.current_period_end)}`
                            : `Vencimento em ${formatDate(subscription?.current_period_end)}`}
                        </p>
                      </div>
                      {onManagePlan ? (
                        <div className="w-full sm:w-auto sm:shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 w-full rounded-full px-4 text-sm font-semibold sm:w-auto"
                            onClick={onManagePlan}
                          >
                            Gerenciar plano
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-[color:var(--ds-surface)] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-h4 font-display text-text">{activePlan?.name ?? "Plano atual"}</h3>
                          <span className={PLAN_CHIP_CLASS} style={PLAN_CHIP_STYLE}>
                            {periodLabel}
                          </span>
                        </div>
                        <p className="text-small text-muted">Vencimento em {formatDate(subscription?.current_period_end)}</p>
                      </div>
                      <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] px-4 py-2 text-right">
                        <div className="text-micro uppercase tracking-wide text-muted">Valor atual</div>
                        <div className="text-h6 font-semibold text-text">
                          {activePlan ? formatCurrency(activePlan.price_cents, activePlan.currency) : "-"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 border-t border-border/80 pt-4 md:grid-cols-3">
                      <div>
                        <div className="text-micro uppercase tracking-wide text-muted">Periodo</div>
                        <div className="mt-1 text-small font-semibold text-text">{periodLabel}</div>
                      </div>
                      <div>
                        <div className="text-micro uppercase tracking-wide text-muted">Como pagou</div>
                        <div className="mt-1 text-small font-semibold text-text">{paymentMethodDisplay}</div>
                      </div>
                      <div>
                        <div className="text-micro uppercase tracking-wide text-muted">Tipo de pagamento</div>
                        <div className="mt-1 text-small font-semibold text-text">{paymentTypeDisplay}</div>
                      </div>
                    </div>

                    {trialInfo.isActive ? (
                      <div className="mt-4 border-t border-border/80 pt-4 text-small text-muted">
                        Conta em trial: saldo de créditos e histórico detalhado aparecem após o primeiro pagamento.
                      </div>
                    ) : null}
                  </div>
                )
              ) : (
                <div
                  className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted"
                  data-testid="planos-empty"
                >
                  {trialInfo.isImplicit
                    ? "Conta em trial. Escolha um plano para remover limites e anuncios."
                    : "Nenhuma assinatura ativa encontrada. Escolha um plano para comecar."}
                </div>
              )}

              {hasSubscription ? (
                <div
                  className="rounded-xl border border-border/90 bg-[color:var(--ds-surface-2)]/70 p-4"
                  data-testid="questions-remaining-card"
                >
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <h4 className="font-display text-[22px] font-semibold leading-[1.15] text-text">Créditos</h4>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-3 md:border-r md:border-border/70 md:pr-4">
                        <div className="flex min-w-0 items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="text-label font-semibold text-text">Questões</div>
                            <p className="text-small leading-5 text-muted">
                              {questionCredits.hasQuota
                                ? `${questionCredits.usedLabel} de ${questionCredits.limitLabel} usadas ${questionCredits.scopeLabel}.`
                                : "Não foi possível carregar o saldo de questões no momento."}
                            </p>
                          </div>
                          <div
                            className="relative h-16 w-16 shrink-0 rounded-full"
                            style={{ background: questionCircleBackground }}
                            role="img"
                            aria-label={
                              questionCredits.hasQuota
                                ? `${questionCredits.remainingPlanLabel} questões restantes de ${questionCredits.limitLabel}`
                                : "Saldo de questões indisponível"
                            }
                          >
                            <div className="absolute inset-[6px] flex items-center justify-center rounded-full bg-[color:var(--ds-surface)] shadow-inner">
                              <span className="text-[16px] font-semibold leading-none text-text">
                                {questionCredits.remainingPlanLabel}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-1.5 border-t border-border/70 pt-2 text-small">
                          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                            <span className="text-muted">Plano:</span>
                            <span className="font-semibold text-text">{questionCredits.limitLabel}</span>
                          </div>
                          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                            <span className="text-muted">Adicionais:</span>
                            <span className="font-semibold text-emerald-700">
                              {questionCredits.additionalRemainingLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 md:pl-4">
                        <div className="flex min-h-16 min-w-0 items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="text-label font-semibold text-text">Relatórios</div>
                            <p className="text-small leading-5 text-muted">
                              {reportQuotaDescription}
                            </p>
                          </div>
                          <span className="inline-flex h-16 items-center shrink-0 text-[16px] font-semibold leading-none text-text">
                            {reportCredits.remainingPlanLabel}
                          </span>
                        </div>
                        <div className="space-y-1.5 border-t border-border/70 pt-2 text-small">
                          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                            <span className="text-muted">Plano:</span>
                            <span className="font-semibold text-text">{reportCredits.limitLabel}</span>
                          </div>
                          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                            <span className="text-muted">Adicionais:</span>
                            <span className="font-semibold text-emerald-700">
                              {reportCredits.additionalRemainingLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <div className="flex flex-wrap gap-3">
                  {canReactivate ? (
                    <Button
                      variant="outline"
                      className="border-emerald-200 text-emerald-700 hover:text-emerald-800"
                      onClick={onReactivate}
                      data-testid="reactivate-subscription"
                    >
                      Reativar
                    </Button>
                  ) : null}
                </div>
              </div>

              {subscription?.cancel_at_period_end ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-small text-amber-800">
                  Cancelamento agendado. O acesso permanece ativo ate o fim do periodo atual.
                </div>
              ) : null}
              {showPendingChange ? (
                <div
                  className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-small text-amber-800"
                  data-testid="pending-change-banner"
                >
                  <div className="font-semibold">Downgrade agendado</div>
                  <p className="mt-1">
                    Downgrade para {pendingTargetName} em {pendingEffectiveAt}.
                  </p>
                  <div className="mt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onCancelPendingChange}
                      disabled={isCancelPendingBusy}
                    >
                      {isCancelPendingBusy ? "Cancelando..." : "Cancelar downgrade"}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <div
              role="tabpanel"
              id="payments-panel"
              aria-labelledby="payments-tab"
              hidden={!showPaymentsPanel}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-label font-semibold text-text">Historico de faturas</div>
                  <p className="text-micro text-muted">
                    Visualize cobrancas, metodo de pagamento e documentos.
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className="border-border bg-[color:var(--ds-surface-2)] px-3 py-1 text-micro text-muted"
                >
                  {paymentsPagination.total} registro{paymentsPagination.total === 1 ? "" : "s"}
                </Badge>
              </div>

              <div
                className={cn(
                  "space-y-4",
                  isCompactLayout
                    ? undefined
                    : "rounded-xl border border-border/80 bg-[color:var(--ds-surface-2)] p-4 md:p-5",
                )}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="flex flex-col gap-2 text-small text-muted">
                    <span className="text-micro font-semibold uppercase tracking-wide text-muted">Data inicial</span>
                    <input
                      type="date"
                      value={paymentsFilterFrom}
                      onChange={(event) => onPaymentsFilterFromChange(event.currentTarget.value)}
                      className="h-11 rounded-lg border border-border bg-surface px-3 text-small text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue"
                      data-testid="payments-filter-from"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-small text-muted">
                    <span className="text-micro font-semibold uppercase tracking-wide text-muted">Data final</span>
                    <input
                      type="date"
                      value={paymentsFilterTo}
                      onChange={(event) => onPaymentsFilterToChange(event.currentTarget.value)}
                      className="h-11 rounded-lg border border-border bg-surface px-3 text-small text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue"
                      data-testid="payments-filter-to"
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-small text-muted">
                    <span className="text-micro font-semibold uppercase tracking-wide text-muted">Status</span>
                    <select
                      value={paymentsFilterStatus}
                      onChange={(event) =>
                        onPaymentsFilterStatusChange(event.currentTarget.value as PaymentStatusFilter)
                      }
                      className="h-11 rounded-lg border border-border bg-surface px-3 text-small text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue"
                      data-testid="payments-filter-status"
                    >
                      {PAYMENT_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2 lg:justify-end lg:pl-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onClearPaymentsFilters}
                      disabled={isPaymentsLoading}
                      data-testid="payments-filter-clear"
                      className="h-11 min-w-[112px] w-full sm:w-auto"
                    >
                      Limpar
                    </Button>
                  </div>
                </div>

                {hasFiltersApplied ? (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1" data-testid="payments-active-filters">
                    <span className="text-micro font-semibold uppercase tracking-wide text-muted">
                      Filtros ativos
                    </span>
                    {paymentsFilterFrom ? (
                      <Badge variant="outline" className="border-border bg-surface text-micro text-muted">
                        De: {paymentsFilterFrom}
                      </Badge>
                    ) : null}
                    {paymentsFilterTo ? (
                      <Badge variant="outline" className="border-border bg-surface text-micro text-muted">
                        Ate: {paymentsFilterTo}
                      </Badge>
                    ) : null}
                    {paymentsFilterStatus !== "all" ? (
                      <Badge variant="outline" className="border-border bg-surface text-micro text-muted">
                        Status: {selectedStatusLabel}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {paymentsError ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-small text-rose-700">
                  {paymentsError}
                </div>
              ) : null}

              <div
                className={cn(
                  "overflow-x-auto",
                  isCompactLayout ? undefined : "rounded-lg border border-border bg-surface",
                )}
              >
                <table className="w-full text-left text-small">
                  <thead className="bg-[color:var(--ds-surface-2)] text-muted">
                    <tr>
                      <th className="px-4 py-3.5 font-medium">Data</th>
                      <th className="px-4 py-3.5 font-medium">Valor</th>
                      <th className="px-4 py-3.5 font-medium">Status</th>
                      <th className="px-4 py-3.5 font-medium">Meio de Pagamento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isPaymentsLoading ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-muted">
                          <div className="flex items-center justify-center gap-2" role="status" aria-live="polite">
                            <span
                              aria-hidden
                              className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[rgba(30,42,79,0.18)] border-t-brand-blue"
                            />
                            <span>Carregando faturas...</span>
                          </div>
                        </td>
                      </tr>
                    ) : payments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-muted">
                          Nenhuma fatura encontrada.
                        </td>
                      </tr>
                    ) : (
                      payments.map((payment, index) => {
                        const badge = buildPaymentStatus(payment.status)

                        return (
                          <tr key={`${payment.mp_payment_id ?? payment.created_at ?? index}`}>
                            <td className="px-4 py-3.5">{formatDate(payment.paid_at ?? payment.created_at)}</td>
                            <td className="px-4 py-3.5">{formatAmount(payment.amount, payment.currency)}</td>
                            <td className="px-4 py-3.5">
                              <Badge
                                variant="outline"
                                className={cn("border !rounded-[6px] px-2.5 py-0.5", badge.className)}
                              >
                                {badge.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5">{resolvePaymentMethodText(payment)}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-small text-muted" data-testid="payments-pagination-label">
                  Pagina {currentPage} de {Math.max(1, totalPages)}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onPreviousPaymentsPage}
                    disabled={!hasPreviousPage || isPaymentsLoading}
                    data-testid="payments-page-prev"
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onNextPaymentsPage}
                    disabled={!hasNextPage || isPaymentsLoading}
                    data-testid="payments-page-next"
                  >
                    Proxima
                  </Button>
                </div>
              </div>
            </div>
        </>
      ) : null}
    </>
  )

  if (isCompactLayout) {
    return (
      <div data-testid="subscription-card" className="space-y-5">
        {content}
      </div>
    )
  }

  return (
    <Card data-testid="subscription-card">
      <CardContent className="space-y-6">{content}</CardContent>
    </Card>
  )
}

type PlanosPageProps = {
  embedded?: boolean
  mode?: "full" | "upgrade-only" | "payments-only" | "subscription-only"
  onManagePlan?: () => void
  onBackToSummary?: () => void
}

export function PlanosPage({
  embedded = false,
  mode = "full",
  onManagePlan,
  onBackToSummary,
}: PlanosPageProps) {
  const [plans, setPlans] = useState<PlanApi[]>([])
  const [subscription, setSubscription] = useState<SubscriptionApi | null>(null)
  const [activePlan, setActivePlan] = useState<ActivePlan | null>(null)
  const [questionQuota, setQuestionQuota] = useState<QuestionQuotaSummary | null>(null)
  const [performanceInsightsQuota, setPerformanceInsightsQuota] = useState<QuestionQuotaSummary | null>(null)
  const [pendingChange, setPendingChange] = useState<MeSubscriptionResponse["pending_change"] | null>(
    null,
  )
  const [activeTab, setActiveTab] = useState<"subscription" | "payments">(
    mode === "payments-only" ? "payments" : "subscription",
  )
  const [payments, setPayments] = useState<PaymentApi[]>([])
  const [isPaymentsLoading, setIsPaymentsLoading] = useState(false)
  const [paymentsError, setPaymentsError] = useState<string | null>(null)
  const [paymentsPagination, setPaymentsPagination] = useState<PaymentPagination>(DEFAULT_PAYMENT_PAGINATION)
  const [paymentsFilterFrom, setPaymentsFilterFrom] = useState("")
  const [paymentsFilterTo, setPaymentsFilterTo] = useState("")
  const [paymentsFilterStatus, setPaymentsFilterStatus] = useState<PaymentStatusFilter>("all")
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmPlan, setConfirmPlan] = useState<PlanApi | null>(null)
  const [isCheckoutBusy, setIsCheckoutBusy] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isCancelBusy, setIsCancelBusy] = useState(false)
  const [isCancelPendingBusy, setIsCancelPendingBusy] = useState(false)
  const [blockedUpgradePlan, setBlockedUpgradePlan] = useState<PlanApi | null>(null)
  const [errorModalMessage, setErrorModalMessage] = useState<string | null>(null)
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>("mensal")
  const hasManualPeriodSelection = useRef(false)
  const [isPeriodTransitioning, setIsPeriodTransitioning] = useState(false)
  const [highlightAnnualEquivalent, setHighlightAnnualEquivalent] = useState(false)
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const currentPlanCode = activePlan?.code ?? null
  const trialInfo = useMemo(() => getTrialInfo(subscription), [subscription])
  const statusBadge = trialInfo.isActive
    ? { label: "Trial", className: "!bg-amber-100 !text-amber-900 !border-amber-200" }
    : buildStatusBadge(subscription)
  const hasSubscription = Boolean(subscription)
  const isInactiveStatus = shouldUseCheckoutForSubscription(subscription)
  const canCancel =
    subscription &&
    subscription.status !== "trial" &&
    !isInactiveStatus &&
    !subscription.cancel_at_period_end
  const canReactivate = subscription && !isInactiveStatus && subscription.cancel_at_period_end
  const showCancelActionInManageHeader = Boolean(subscription && !subscription.cancel_at_period_end)
  const currentTierRank = activePlan ? getTierRank(activePlan.name, activePlan.code) : null
  const showSubscriptionSection = mode !== "upgrade-only"
  const showPlanChangeSection = mode === "full" || mode === "upgrade-only"
  const allowTrialDetails = mode !== "full"

  useEffect(() => {
    if (mode === "payments-only" && activeTab !== "payments") {
      setActiveTab("payments")
      return
    }
    if ((mode === "upgrade-only" || mode === "subscription-only") && activeTab !== "subscription") {
      setActiveTab("subscription")
    }
  }, [activeTab, mode])

  const loadPayments = useCallback(
    async (input: { page: number; from: string; to: string; status: PaymentStatusFilter }) => {
      const query = new URLSearchParams()
      query.set("page", String(input.page))
      query.set("page_size", String(PAYMENTS_PAGE_SIZE_DEFAULT))

      const fromIso = parseDateInputStart(input.from)
      const toIso = parseDateInputEnd(input.to)
      const statusQuery = resolvePaymentStatusApiValue(input.status)

      if (fromIso) query.set("from", fromIso)
      if (toIso) query.set("to", toIso)
      if (statusQuery) query.set("status", statusQuery)

      setIsPaymentsLoading(true)
      setPaymentsError(null)

      try {
        const response = await apiFetch<SubscriptionPaymentsResponse>(
          `/me/subscription/payments?${query.toString()}`,
          { method: "GET", cache: "no-store" },
        )
        setPayments(response.payments ?? [])
        setPaymentsPagination(response.pagination ?? DEFAULT_PAYMENT_PAGINATION)
      } catch (error) {
        const message =
          error instanceof ApiError ? error.message : "Não foi possível carregar os pagamentos."
        setPaymentsError(message)
        toast.error(message)
      } finally {
        setIsPaymentsLoading(false)
      }
    },
    [],
  )

  const clearPaymentsFilters = () => {
    setPaymentsFilterFrom("")
    setPaymentsFilterTo("")
    setPaymentsFilterStatus("all")
  }

  const goToPreviousPaymentsPage = () => {
    if (paymentsPagination.page <= 1) return
    void loadPayments({
      page: paymentsPagination.page - 1,
      from: paymentsFilterFrom,
      to: paymentsFilterTo,
      status: paymentsFilterStatus,
    })
  }

  const goToNextPaymentsPage = () => {
    if (paymentsPagination.page >= paymentsPagination.total_pages) return
    void loadPayments({
      page: paymentsPagination.page + 1,
      from: paymentsFilterFrom,
      to: paymentsFilterTo,
      status: paymentsFilterStatus,
    })
  }

  const loadData = async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const [subscriptionResponse, plansResponse, statsQuotaResponse] = await Promise.all([
        apiFetch<MeSubscriptionResponse>("/me/subscription", { method: "GET", cache: "no-store" }),
        apiFetch<PlansResponse>("/plans", { method: "GET", cache: "no-store" }),
        apiFetch<StatsQuotaResponse>("/stats/quota", {
          method: "GET",
          cache: "no-store",
        }).catch(() => null),
      ])

      setPlans(normalizePlansResponse(plansResponse))
      setSubscription(subscriptionResponse.subscription)
      setActivePlan(normalizeActivePlan(subscriptionResponse.plan))
      setQuestionQuota(statsQuotaResponse?.questions ?? null)
      setPerformanceInsightsQuota(statsQuotaResponse?.performance_insights ?? null)
      setPendingChange(subscriptionResponse.pending_change ?? null)
      setPayments([])
      setPaymentsPagination(DEFAULT_PAYMENT_PAGINATION)
      setPaymentsError(null)
      setActiveTab(mode === "payments-only" ? "payments" : "subscription")
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Não foi possível carregar os dados de assinatura."
      setErrorMessage(message)
      setQuestionQuota(null)
      setPerformanceInsightsQuota(null)
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current)
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if ((trialInfo.isActive && mode === "full") || activeTab !== "payments") return
    void loadPayments({
      page: 1,
      from: paymentsFilterFrom,
      to: paymentsFilterTo,
      status: paymentsFilterStatus,
    })
  }, [activeTab, loadPayments, mode, paymentsFilterFrom, paymentsFilterStatus, paymentsFilterTo, trialInfo.isActive])

  useEffect(() => {
    if (isLoading || hasManualPeriodSelection.current) return
    const defaultPeriod = activePlan?.periodicity === "anual" ? "anual" : "mensal"
    setBillingPeriod(defaultPeriod)
  }, [activePlan?.periodicity, isLoading])

  const buildPlanChangePayload = (plan: PlanApi) => ({
    targetPlanCode: plan.baseCode ?? stripPlanCodePeriod(plan.codigo),
    targetBillingPeriod: resolveBillingPeriod(plan) === "anual" ? "ANNUAL" : "MONTHLY",
  })

  const handlePlanChangeError = (error: unknown) => {
    if (error instanceof ApiError) {
      if (error.code === "PLAN_CHANGE_COOLDOWN") {
        const details = error.details as { retry_after_seconds?: number; retry_at?: string } | undefined
        if (details?.retry_after_seconds) {
          const minutes = Math.ceil(details.retry_after_seconds / 60)
          setErrorModalMessage(
            `Você já alterou seu plano recentemente. Tente novamente em ${minutes} min.`,
          )
          return
        }
        if (details?.retry_at) {
          setErrorModalMessage(
            `Você já alterou seu plano recentemente. Tente novamente em ${formatDate(details.retry_at)}.`,
          )
          return
        }
        setErrorModalMessage("Você já alterou seu plano recentemente. Tente novamente mais tarde.")
        return
      }
      if (error.code === "PENDING_DOWNGRADE_EXISTS") {
        toast.error("Já existe um downgrade agendado para sua assinatura.")
        return
      }
      if (error.code === "NO_OP") {
        toast.error("Esse plano já está ativo na sua assinatura.")
        return
      }
      if (error.code === "SUBSCRIPTION_NOT_ACTIVE") {
        toast.error("Não foi encontrada uma assinatura ativa para alterar.")
        return
      }
      toast.error(error.message)
      return
    }
    toast.error("Não foi possível iniciar a troca de plano.")
  }

  const handleCheckout = async () => {
    if (!confirmPlan || isCheckoutBusy) return
    setIsCheckoutBusy(true)
    try {
      if (!subscription || shouldUseCheckoutForSubscription(subscription)) {
        const response = await apiFetch<CheckoutResponse>("/checkout", {
          method: "POST",
          body: JSON.stringify({ planCode: confirmPlan.codigo }),
        })
        if (response.checkoutUrl) {
          window.location.assign(response.checkoutUrl)
        }
        return
      }

      if (isBlockedUpgradeByScheduledCancellation(confirmPlan)) {
        setConfirmPlan(null)
        setBlockedUpgradePlan(confirmPlan)
        return
      }

      const payload = buildPlanChangePayload(confirmPlan)
      const response = await apiFetch<PlanChangeResponse>("/me/subscription/change-plan", {
        method: "POST",
        body: JSON.stringify(payload),
      })

      if (response.mode === "DOWNGRADE_SCHEDULED") {
        toast.success(`Downgrade agendado para ${formatDate(response.effective_at)}.`)
        await loadData()
        return
      }

      const checkoutUrl =
        response.checkout_url ?? ("checkoutUrl" in response ? response.checkoutUrl : null)
      if (checkoutUrl) {
        window.location.assign(checkoutUrl)
        return
      }

      if (response.charge_amount > 0) {
        toast.error("Não foi possível iniciar o pagamento.")
        return
      }

      toast.success("Plano atualizado com sucesso.")
      await loadData()
    } catch (error) {
      handlePlanChangeError(error)
    } finally {
      setIsCheckoutBusy(false)
      setConfirmPlan(null)
    }
  }

  const handleDirectCheckout = async (plan: PlanApi) => {
    if (isCheckoutBusy) return
    setIsCheckoutBusy(true)
    try {
      const response = await apiFetch<CheckoutResponse>("/checkout", {
        method: "POST",
        body: JSON.stringify({ planCode: plan.codigo }),
      })
      if (response.checkoutUrl) {
        window.location.assign(response.checkoutUrl)
      }
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Não foi possível iniciar o checkout."
      toast.error(message)
    } finally {
      setIsCheckoutBusy(false)
    }
  }

  const handleCancel = async () => {
    if (!subscription || subscription.status === "trial") {
      toast.error("Não é possível cancelar assinatura durante o período de teste.")
      setIsCancelOpen(false)
      return
    }
    if (isCancelBusy) return
    setIsCancelBusy(true)
    try {
      await apiFetch<{ ok: boolean }>("/me/subscription/cancel", { method: "POST" })
      toast.success("Cancelamento agendado com sucesso.")
      await loadData()
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Não foi possível cancelar sua assinatura."
      toast.error(message)
    } finally {
      setIsCancelBusy(false)
      setIsCancelOpen(false)
    }
  }

  const handleCancelPendingChange = async () => {
    if (isCancelPendingBusy) return
    setIsCancelPendingBusy(true)
    try {
      await apiFetch<{ ok: boolean }>("/me/subscription/cancel-pending-change", { method: "POST" })
      toast.success("Downgrade cancelado.")
      await loadData()
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Não foi possível cancelar o downgrade."
      toast.error(message)
    } finally {
      setIsCancelPendingBusy(false)
    }
  }

  const handleReactivate = async () => {
    if (isCancelBusy) return false
    setIsCancelBusy(true)
    try {
      await apiFetch<{ ok: boolean }>("/me/subscription/uncancel", { method: "POST" })
      toast.success("Assinatura reativada.")
      await loadData()
      return true
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Não foi possível reativar sua assinatura."
      toast.error(message)
      return false
    } finally {
      setIsCancelBusy(false)
    }
  }

  const isBlockedUpgradeByScheduledCancellation = (plan: PlanApi) => {
    if (!subscription?.cancel_at_period_end || !activePlan) return false

    const targetRank = getTierRank(plan.nome, plan.codigo)
    const currentRank = getTierRank(activePlan.name, activePlan.code)

    if (targetRank < 90 && currentRank < 90) {
      return targetRank > currentRank
    }

    return plan.precoCentavos > activePlan.price_cents
  }

  const handleBillingPeriodChange = (value: BillingPeriod) => {
    if (value === billingPeriod) return
    hasManualPeriodSelection.current = true
    setBillingPeriod(value)
    setIsPeriodTransitioning(true)

    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current)
    transitionTimerRef.current = setTimeout(() => {
      setIsPeriodTransitioning(false)
    }, 220)

    if (value === "anual") {
      setHighlightAnnualEquivalent(true)
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
      highlightTimerRef.current = setTimeout(() => {
        setHighlightAnnualEquivalent(false)
      }, 700)
    } else {
      setHighlightAnnualEquivalent(false)
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current)
        highlightTimerRef.current = null
      }
    }
  }

  const plansByPeriod = useMemo(() => {
    const grouped: Record<BillingPeriod, PlanApi[]> = {
      mensal: [],
      anual: [],
    }

    plans.forEach((plan) => {
      const period = resolveBillingPeriod(plan)
      grouped[period].push(plan)
    })

    const sortPlans = (items: PlanApi[]) =>
      items
        .slice()
        .sort((a, b) => {
          const rankA = getTierRank(a.nome, a.codigo)
          const rankB = getTierRank(b.nome, b.codigo)
          if (rankA !== rankB) return rankA - rankB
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
      const key = getPlanPairKey(plan)
      if (key) map.set(key, plan)
    })
    return map
  }, [plansByPeriod.mensal])

  const currentPlans = plansByPeriod[billingPeriod]
  const handleSelectPlan = (plan: PlanApi) => {
    if (trialInfo.isActive && plan.codigo === currentPlanCode) {
      void handleDirectCheckout(plan)
      return
    }
    if (isBlockedUpgradeByScheduledCancellation(plan)) {
      setBlockedUpgradePlan(plan)
      return
    }
    setConfirmPlan(plan)
  }
  const isScheduledChange = Boolean(
    confirmPlan && activePlan && !isInactiveStatus && confirmPlan.precoCentavos <= activePlan.price_cents,
  )
  const confirmSubtitle = isScheduledChange
    ? "A troca será agendada para o fim do período atual."
    : "Você será direcionado ao Mercado Pago para concluir o pagamento."
  const confirmHelper = isScheduledChange
    ? "O plano atual permanece ativo até o fim do período."
    : "Ao aprovar, o novo plano fica ativo e o anterior é desativado."

  return (
    <main
      className={cn(
        "w-full",
        embedded ? "px-0 py-0" : "mx-auto max-w-6xl px-6 py-10",
      )}
    >
      {mode === "full" ? <header className="space-y-2">
        <p className="text-muted">
          Gerencie seu plano, pagamentos e cancelamento. Em caso de dúvidas, fale com{" "}
          <a className="text-brand-blue hover:underline" href="mailto:contato@estudo.local">
            contato@estudo.local
          </a>
          .
        </p>
      </header> : null}

      {isLoading ? (
        <div
          className={cn(
            "flex items-center justify-center",
            embedded ? "min-h-[60vh]" : "mt-8 min-h-[320px]",
          )}
          data-testid="planos-loading"
          role="status"
          aria-live="polite"
        >
          <span
            aria-hidden
            className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-brand-blue/35 border-t-brand-blue"
          />
        </div>
      ) : errorMessage ? (
        <Card className="mt-8">
          <CardContent className="flex flex-col gap-4">
            <div className="text-h6 text-text">Falha ao carregar</div>
            <p className="text-small text-muted">{errorMessage}</p>
            <div>
              <Button variant="outline" onClick={() => void loadData()}>
                Tentar novamente
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {showSubscriptionSection ? (
            <section className={cn(embedded ? "mt-2" : mode === "payments-only" ? "mt-4" : "mt-8")}>
              <SubscriptionCard
                subscription={subscription}
                activePlan={activePlan}
                pendingChange={pendingChange}
                questionQuota={questionQuota}
                performanceInsightsQuota={performanceInsightsQuota}
                statusBadge={statusBadge}
                trialInfo={trialInfo}
                allowTrialDetails={allowTrialDetails}
                hasSubscription={hasSubscription}
                hasPlans={plans.length > 0}
                canCancel={Boolean(canCancel)}
                canReactivate={Boolean(canReactivate)}
                activeTab={activeTab}
                showTabSelector={mode === "full"}
                payments={payments}
                isPaymentsLoading={isPaymentsLoading}
                paymentsError={paymentsError}
                paymentsPagination={paymentsPagination}
                paymentsFilterFrom={paymentsFilterFrom}
                paymentsFilterTo={paymentsFilterTo}
                paymentsFilterStatus={paymentsFilterStatus}
                isCancelPendingBusy={isCancelPendingBusy}
                onTabChange={setActiveTab}
                onPaymentsFilterFromChange={setPaymentsFilterFrom}
                onPaymentsFilterToChange={setPaymentsFilterTo}
                onPaymentsFilterStatusChange={setPaymentsFilterStatus}
                onClearPaymentsFilters={clearPaymentsFilters}
                onPreviousPaymentsPage={goToPreviousPaymentsPage}
                onNextPaymentsPage={goToNextPaymentsPage}
                onCancel={() => setIsCancelOpen(true)}
                onCancelPendingChange={() => void handleCancelPendingChange()}
                onReactivate={() => void handleReactivate()}
                onManagePlan={onManagePlan}
              />
            </section>
          ) : null}

          {showPlanChangeSection ? (
            <section id="plan-change" className={mode === "upgrade-only" ? "mt-4" : "mt-10"}>
            {mode === "upgrade-only" && embedded ? (
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                {onBackToSummary ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onBackToSummary}
                    className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-[color:var(--ds-surface)] px-3 py-1.5 text-sm font-medium text-text transition-colors duration-150 ease-out hover:bg-[color:var(--ds-surface-2)] sm:w-auto"
                  >
                    Voltar ao resumo
                  </Button>
                ) : null}
                {showCancelActionInManageHeader ? (
                  <Button
                    variant="outline"
                    className="w-full border-rose-200 text-rose-600 hover:text-rose-700 sm:ml-auto sm:w-auto"
                    onClick={() => setIsCancelOpen(true)}
                    data-testid="cancel-subscription"
                  >
                    Cancelar assinatura
                  </Button>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-h4 font-display text-text">Alterar plano</h2>
                  <p className="text-small text-muted">
                    Escolha o plano que mais se enquadra em seu perfil de uso!
                  </p>
                </div>
              </div>

              <PlanBillingToggle value={billingPeriod} onChange={handleBillingPeriodChange} />
              {trialInfo.isActive ? (
                <p className="text-small text-muted" data-testid="trial-toggle-copy">
                  Durante o Trial, você já pode escolher o plano. A cobrança só acontece ao
                  concluir o pagamento no Mercado Pago.
                </p>
              ) : null}
            </div>

            {plans.length === 0 ? (
              <Card className="mt-6">
                <CardContent className="text-small text-muted">
                  Nenhum plano disponivel no momento.
                </CardContent>
              </Card>
            ) : currentPlans.length === 0 ? (
              <Card className="mt-6">
                <CardContent className="text-small text-muted">
                  Nenhum plano {billingPeriod} disponivel no momento.
                </CardContent>
              </Card>
            ) : (
              <>
                <PlanGrid
                  plans={currentPlans}
                  billingPeriod={billingPeriod}
                  currentPlanCode={currentPlanCode}
                  isTrialActive={trialInfo.isActive}
                  isCheckoutBusy={isCheckoutBusy}
                  currentTierRank={currentTierRank}
                  monthlyPlansByKey={monthlyPlansByKey}
                  isPeriodTransitioning={isPeriodTransitioning}
                  highlightAnnualEquivalent={highlightAnnualEquivalent}
                  embedded={embedded}
                  onSelect={handleSelectPlan}
                />
              </>
            )}
            </section>
          ) : null}

        </>
      )}

      {confirmPlan ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => (isCheckoutBusy ? null : setConfirmPlan(null))}
          />
          <Card
            className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden"
            data-testid="plan-confirm-modal"
          >
            <div className="h-1 bg-brand-gradient" />
            <CardContent className="p-6 space-y-4">
              <div>
                <div className="text-h5 font-display text-text">Confirmar troca de plano</div>
                <p className="mt-1 text-small text-muted">
                  {confirmSubtitle}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                {confirmHelper}
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => setConfirmPlan(null)}
                  disabled={isCheckoutBusy}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={() => void handleCheckout()}
                  disabled={isCheckoutBusy}
                  data-testid="confirm-checkout"
                >
                  {isCheckoutBusy ? "Redirecionando..." : "Continuar"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {blockedUpgradePlan ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => (isCancelBusy ? null : setBlockedUpgradePlan(null))}
          />
          <Card
            className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden"
            data-testid="scheduled-cancel-upgrade-modal"
          >
            <div className="h-1 bg-[linear-gradient(90deg,rgba(245,158,11,1),rgba(234,88,12,1))]" />
            <CardContent className="p-6 space-y-4">
              <div>
                <div className="text-h5 font-display text-text">Cancelamento agendado</div>
                <p className="mt-1 text-small text-muted">
                  Você tem um cancelamento agendado. Para fazer upgrade para{" "}
                  {blockedUpgradePlan.nome}, reative sua assinatura antes.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                Depois de reativar, volte em Alterar plano e conclua o upgrade.
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => setBlockedUpgradePlan(null)}
                  disabled={isCancelBusy}
                >
                  Fechar
                </Button>
                <Button
                  onClick={async () => {
                    const isReactivated = await handleReactivate()
                    if (isReactivated) setBlockedUpgradePlan(null)
                  }}
                  disabled={isCancelBusy}
                  data-testid="reactivate-to-upgrade"
                >
                  {isCancelBusy ? "Reativando..." : "Reativar assinatura"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {isCancelOpen ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => (isCancelBusy ? null : setIsCancelOpen(false))}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))]" />
            <CardContent className="p-6 space-y-4">
              <div>
                <div className="text-h5 font-display text-text">Cancelar assinatura?</div>
                <p className="mt-1 text-small text-muted">
                  O cancelamento vale para o fim do período atual.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4 text-small text-muted">
                Parcelas, estornos e chargebacks sao processados pelo Mercado Pago.
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => setIsCancelOpen(false)}
                  disabled={isCancelBusy}
                >
                  Voltar
                </Button>
                <Button
                  className="!bg-[linear-gradient(90deg,rgba(239,68,68,1),rgba(220,38,38,1))] text-white shadow-md"
                  onClick={() => void handleCancel()}
                  disabled={isCancelBusy}
                  data-testid="confirm-cancel"
                >
                  {isCancelBusy ? "Cancelando..." : "Confirmar cancelamento"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {errorModalMessage ? (
        <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setErrorModalMessage(null)}
          />
          <Card className="relative w-full max-w-lg border-0 shadow-xl bg-surface-modal overflow-hidden">
            <div className="h-1 bg-brand-gradient" />
            <CardContent className="p-6 space-y-4">
              <div>
                <div className="text-h5 font-display text-text">Aguarde para tentar novamente</div>
                <p className="mt-1 text-small text-muted">{errorModalMessage}</p>
              </div>
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setErrorModalMessage(null)}>
                  Entendi
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </main>
  )
}

export default PlanosPage
