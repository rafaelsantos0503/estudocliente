import { getJwtExpirationMs } from "@/lib/jwt"

const AUTH_EVENT = "qs-auth-change"
const AUTH_KEY = "qs_user_registered"
const USER_KEY = "qs_user_profile_v1"
const SESSION_KEY = "qs_user_session"
const REDIRECT_KEY = "qs_auth_redirect"
const REDIRECT_COOKIE = "qs_auth_redirect"
const ACCESS_TOKEN_COOKIE = "qs_access"

export type StoredSession = {
  accessToken?: string
  expiresAt?: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

export const getStoredSession = (): StoredSession | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(SESSION_KEY)
  const parsed = parseJson<StoredSession | boolean>(raw)
  if (typeof parsed === "object" && parsed) return parsed
  if (raw === "true" || parsed === true) return { accessToken: "legacy" } as StoredSession
  return null
}

export const getSessionExpiresAtMs = (session: StoredSession | null): number | null => {
  if (!session?.accessToken) return null
  if (typeof session.expiresAt === "string") {
    const expiresAt = Date.parse(session.expiresAt)
    if (Number.isFinite(expiresAt)) return expiresAt
  }
  return getJwtExpirationMs(session.accessToken)
}

export const isSessionValid = (session: StoredSession | null): boolean => {
  if (!session?.accessToken) return false
  if (session.accessToken === "legacy") return false
  const expiresAt = getSessionExpiresAtMs(session)
  if (expiresAt === null) return true
  return expiresAt > Date.now()
}

export const clearSession = (): void => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(AUTH_KEY)
  window.localStorage.removeItem(USER_KEY)
  window.localStorage.removeItem(SESSION_KEY)
  document.cookie = "qs_auth=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax"
  document.cookie = `${ACCESS_TOKEN_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`
  document.cookie = `${REDIRECT_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`
  window.dispatchEvent(new CustomEvent(AUTH_EVENT))
}

export const setAuthRedirectTarget = (targetPath: string): void => {
  if (typeof window === "undefined") return
  const value = targetPath.startsWith("/") ? targetPath : `/${targetPath}`
  window.localStorage.setItem(REDIRECT_KEY, value)
  document.cookie = `${REDIRECT_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=60; SameSite=Lax`
}

export const logoutToLogin = (redirectTarget?: string): void => {
  if (typeof window === "undefined") return
  if (redirectTarget && window.location.pathname !== "/login") {
    setAuthRedirectTarget(redirectTarget)
  }
  clearSession()
  if (window.location.pathname !== "/login") {
    window.location.assign("/login")
  }
}

export const getCurrentPathWithSearch = (): string => {
  if (typeof window === "undefined") return "/"
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}
