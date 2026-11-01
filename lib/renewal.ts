export type RenewalReason = "expired" | "inactive" | "cancelled"

export type RenewalContext = {
  renewalPath: string
  email: string | null
  reason: RenewalReason | null
}

type RenewalDetailsRecord = {
  renewal_required?: unknown
  renewal_path?: unknown
  renewalPath?: unknown
  email?: unknown
  reason?: unknown
}

const DEFAULT_RENEWAL_PATH = "/renovar"
const RENEWAL_CONTEXT_KEY = "qs_subscription_renewal_context"

const LEGACY_REASON_MAP: Record<string, RenewalReason> = {
  expirada: "expired",
  inativa: "inactive",
  cancelada: "cancelled",
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const normalizeRenewalPath = (value: unknown): string => {
  if (typeof value !== "string") return DEFAULT_RENEWAL_PATH
  const trimmed = value.trim()
  if (!trimmed) return DEFAULT_RENEWAL_PATH

  try {
    const parsed = new URL(trimmed, "https://estudo.local")
    if (parsed.origin !== "https://estudo.local") return DEFAULT_RENEWAL_PATH
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || DEFAULT_RENEWAL_PATH
  } catch {
    return DEFAULT_RENEWAL_PATH
  }
}

const normalizeRenewalReason = (value: unknown): RenewalReason | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase()
  if (normalized === "expired" || normalized === "inactive" || normalized === "cancelled") {
    return normalized
  }
  return LEGACY_REASON_MAP[normalized] ?? null
}

const normalizeRenewalEmail = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase()
  return normalized.length > 0 ? normalized : null
}

export const parseRenewalDetails = (details: unknown): RenewalContext => {
  const record: RenewalDetailsRecord = isRecord(details) ? details : {}

  return {
    renewalPath: normalizeRenewalPath(record.renewal_path ?? record.renewalPath),
    email: normalizeRenewalEmail(record.email),
    reason: normalizeRenewalReason(record.reason),
  }
}

export const buildRenewalUrl = (input: {
  renewalPath?: string | null
  email?: string | null
  reason?: RenewalReason | null
}): string => {
  const parsed = parseRenewalDetails({
    renewal_path: input.renewalPath ?? DEFAULT_RENEWAL_PATH,
    email: input.email ?? null,
    reason: input.reason ?? null,
  })

  const url = new URL(parsed.renewalPath, "https://estudo.local")
  if (parsed.email) {
    url.searchParams.set("email", parsed.email)
  }
  if (parsed.reason) {
    url.searchParams.set("reason", parsed.reason)
  }

  return `${url.pathname}${url.search}${url.hash}`
}

export const saveRenewalContext = (input: {
  renewalPath?: string | null
  email?: string | null
  reason?: RenewalReason | null
}): void => {
  if (typeof window === "undefined") return
  const context = parseRenewalDetails({
    renewal_path: input.renewalPath ?? DEFAULT_RENEWAL_PATH,
    email: input.email ?? null,
    reason: input.reason ?? null,
  })
  window.localStorage.setItem(RENEWAL_CONTEXT_KEY, JSON.stringify(context))
}

export const readRenewalContext = (): RenewalContext | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(RENEWAL_CONTEXT_KEY)
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as RenewalContext
    return parseRenewalDetails({
      renewal_path: parsed.renewalPath,
      email: parsed.email,
      reason: parsed.reason,
    })
  } catch {
    return null
  }
}

export const clearRenewalContext = (): void => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(RENEWAL_CONTEXT_KEY)
}
