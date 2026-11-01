"use client"

import { useEffect, useMemo, useState } from "react"
import { Lock, Check, Filter } from "lucide-react"
import { ApiError, apiFetch } from "@/lib/http"
import { cn } from "@/lib/utils"
import { getAchievementIconGlyph } from "@/lib/achievement-icons"

type TrophyRarity = "platinum" | "gold" | "silver" | "bronze"
type FilterType = "all" | "unlocked" | "locked" | TrophyRarity

interface Achievement {
  id: string
  code: string
  name: string
  description: string
  rarity: TrophyRarity
  iconKey?: string | null
  unlocked: boolean
  unlockedAtLabel?: string
}

type AchievementApiItem = {
  id?: string
  code?: string
  name?: string
  tier?: string
  icon_key?: string | null
  rule_type?: string
  rule_value?: number | string
  unlocked?: boolean
  unlocked_at?: string | null
}

type AchievementsResponse = {
  data?: AchievementApiItem[]
}

const rarityConfig: Record<
  TrophyRarity,
  {
    label: string
    color: string
    textColor: string
    bgCard: string
    borderCard: string
    iconBg: string
    glowColor: string
  }
> = {
  platinum: {
    label: "Platina",
    color: "text-sky-700 dark:text-sky-300",
    textColor: "text-sky-800 dark:text-sky-100",
    bgCard: "bg-sky-50 dark:bg-sky-950/45",
    borderCard: "border-sky-200/80 dark:border-sky-400/30",
    iconBg: "bg-gradient-to-br from-sky-400 to-cyan-300",
    glowColor: "shadow-sky-500/10",
  },
  gold: {
    label: "Ouro",
    color: "text-amber-700 dark:text-amber-300",
    textColor: "text-amber-800 dark:text-amber-100",
    bgCard: "bg-amber-50 dark:bg-amber-950/45",
    borderCard: "border-amber-200/80 dark:border-amber-400/30",
    iconBg: "bg-gradient-to-br from-amber-400 to-yellow-300",
    glowColor: "shadow-amber-500/10",
  },
  silver: {
    label: "Prata",
    color: "text-slate-700 dark:text-slate-300",
    textColor: "text-slate-800 dark:text-slate-100",
    bgCard: "bg-slate-100/80 dark:bg-slate-900/70",
    borderCard: "border-slate-200/80 dark:border-slate-400/30",
    iconBg: "bg-gradient-to-br from-slate-300 to-slate-400",
    glowColor: "shadow-slate-400/10",
  },
  bronze: {
    label: "Bronze",
    color: "text-orange-700 dark:text-orange-300",
    textColor: "text-orange-800 dark:text-orange-100",
    bgCard: "bg-orange-50 dark:bg-orange-950/45",
    borderCard: "border-orange-200/80 dark:border-orange-400/30",
    iconBg: "bg-gradient-to-br from-orange-400 to-amber-600",
    glowColor: "shadow-orange-500/10",
  },
}

const normalizeRarity = (value: string | null | undefined): TrophyRarity => {
  const normalized = (value ?? "").trim().toLowerCase()
  if (normalized === "bronze") return "bronze"
  if (normalized === "prata" || normalized === "silver" || normalized === "plata") return "silver"
  if (normalized === "ouro" || normalized === "gold" || normalized === "oro") return "gold"
  if (normalized === "platina" || normalized === "platinum" || normalized === "diamante" || normalized === "platinado")
    return "platinum"
  return "bronze"
}

const parseRuleValue = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

const formatUnlockedAtLabel = (value: string | null | undefined) => {
  if (!value) return undefined
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return undefined
  return date.toLocaleDateString("pt-BR")
}

const buildAchievementDescription = ({
  code,
  ruleType,
  ruleValue,
}: {
  code: string
  ruleType: string
  ruleValue: number
}) => {
  if (code === "FIRST_QUESTION") return "Responda sua primeira questao na plataforma."
  if (code === "REPORT_1") return "Gere seu primeiro relatorio de desempenho."
  if (code === "RANK_TOP_10") return "Entre no Top 10 do ranking do seu concurso."
  if (code === "REVIEW_ZERO") return "Zere sua fila de revisao pendente."
  if (code.startsWith("DAILY_GOAL_")) return `Cumpra sua meta diaria em ${ruleValue} dia${ruleValue === 1 ? "" : "s"}.`
  if (code.startsWith("WEEKLY_GOAL_")) return `Cumpra sua meta semanal em ${ruleValue} semana${ruleValue === 1 ? "" : "s"}.`
  if (code.startsWith("ATTEMPTS_")) return `Responda ${ruleValue} questoes no total.`
  if (code.startsWith("CORRECT_")) return `Acerte ${ruleValue} questoes no total.`
  if (code.startsWith("ACCURACY_")) return `Mantenha precisao de ${ruleValue}% com no minimo 20 questoes validadas.`
  if (code.startsWith("SUBJECTS_")) return `Resolva questoes de ${ruleValue} materias diferentes.`
  if (code.startsWith("BOARDS_")) return `Resolva questoes de ${ruleValue} bancas diferentes.`
  if (code.startsWith("STREAK_")) return `Estude por ${ruleValue} dias consecutivos.`
  if (code.startsWith("SIMULATION_")) return `Finalize ${ruleValue} simulado${ruleValue === 1 ? "" : "s"}.`

  if (ruleType === "PERCENT") return `Atinja ${ruleValue}% nesta meta.`
  if (ruleType === "STREAK") return `Mantenha uma sequencia de ${ruleValue} dias.`
  if (ruleType === "COUNTER") return `Alcance ${ruleValue} pontos nesta meta.`
  return "Conclua os criterios desta conquista."
}

const normalizeAchievement = (item: AchievementApiItem, index: number): Achievement => {
  const code = typeof item.code === "string" ? item.code.trim().toUpperCase() : ""
  const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : "Conquista"
  const iconKey = typeof item.icon_key === "string" && item.icon_key.trim() ? item.icon_key.trim() : null
  const ruleType = typeof item.rule_type === "string" ? item.rule_type.trim().toUpperCase() : ""
  const ruleValue = parseRuleValue(item.rule_value)
  const unlockedAtLabel = formatUnlockedAtLabel(item.unlocked_at)
  const unlocked = Boolean(item.unlocked) || Boolean(unlockedAtLabel)
  const stableIdBase = code || name.toLowerCase().replace(/\s+/g, "-")
  const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `${stableIdBase || "achievement"}-${index}`

  return {
    id,
    code,
    name,
    description: buildAchievementDescription({ code, ruleType, ruleValue }),
    rarity: normalizeRarity(item.tier),
    iconKey,
    unlocked,
    unlockedAtLabel,
  }
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError && error.message) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

function TrophySvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  )
}

function ProgressRing({ percentage, size = 120 }: { percentage: number; size?: number }) {
  const strokeWidth = 5
  const radius = (size - strokeWidth * 2) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percentage / 100) * circumference

  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-border"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#progressGradientFull)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-1000 ease-out"
        />
        <defs>
          <linearGradient id="progressGradientFull" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="50%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#a5b4fc" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-h4 text-text">{percentage}%</span>
        <span className="mt-0.5 text-tiny uppercase tracking-wider text-muted">Completo</span>
      </div>
    </div>
  )
}

function TrophyCount({
  rarity,
  unlocked,
}: {
  rarity: TrophyRarity
  unlocked: number
}) {
  const config = rarityConfig[rarity]
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={cn(
          "flex size-8 items-center justify-center rounded-full shadow-lg",
          config.iconBg,
          config.glowColor
        )}
      >
        <TrophySvg className="size-4 text-white drop-shadow-sm" />
      </div>
      <div className="flex flex-col items-center">
        <span className={cn("text-ui font-bold", config.color)}>
          {unlocked}
        </span>
        <span className="text-tiny uppercase tracking-wider text-muted">{config.label}</span>
      </div>
    </div>
  )
}

function FilterChip({
  label,
  active,
  onClick,
  count,
}: {
  label: string
  active: boolean
  onClick: () => void
  count?: number
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1 rounded-full px-3 py-1 text-micro font-medium transition-all duration-200",
        active
          ? "border border-brand-blue/40 bg-brand-blue/10 text-brand-blue shadow-sm shadow-brand-blue/10"
          : "border border-border bg-[color:var(--ds-surface-2)] text-muted hover:bg-[color:var(--ds-surface-2)]/80 hover:text-text"
      )}
    >
      {label}
      {count !== undefined && (
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-micro font-semibold",
            active ? "bg-brand-blue/20 text-brand-blue" : "bg-border/40 text-muted"
          )}
        >
          {count}
        </span>
      )}
    </button>
  )
}

function AchievementCard({ achievement }: { achievement: Achievement }) {
  const isUnlocked = achievement.unlocked
  const config = rarityConfig[achievement.rarity]
  const iconGlyph = getAchievementIconGlyph(achievement.iconKey, achievement.code)

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 rounded-2xl border p-4 transition-all duration-300",
        isUnlocked
          ? cn(config.bgCard, config.borderCard, "hover:shadow-lg", config.glowColor)
          : "border-border bg-[color:var(--ds-surface)] hover:bg-[color:var(--ds-surface-2)]"
      )}
    >
      {/* Rarity stripe */}
      <div
        className={cn(
          "absolute left-0 top-3 bottom-3 w-[3px] rounded-full transition-all duration-300",
          isUnlocked ? config.iconBg : "bg-border",
          isUnlocked ? "opacity-100" : "opacity-30"
        )}
      />

      {/* Trophy / Lock icon */}
      <div
        className={cn(
          "flex size-12 shrink-0 items-center justify-center rounded-xl transition-all duration-300",
          isUnlocked
            ? cn(config.iconBg, "shadow-lg", config.glowColor)
            : "border border-border bg-[color:var(--ds-surface-2)]"
        )}
      >
        {iconGlyph ? (
          <span className={cn("text-xl leading-none", !isUnlocked && "opacity-70")}>{iconGlyph}</span>
        ) : isUnlocked ? (
          <TrophySvg className="size-6 text-white drop-shadow-sm" />
        ) : (
          <Lock className="size-5 text-muted" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="mb-1 flex items-center gap-2">
          <div
            className={cn(
              "text-tiny font-semibold",
              isUnlocked ? config.textColor : "text-muted"
            )}
          >
            {achievement.name}
          </div>
          {isUnlocked && (
            <div className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20">
              <Check className="size-2.5 text-emerald-400" />
            </div>
          )}
        </div>
        <p
          className={cn(
            "text-tiny leading-snug",
            isUnlocked ? "text-slate-700 dark:text-slate-200/90" : "text-muted/80"
          )}
        >
          {achievement.description}
        </p>
      </div>

      {/* Right side */}
      <div className="shrink-0 flex flex-col items-end gap-1">
        {isUnlocked ? (
          <span className="text-tiny whitespace-nowrap text-muted">{achievement.unlockedAtLabel ?? "Desbloqueada"}</span>
        ) : (
          <span
            className={cn(
              "text-tiny font-semibold uppercase tracking-widest opacity-50",
              config.color
            )}
          >
            Bloqueado
          </span>
        )}
        <span
          className={cn(
            "text-tiny font-medium uppercase tracking-wider",
            isUnlocked ? config.color : "text-muted"
          )}
        >
          {config.label}
        </span>
      </div>
    </div>
  )
}

export default function ConquistasPage() {
  const [filter, setFilter] = useState<FilterType>("all")
  const [achievements, setAchievements] = useState<Achievement[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadAchievements = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const response = await apiFetch<AchievementsResponse>("/achievements", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return
        const list = Array.isArray(response.data) ? response.data : []
        setAchievements(list.map((item, index) => normalizeAchievement(item, index)))
      } catch (error) {
        if (cancelled) return
        setAchievements([])
        setLoadError(getErrorMessage(error, "Nao foi possivel carregar as conquistas."))
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadAchievements()
    return () => {
      cancelled = true
    }
  }, [reloadToken])

  const unlocked = useMemo(() => achievements.filter((a) => a.unlocked), [achievements])
  const locked = useMemo(() => achievements.filter((a) => !a.unlocked), [achievements])
  const percentage = achievements.length ? Math.round((unlocked.length / achievements.length) * 100) : 0

  const counts = useMemo<Record<TrophyRarity, number>>(
    () => ({
      platinum: achievements.filter((a) => a.rarity === "platinum").length,
      gold: achievements.filter((a) => a.rarity === "gold").length,
      silver: achievements.filter((a) => a.rarity === "silver").length,
      bronze: achievements.filter((a) => a.rarity === "bronze").length,
    }),
    [achievements],
  )

  const unlockedCounts = useMemo<Record<TrophyRarity, number>>(
    () => ({
      platinum: achievements.filter((a) => a.rarity === "platinum" && a.unlocked).length,
      gold: achievements.filter((a) => a.rarity === "gold" && a.unlocked).length,
      silver: achievements.filter((a) => a.rarity === "silver" && a.unlocked).length,
      bronze: achievements.filter((a) => a.rarity === "bronze" && a.unlocked).length,
    }),
    [achievements],
  )

  const filteredAchievements = useMemo(
    () =>
      achievements.filter((a) => {
        if (filter === "all") return true
        if (filter === "unlocked") return a.unlocked
        if (filter === "locked") return !a.unlocked
        return a.rarity === filter
      }),
    [achievements, filter],
  )

  const sortedAchievements = useMemo(
    () =>
      [...filteredAchievements].sort((a, b) => {
        if (a.unlocked && !b.unlocked) return -1
        if (!a.unlocked && b.unlocked) return 1
        return 0
      }),
    [filteredAchievements],
  )

  return (
    <main className="min-h-screen bg-background">
      {/* Header */}
      <div className="relative overflow-hidden border-b border-border">
        {/* Subtle gradient background */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(ellipse at 30% 0%, rgba(79,107,255,0.12) 0%, transparent 60%), radial-gradient(ellipse at 70% 100%, rgba(14,165,233,0.08) 0%, transparent 60%)",
          }}
        />
        <div className="relative w-full px-4 py-6 sm:px-6 lg:px-8 xl:px-10">
          {/* Trophy summary */}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-8">
            <ProgressRing percentage={percentage} />

            <div className="flex-1 text-center sm:text-left">
              <p className="mb-4 text-small text-muted">
                {unlocked.length} de {achievements.length} conquistas desbloqueadas
              </p>

              {/* Trophy counts */}
              <div className="flex items-center justify-center gap-6 sm:justify-start">
                {(["platinum", "gold", "silver", "bronze"] as TrophyRarity[]).map((rarity) => (
                  <TrophyCount
                    key={rarity}
                    rarity={rarity}
                    unlocked={unlockedCounts[rarity]}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="w-full px-4 py-2 sm:px-6 lg:px-8 xl:px-10">
          <div className="scrollbar-hidden flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <Filter className="size-3.5 shrink-0 text-muted" />
            <FilterChip
              label="Todas"
              active={filter === "all"}
              onClick={() => setFilter("all")}
              count={achievements.length}
            />
            <FilterChip
              label="Desbloqueadas"
              active={filter === "unlocked"}
              onClick={() => setFilter("unlocked")}
              count={unlocked.length}
            />
            <FilterChip
              label="Bloqueadas"
              active={filter === "locked"}
              onClick={() => setFilter("locked")}
              count={locked.length}
            />
            <div className="mx-1 h-4 w-px shrink-0 bg-border" />
            {(["platinum", "gold", "silver", "bronze"] as TrophyRarity[]).map((rarity) => (
              <FilterChip
                key={rarity}
                label={rarityConfig[rarity].label}
                active={filter === rarity}
                onClick={() => setFilter(rarity)}
                count={counts[rarity]}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Achievement list */}
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8 xl:px-10">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex size-16 items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface-2)]">
              <TrophySvg className="size-8 animate-pulse text-muted" />
            </div>
            <p className="text-small text-muted">Carregando conquistas...</p>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="max-w-xl rounded-2xl border border-red-300/60 bg-red-50 px-4 py-3 text-small text-red-700 dark:border-red-400/35 dark:bg-red-950/45 dark:text-red-200">
              {loadError}
            </div>
            <button
              type="button"
              onClick={() => setReloadToken((value) => value + 1)}
              className="rounded-full border border-border bg-[color:var(--ds-surface-2)] px-4 py-2 text-small font-semibold text-text transition hover:bg-background"
            >
              Tentar novamente
            </button>
          </div>
        ) : sortedAchievements.length ? (
          <div className="flex flex-col gap-2.5">
            {sortedAchievements.map((achievement) => (
              <AchievementCard key={achievement.id} achievement={achievement} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex items-center justify-center rounded-2xl border border-border bg-[color:var(--ds-surface-2)] size-16">
              <Lock className="size-8 text-muted" />
            </div>
            <p className="text-small text-muted">Nenhuma conquista encontrada com este filtro.</p>
          </div>
        )}
      </div>
    </main>
  )
}
