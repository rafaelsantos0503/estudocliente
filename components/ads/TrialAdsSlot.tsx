"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/cn"
import { env } from "@/lib/env"
import { apiFetch } from "@/lib/http"

type TrialAdsPage = "home" | "questoes" | "progresso"
type TrialAdsMode = "immediate" | "engagement"

type TrialAdsSlotProps = {
  page: TrialAdsPage
  mode?: TrialAdsMode
  className?: string
}

type MeSubscriptionResponse = {
  subscription?: {
    status?: string | null
  } | null
}

const USER_PROFILE_STORAGE_KEY = "qs_user_profile_v1"
const TRIAL_ELIGIBILITY_CACHE_TTL_MS = 60_000

let cachedTrialEligibility: { value: boolean; expiresAt: number } | null = null
let inFlightTrialEligibility: Promise<boolean> | null = null

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

const parseBooleanEnv = (value?: string): boolean => {
  if (!value) return false
  const normalized = value.trim().toLowerCase()
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on"
}

// Temporariamente desativado por solicitacao de produto:
// ocultar publicidade para usuarios em trial ate segundas ordens.
const TRIAL_ADS_FORCE_DISABLED = true
const trialAdsEnabled =
  !TRIAL_ADS_FORCE_DISABLED && parseBooleanEnv(env.NEXT_PUBLIC_TRIAL_ADS_ENABLED)

const resolveSlotByPage = (page: TrialAdsPage): string | null => {
  if (page === "home") return env.NEXT_PUBLIC_ADSENSE_SLOT_HOME?.trim() || null
  if (page === "questoes") return env.NEXT_PUBLIC_ADSENSE_SLOT_QUESTOES?.trim() || null
  return env.NEXT_PUBLIC_ADSENSE_SLOT_PROGRESSO?.trim() || null
}

const readTrialStatusFromLocalProfile = (): boolean | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_PROFILE_STORAGE_KEY)
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    const planoAtual =
      record.planoAtual && typeof record.planoAtual === "object" && !Array.isArray(record.planoAtual)
        ? (record.planoAtual as Record<string, unknown>)
        : null

    const status =
      typeof planoAtual?.status === "string"
        ? planoAtual.status
        : typeof record.status === "string"
          ? record.status
          : null

    if (!status) return null
    return status.trim().toLowerCase() === "trial"
  } catch {
    return null
  }
}

const resolveTrialEligibility = async (): Promise<boolean> => {
  const local = readTrialStatusFromLocalProfile()
  if (local !== null) {
    cachedTrialEligibility = {
      value: local,
      expiresAt: Date.now() + TRIAL_ELIGIBILITY_CACHE_TTL_MS,
    }
    return local
  }

  const now = Date.now()
  if (cachedTrialEligibility && cachedTrialEligibility.expiresAt > now) {
    return cachedTrialEligibility.value
  }

  if (inFlightTrialEligibility) {
    return inFlightTrialEligibility
  }

  inFlightTrialEligibility = (async () => {
    try {
      const response = await apiFetch<MeSubscriptionResponse>("/me/subscription", {
        method: "GET",
        cache: "no-store",
      })
      const isTrial = response?.subscription?.status?.trim().toLowerCase() === "trial"
      cachedTrialEligibility = {
        value: isTrial,
        expiresAt: Date.now() + TRIAL_ELIGIBILITY_CACHE_TTL_MS,
      }
      return isTrial
    } catch {
      cachedTrialEligibility = {
        value: false,
        expiresAt: Date.now() + TRIAL_ELIGIBILITY_CACHE_TTL_MS,
      }
      return false
    } finally {
      inFlightTrialEligibility = null
    }
  })()

  return inFlightTrialEligibility
}

const useEngagementGate = (enabled: boolean): boolean => {
  const [timerReached, setTimerReached] = useState(!enabled)
  const [scrollReached, setScrollReached] = useState(!enabled)

  useEffect(() => {
    if (!enabled) return

    const timer = window.setTimeout(() => {
      setTimerReached(true)
    }, 60_000)

    const onScroll = () => {
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight
      if (scrollableHeight <= 0) {
        setScrollReached(true)
        return
      }

      const progress = window.scrollY / scrollableHeight
      if (progress >= 0.5) {
        setScrollReached(true)
      }
    }

    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("scroll", onScroll)
    }
  }, [enabled])

  return timerReached && scrollReached
}

export function TrialAdsSlot({ page, mode = "immediate", className }: TrialAdsSlotProps) {
  const clientId = env.NEXT_PUBLIC_ADSENSE_CLIENT_ID?.trim() || null
  const slotId = useMemo(() => resolveSlotByPage(page), [page])
  const [eligibilityLoaded, setEligibilityLoaded] = useState(false)
  const [isTrialEligible, setIsTrialEligible] = useState(false)
  const isEngagementMode = mode === "engagement"
  const engagementReached = useEngagementGate(isEngagementMode)
  const didPushAdRef = useRef(false)

  useEffect(() => {
    if (!trialAdsEnabled || !clientId || !slotId) {
      setEligibilityLoaded(true)
      setIsTrialEligible(false)
      return
    }

    let cancelled = false

    void resolveTrialEligibility().then((eligible) => {
      if (cancelled) return
      setIsTrialEligible(eligible)
      setEligibilityLoaded(true)
    })

    return () => {
      cancelled = true
    }
  }, [clientId, slotId])

  const canRenderAd = trialAdsEnabled && Boolean(clientId) && Boolean(slotId) && eligibilityLoaded && isTrialEligible
  const shouldRender = canRenderAd && (!isEngagementMode || engagementReached)

  useEffect(() => {
    if (!shouldRender || didPushAdRef.current) return

    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
      didPushAdRef.current = true
    } catch {
      // best effort only
    }
  }, [shouldRender])

  if (!shouldRender || !clientId || !slotId) {
    return null
  }

  return (
    <aside
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-surface px-3 py-2.5",
        className,
      )}
      data-testid={`trial-ads-${page}-${mode}`}
    >
      <p className="mb-2 text-micro uppercase tracking-wide text-muted">Publicidade</p>
      <ins
        className="adsbygoogle block min-h-[120px] w-full"
        style={{ display: "block" }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  )
}
