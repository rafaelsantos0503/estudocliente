"use client"

import { useEffect, useMemo, useRef } from "react"
import { usePathname } from "next/navigation"
import { apiFetch, ApiError } from "@/lib/http"
import { parseRenewalDetails, saveRenewalContext } from "@/lib/renewal"
import {
  getCurrentPathWithSearch,
  getSessionExpiresAtMs,
  getStoredSession,
  isSessionValid,
  logoutToLogin,
} from "@/lib/session"
import { getJwtRoleId } from "@/lib/jwt"
import { mergeUserProfileWithPreferences } from "@/lib/user-preferences"

const AUTH_EVENT = "qs-auth-change"
const USER_KEY = "qs_user_profile_v1"
const ONBOARDING_DONE_KEY = "qs_onboarding_completed"

const FORCE_ME_MIN_INTERVAL_MS = 2_000
const BACKGROUND_ME_MIN_INTERVAL_MS = 60_000

const hasRenewalSignal = (details: unknown): boolean => {
  if (!details || typeof details !== "object" || Array.isArray(details)) return false
  const record = details as Record<string, unknown>
  return (
    record.renewal_required === true ||
    typeof record.reason === "string" ||
    typeof record.renewal_path === "string" ||
    typeof record.renewalPath === "string"
  )
}

type MeResponse = {
  aluno?: {
    firstAccess?: boolean
    planoAtual?: {
      codigo?: string
      nome?: string
      periodicidade?: string
      status?: string
    }
    careerPreferenceId?: string | null
    contestPreferenceId?: string | null
    carreiraPreferenciaPrimariaId?: string | null
    concursoPreferenciaPrimariaId?: string | null
  }
}

const getStoredUser = (): Record<string, unknown> | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

const isOnboardingCompleted = (): boolean => {
  if (typeof window === "undefined") return false
  return window.localStorage.getItem(ONBOARDING_DONE_KEY) === "1"
}

const markOnboardingCompleted = () => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ONBOARDING_DONE_KEY, "1")
}

const clearOnboardingCompleted = () => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(ONBOARDING_DONE_KEY)
}

export function SessionManager() {
  const pathname = usePathname()
  const logoutTimerRef = useRef<number | null>(null)
  const lastMeCheckRef = useRef<number>(0)

  const shouldRun = useMemo(() => pathname !== "/login" && pathname !== "/renovar", [pathname])
  const isOnboarding = useMemo(() => pathname.startsWith("/onboarding"), [pathname])

  const isSuperAdmin = () => {
    const session = getStoredSession()
    if (!session?.accessToken) return false
    return getJwtRoleId(session.accessToken) === 5
  }

  const syncOnboardingCompletion = (user?: Record<string, unknown> | null) => {
    const firstAccess = typeof user?.firstAccess === "boolean" ? user.firstAccess : null
    if (firstAccess === false && !isOnboardingCompleted()) {
      markOnboardingCompleted()
    }
    if (firstAccess === true && isOnboardingCompleted()) {
      clearOnboardingCompleted()
    }
  }

  const ensureFirstAccess = (user?: Record<string, unknown> | null) => {
    const session = getStoredSession()
    if (!isSessionValid(session)) return
    const firstAccess = typeof user?.firstAccess === "boolean" ? user.firstAccess : null
    if (firstAccess !== true) return
    if (isSuperAdmin()) return
    if (isOnboarding) return
    if (pathname === "/login") return
    window.location.assign("/onboarding/contests")
  }

  const clearLogoutTimer = () => {
    if (logoutTimerRef.current === null) return
    window.clearTimeout(logoutTimerRef.current)
    logoutTimerRef.current = null
  }

  const scheduleAutoLogout = () => {
    clearLogoutTimer()
    const session = getStoredSession()
    if (!session?.accessToken) return
    const expiresAt = getSessionExpiresAtMs(session)
    if (expiresAt === null) return
    const delayMs = Math.max(0, expiresAt - Date.now() + 250)
    logoutTimerRef.current = window.setTimeout(() => {
      logoutToLogin(getCurrentPathWithSearch())
    }, delayMs)
  }

  const syncSession = () => {
    const session = getStoredSession()
    syncOnboardingCompletion(getStoredUser())
    if (!session?.accessToken) {
      clearLogoutTimer()
      return
    }

    if (!isSessionValid(session)) {
      logoutToLogin(getCurrentPathWithSearch())
      return
    }

    scheduleAutoLogout()
  }

  const checkMe = async (options?: { force?: boolean }) => {
    if (!shouldRun) return
    const session = getStoredSession()
    if (!isSessionValid(session)) return

    const now = Date.now()
    const minInterval = options?.force ? FORCE_ME_MIN_INTERVAL_MS : BACKGROUND_ME_MIN_INTERVAL_MS
    if (now - lastMeCheckRef.current < minInterval) return
    lastMeCheckRef.current = now

    try {
      const response = await apiFetch<MeResponse>("/auth/me", { method: "GET", cache: "no-store" })
      if (response?.aluno) {
        const mergedProfile = mergeUserProfileWithPreferences(
          response.aluno as Record<string, unknown>,
          getStoredUser(),
        )
        syncOnboardingCompletion(mergedProfile)
        window.localStorage.setItem(USER_KEY, JSON.stringify(mergedProfile))
        window.dispatchEvent(new CustomEvent(AUTH_EVENT))
        ensureFirstAccess(mergedProfile)
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logoutToLogin(getCurrentPathWithSearch())
        return
      }

      if (
        error instanceof ApiError &&
        error.status === 403 &&
        (error.code === "SUBSCRIPTION_RENEWAL_REQUIRED" ||
          (error.code === "SUBSCRIPTION_EXPIRED" && hasRenewalSignal(error.details)))
      ) {
        const renewal = parseRenewalDetails(error.details)
        saveRenewalContext({
          renewalPath: renewal.renewalPath,
          email: renewal.email,
          reason: renewal.reason,
        })
        logoutToLogin()
        return
      }

      if (
        error instanceof ApiError &&
        error.status === 403 &&
        error.code === "SUBSCRIPTION_EXPIRED"
      ) {
        logoutToLogin(getCurrentPathWithSearch())
      }
    }
  }

  useEffect(() => {
    if (!shouldRun) return
    syncSession()
    ensureFirstAccess(getStoredUser())
    void checkMe({ force: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRun, pathname])

  useEffect(() => {
    if (!shouldRun) return

    const onFocus = () => {
      syncSession()
      ensureFirstAccess(getStoredUser())
      void checkMe()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return
      syncSession()
      ensureFirstAccess(getStoredUser())
      void checkMe()
    }
    const onStorage = () => {
      syncSession()
      ensureFirstAccess(getStoredUser())
    }
    const onAuthChange = () => {
      syncSession()
      ensureFirstAccess(getStoredUser())
      void checkMe()
    }

    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onVisibilityChange)
    window.addEventListener("storage", onStorage)
    window.addEventListener(AUTH_EVENT, onAuthChange as EventListener)

    const interval = window.setInterval(() => {
      syncSession()
      void checkMe()
    }, 30_000)

    return () => {
      clearLogoutTimer()
      window.clearInterval(interval)
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.removeEventListener("storage", onStorage)
      window.removeEventListener(AUTH_EVENT, onAuthChange as EventListener)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRun])

  return null
}
