import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  type LucideIcon,
} from "lucide-react"
import type { ScannerConfidenceBand, ScannerTrendDirection } from "../types/scanner"

export const formatPercent = (value: number) => `${Math.round(value)}%`

export const formatQuestionCount = (value: number) =>
  `${value.toLocaleString("pt-BR")} questões`

export const formatLastUpdatedAt = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Atualização indisponível"
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date)
}

export const resolveConfidenceMeta = (band: ScannerConfidenceBand) => {
  if (band === "ALTA") {
    return {
      label: "Confiança alta",
      badgeClassName:
        "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
    }
  }

  if (band === "MEDIA") {
    return {
      label: "Confiança média",
      badgeClassName:
        "border-amber-500/35 bg-amber-500/10 text-amber-700",
    }
  }

  return {
    label: "Confiança baixa",
    badgeClassName:
      "border-rose-500/35 bg-rose-500/10 text-rose-700",
  }
}

export const resolveTrendMeta = (
  direction: ScannerTrendDirection,
): {
  label: string
  icon: LucideIcon
  className: string
} => {
  if (direction === "up") {
    return {
      label: "Em alta",
      icon: ArrowUpRight,
      className: "text-emerald-700",
    }
  }

  if (direction === "down") {
    return {
      label: "Perdendo força",
      icon: ArrowDownRight,
      className: "text-rose-700",
    }
  }

  return {
    label: "Estável",
    icon: Minus,
    className: "text-sky-700",
  }
}
