import { env } from "@/lib/env"

// Cobrança desligada por padrão: o app é de uso livre (sem planos, assinatura, renovação ou cotas).
export const PAYMENTS_ENABLED = env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true"

// Bancos separados: "Questões" só com questões de provas e "Simulado" só com questões geradas.
// Desligado por padrão: os dois modos usam todas as questões aprovadas.
export const SPLIT_QUESTION_BANKS = env.NEXT_PUBLIC_SPLIT_QUESTION_BANKS === "true"
