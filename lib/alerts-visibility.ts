import {
  getAlertsClearedAtStorageKey,
  getAlertsDismissedIdsStorageKey,
  getCurrentAlertsStorageScope,
} from "@/lib/alerts-storage"

export const ALERTS_VISIBILITY_EVENT = "qs-alerts-visibility"
export const MAX_DISMISSED_ALERT_IDS = 200

export type AlertsVisibilityDetail = {
  dismissedIds: string[]
  clearedAt: string | null
  scope?: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const normalizeDismissedIds = (value: unknown): string[] => {
  if (!Array.isArray(value)) return []
  const unique = new Set<string>()
  for (const entry of value) {
    if (typeof entry !== "string") continue
    const trimmed = entry.trim()
    if (!trimmed) continue
    unique.add(trimmed)
    if (unique.size >= MAX_DISMISSED_ALERT_IDS) break
  }
  return Array.from(unique)
}

const normalizeClearedAt = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return null
  return new Date(parsed).toISOString()
}

export const readAlertsDismissedIds = (scope?: string): string[] => {
  if (typeof window === "undefined") return []
  const parsed = parseJson<unknown>(window.sessionStorage.getItem(getAlertsDismissedIdsStorageKey(scope)))
  return normalizeDismissedIds(parsed)
}

export const readAlertsClearedAt = (scope?: string): string | null => {
  if (typeof window === "undefined") return null
  return normalizeClearedAt(window.sessionStorage.getItem(getAlertsClearedAtStorageKey(scope)))
}

export const persistAlertsVisibility = (input: AlertsVisibilityDetail, scope?: string): void => {
  if (typeof window === "undefined") return

  const resolvedScope = scope ?? getCurrentAlertsStorageScope()
  const dismissedIds = normalizeDismissedIds(input.dismissedIds)
  const clearedAt = normalizeClearedAt(input.clearedAt)
  const dismissedIdsKey = getAlertsDismissedIdsStorageKey(resolvedScope)
  const clearedAtKey = getAlertsClearedAtStorageKey(resolvedScope)

  if (dismissedIds.length) {
    window.sessionStorage.setItem(dismissedIdsKey, JSON.stringify(dismissedIds))
  } else {
    window.sessionStorage.removeItem(dismissedIdsKey)
  }

  if (clearedAt) {
    window.sessionStorage.setItem(clearedAtKey, clearedAt)
  } else {
    window.sessionStorage.removeItem(clearedAtKey)
  }

  window.dispatchEvent(
    new CustomEvent<AlertsVisibilityDetail>(ALERTS_VISIBILITY_EVENT, {
      detail: { dismissedIds, clearedAt, scope: resolvedScope },
    }),
  )
}

export const isAlertNotificationHidden = (
  notification: { id: string; createdAt: string },
  dismissedIds: Set<string>,
  clearedAt: string | null,
): boolean => {
  if (dismissedIds.has(notification.id)) return true
  if (!clearedAt) return false

  const clearedAtMs = Date.parse(clearedAt)
  if (!Number.isFinite(clearedAtMs)) return false
  const createdAtMs = Date.parse(notification.createdAt)
  if (!Number.isFinite(createdAtMs)) return true
  return createdAtMs <= clearedAtMs
}
