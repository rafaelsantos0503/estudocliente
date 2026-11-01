import { BookOpen, Clock3, Target } from "lucide-react"

export const CRONOGRAMA_SESSION_VISUALS = {
  questions: {
    label: "Questões",
    icon: BookOpen,
    color: "#7c3aed",
    background: "rgba(124,58,237,0.12)",
  },
  study: {
    label: "Tempo de estudo",
    icon: Clock3,
    color: "#2563eb",
    background: "rgba(37,99,235,0.12)",
  },
  simulado: {
    label: "Simulado",
    icon: Target,
    color: "#d97706",
    background: "rgba(217,119,6,0.12)",
  },
} as const

export type CronogramaSessionVisualKey = keyof typeof CRONOGRAMA_SESSION_VISUALS
