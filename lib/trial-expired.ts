const TRIAL_EXPIRED_CONTEXT_KEY = "qs_trial_expired_context"
const USER_PROFILE_KEY = "qs_user_profile_v1"

type StoredProfile = {
  email?: unknown
}

export type TrialExpiredContext = {
  email: string | null
  sourcePath: string | null
  detectedAt: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const normalizeEmail = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase()
  return normalized.length ? normalized : null
}

const normalizeSourcePath = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed.startsWith("/")) return null
  return trimmed.length ? trimmed : null
}

const readStoredEmail = (): string | null => {
  if (typeof window === "undefined") return null
  const profile = parseJson<StoredProfile>(window.localStorage.getItem(USER_PROFILE_KEY))
  return normalizeEmail(profile?.email)
}

export const saveTrialExpiredContext = (input?: {
  sourcePath?: string | null
  email?: string | null
}): void => {
  if (typeof window === "undefined") return
  const context: TrialExpiredContext = {
    email: normalizeEmail(input?.email ?? null) ?? readStoredEmail(),
    sourcePath: normalizeSourcePath(input?.sourcePath ?? null),
    detectedAt: new Date().toISOString(),
  }
  window.localStorage.setItem(TRIAL_EXPIRED_CONTEXT_KEY, JSON.stringify(context))
}

export const readTrialExpiredContext = (): TrialExpiredContext | null => {
  if (typeof window === "undefined") return null
  const raw = parseJson<TrialExpiredContext>(window.localStorage.getItem(TRIAL_EXPIRED_CONTEXT_KEY))
  if (!raw) return null
  return {
    email: normalizeEmail(raw.email),
    sourcePath: normalizeSourcePath(raw.sourcePath),
    detectedAt: typeof raw.detectedAt === "string" ? raw.detectedAt : new Date().toISOString(),
  }
}

export const clearTrialExpiredContext = (): void => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(TRIAL_EXPIRED_CONTEXT_KEY)
}
