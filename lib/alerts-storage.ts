import { getJwtSubject } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"

const ALERTS_SCOPE_PREFIX = "qs-alerts-v2"
const ALERTS_SCOPE_ANON = "anon"

export const ALERTS_OPEN_EVENT = "qs-alerts-open"
export const ALERTS_COUNT_EVENT = "qs-alerts-count"
export const ALERTS_FEED_EVENT = "qs-alerts-feed"
export const ALERTS_LOAD_MORE_EVENT = "qs-alerts-load-more"
export const ALERTS_NEW_EVENT = "qs-alerts-new"

const sanitizeScopeSegment = (value: string) => encodeURIComponent(value.trim())

const resolveScopeFromUserId = (userId: string | null): string => {
  if (!userId) return ALERTS_SCOPE_ANON
  const normalized = userId.trim()
  if (!normalized) return ALERTS_SCOPE_ANON
  return `user:${sanitizeScopeSegment(normalized)}`
}

export const getCurrentAlertsStorageScope = (): string => {
  if (typeof window === "undefined") return ALERTS_SCOPE_ANON
  const session = getStoredSession()
  if (!isSessionValid(session) || !session?.accessToken) {
    return ALERTS_SCOPE_ANON
  }
  return resolveScopeFromUserId(getJwtSubject(session.accessToken))
}

const scopedStorageKey = (scope: string, key: string) => `${ALERTS_SCOPE_PREFIX}:${scope}:${key}`

const resolveScopeOrCurrent = (scope?: string) => {
  if (scope && scope.trim()) return scope
  return getCurrentAlertsStorageScope()
}

export const getAlertsOpenStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "open-flag")

export const getAlertsCountStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "count-cache")

export const getAlertsFeedStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "feed-cache")

export const getAlertsDismissedIdsStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "dismissed-ids")

export const getAlertsClearedAtStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "cleared-at")

export const getAlertsHomeBadgeStorageKey = (scope?: string) =>
  scopedStorageKey(resolveScopeOrCurrent(scope), "home-badge")
