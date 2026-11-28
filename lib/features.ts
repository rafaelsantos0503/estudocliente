import { env } from "@/lib/env"

// Cobrança desligada por padrão: o app é de uso livre (sem planos, assinatura, renovação ou cotas).
export const PAYMENTS_ENABLED = env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true"
