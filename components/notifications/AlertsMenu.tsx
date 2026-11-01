"use client"

import { Bell, Briefcase, GraduationCap, MapPin, Trash2, Users, Wallet } from "lucide-react"
import { type UIEvent, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/cn"
import {
  ALERTS_VISIBILITY_EVENT,
  MAX_DISMISSED_ALERT_IDS,
  isAlertNotificationHidden,
  persistAlertsVisibility,
  readAlertsClearedAt,
  readAlertsDismissedIds,
  type AlertsVisibilityDetail,
} from "@/lib/alerts-visibility"
import {
  ALERTS_COUNT_EVENT,
  ALERTS_FEED_EVENT,
  ALERTS_LOAD_MORE_EVENT,
  getAlertsCountStorageKey,
  getAlertsFeedStorageKey,
  getCurrentAlertsStorageScope,
} from "@/lib/alerts-storage"
import { ApiError, apiFetch } from "@/lib/http"

const AUTH_EVENT = "qs-auth-change"
const ALERTS_COUNT_SOURCE_MENU = "alerts-menu"

type AlertNotification = {
  id: string
  title: string
  description: string
  createdAt: string
  kind?: string
  contestId?: string | null
  contestTitle?: string | null
  contestArea?: string | null
  contestState?: string | null
  contestRole?: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  vacancies?: number | null
}

type AlertsMenuProps = {
  buttonClassName?: string
  dropdownAlign?: "start" | "center" | "end"
  ariaLabel?: string
  iconClassName?: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const formatAlertTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

const normalizeKind = (value: string | undefined) => {
  if (!value) return ""
  const normalized = value.trim().toUpperCase()
  return normalized
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const isUuid = (value: string) => UUID_PATTERN.test(value.trim())

const formatSalaryLabel = (salaryMin?: number | null, salaryMax?: number | null) => {
  const formatValue = (value: number) =>
    value.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    })

  if (typeof salaryMin === "number" && typeof salaryMax === "number") {
    if (salaryMax > salaryMin) return `${formatValue(salaryMin)} a ${formatValue(salaryMax)}`
    return formatValue(salaryMin)
  }
  if (typeof salaryMin === "number") return formatValue(salaryMin)
  if (typeof salaryMax === "number") return formatValue(salaryMax)
  return null
}

export function AlertsMenu({
  buttonClassName,
  dropdownAlign = "end",
  ariaLabel = "Abrir notificações",
  iconClassName = "h-5 w-5",
}: AlertsMenuProps) {
  const [storageScope, setStorageScope] = useState(() => getCurrentAlertsStorageScope())
  const [alertsCount, setAlertsCount] = useState(0)
  const [alertNotifications, setAlertNotifications] = useState<AlertNotification[]>([])
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>([])
  const [alertsClearedAt, setAlertsClearedAt] = useState<string | null>(null)
  const [isClearingNotifications, setIsClearingNotifications] = useState(false)
  const [deletingNotificationIds, setDeletingNotificationIds] = useState<string[]>([])

  const dismissedAlertIdsSet = useMemo(() => new Set(dismissedAlertIds), [dismissedAlertIds])

  const visibleNotifications = useMemo(
    () =>
      alertNotifications.filter(
        (notification) => !isAlertNotificationHidden(notification, dismissedAlertIdsSet, alertsClearedAt),
      ),
    [alertNotifications, alertsClearedAt, dismissedAlertIdsSet],
  )

  const effectiveAlertsCount = useMemo(() => {
    const hiddenInFeed = Math.max(0, alertNotifications.length - visibleNotifications.length)
    if (alertsClearedAt) return visibleNotifications.length
    if (alertsCount <= 0) return visibleNotifications.length
    return Math.max(0, alertsCount - hiddenInFeed)
  }, [alertNotifications.length, alertsClearedAt, alertsCount, visibleNotifications.length])

  const compactAlertsCount = effectiveAlertsCount > 99 ? "99+" : String(effectiveAlertsCount)

  useEffect(() => {
    const syncStorageScope = () => {
      setStorageScope(getCurrentAlertsStorageScope())
    }

    window.addEventListener(AUTH_EVENT, syncStorageScope as EventListener)
    window.addEventListener("storage", syncStorageScope)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncStorageScope as EventListener)
      window.removeEventListener("storage", syncStorageScope)
    }
  }, [])

  useEffect(() => {
    const syncVisibility = () => {
      setDismissedAlertIds(readAlertsDismissedIds(storageScope))
      setAlertsClearedAt(readAlertsClearedAt(storageScope))
    }

    syncVisibility()

    const handleAlertsVisibility = (event: Event) => {
      const detail = (event as CustomEvent<AlertsVisibilityDetail>).detail
      if (detail?.scope && detail.scope !== storageScope) return
      if (detail && Array.isArray(detail.dismissedIds)) {
        setDismissedAlertIds(detail.dismissedIds)
        setAlertsClearedAt(detail.clearedAt ?? null)
        return
      }
      syncVisibility()
    }

    window.addEventListener(ALERTS_VISIBILITY_EVENT, handleAlertsVisibility as EventListener)
    return () => {
      window.removeEventListener(ALERTS_VISIBILITY_EVENT, handleAlertsVisibility as EventListener)
    }
  }, [storageScope])

  useEffect(() => {
    const cached = Number(window.sessionStorage.getItem(getAlertsCountStorageKey(storageScope)) ?? "0")
    if (Number.isFinite(cached) && cached >= 0) {
      setAlertsCount(cached)
    } else {
      setAlertsCount(0)
    }
  }, [storageScope])

  useEffect(() => {
    const handleAlertsCount = (event: Event) => {
      const detail = (event as CustomEvent<{ count?: number; scope?: string; source?: string }>).detail
      if (detail?.scope && detail.scope !== storageScope) return
      if (detail?.source === ALERTS_COUNT_SOURCE_MENU) return
      setAlertsCount(typeof detail?.count === "number" ? detail.count : 0)
    }

    window.addEventListener(ALERTS_COUNT_EVENT, handleAlertsCount as EventListener)
    return () => {
      window.removeEventListener(ALERTS_COUNT_EVENT, handleAlertsCount as EventListener)
    }
  }, [storageScope])

  useEffect(() => {
    const cached = parseJson<AlertNotification[]>(window.sessionStorage.getItem(getAlertsFeedStorageKey(storageScope)))
    if (Array.isArray(cached)) {
      setAlertNotifications(cached)
    } else {
      setAlertNotifications([])
    }
  }, [storageScope])

  useEffect(() => {
    const handleAlertsFeed = (event: Event) => {
      const detail = (event as CustomEvent<{ notifications?: AlertNotification[]; scope?: string }>).detail
      if (detail?.scope && detail.scope !== storageScope) return
      setAlertNotifications(Array.isArray(detail?.notifications) ? detail.notifications : [])
    }

    window.addEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    return () => {
      window.removeEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    }
  }, [storageScope])

  useEffect(() => {
    window.sessionStorage.setItem(getAlertsCountStorageKey(storageScope), String(effectiveAlertsCount))
    window.dispatchEvent(
      new CustomEvent(ALERTS_COUNT_EVENT, {
        detail: { count: effectiveAlertsCount, scope: storageScope, source: ALERTS_COUNT_SOURCE_MENU },
      }),
    )
  }, [effectiveAlertsCount, storageScope])

  const handleNotificationsScroll = (event: UIEvent<HTMLDivElement>) => {
    if (alertNotifications.length >= alertsCount) return

    const target = event.currentTarget
    const remaining = target.scrollHeight - target.scrollTop - target.clientHeight
    if (remaining > 24) return

    window.dispatchEvent(
      new CustomEvent(ALERTS_LOAD_MORE_EVENT, {
        detail: { scope: storageScope },
      }),
    )
  }

  const handleClearNotifications = async () => {
    if (isClearingNotifications) return

    const visibleIds = Array.from(
      new Set(
        visibleNotifications
          .map((notification) => notification.id?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    )
    const apiDeletableIds = visibleIds.filter((id) => isUuid(id))

    setIsClearingNotifications(true)
    setDeletingNotificationIds(visibleIds)
    try {
      if (apiDeletableIds.length) {
        const deleteResults = await Promise.allSettled(
          apiDeletableIds.map((notificationId) =>
            apiFetch<void>(`/notifications/${encodeURIComponent(notificationId)}`, { method: "DELETE" }),
          ),
        )
        const hasHardFailure = deleteResults.some((result) => {
          if (result.status === "fulfilled") return false
          return !(result.reason instanceof ApiError && result.reason.status === 404)
        })
        if (hasHardFailure) {
          toast.error("Algumas notificacoes nao puderam ser removidas do servidor agora.")
        }
      }

      const clearedAt = new Date().toISOString()
      setDismissedAlertIds([])
      setAlertsClearedAt(clearedAt)
      persistAlertsVisibility({ dismissedIds: [], clearedAt }, storageScope)
    } catch {
      toast.error("Nao foi possivel limpar as notificacoes agora.")
    } finally {
      setDeletingNotificationIds([])
      setIsClearingNotifications(false)
    }
  }

  const handleDismissNotification = async (notificationId: string) => {
    if (!notificationId || isClearingNotifications || deletingNotificationIds.length > 0) return

    const normalizedNotificationId = notificationId.trim()
    if (!normalizedNotificationId) return

    setDeletingNotificationIds((prev) => [normalizedNotificationId, ...prev])
    try {
      if (isUuid(normalizedNotificationId)) {
        try {
          await apiFetch<void>(`/notifications/${encodeURIComponent(normalizedNotificationId)}`, { method: "DELETE" })
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) {
            throw error
          }
        }
      }

      const nextDismissedIds = Array.from(new Set([normalizedNotificationId, ...dismissedAlertIds])).slice(
        0,
        MAX_DISMISSED_ALERT_IDS,
      )
      setDismissedAlertIds(nextDismissedIds)
      persistAlertsVisibility({ dismissedIds: nextDismissedIds, clearedAt: alertsClearedAt }, storageScope)
    } catch {
      toast.error("Nao foi possivel remover esta notificacao.")
    } finally {
      setDeletingNotificationIds((prev) => prev.filter((id) => id !== normalizedNotificationId))
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={cn(
            "relative inline-flex items-center justify-center",
            buttonClassName ?? "h-12 w-12 rounded-lg bg-[color:var(--ds-surface-2)] text-muted",
          )}
        >
          <Bell className={iconClassName} />
          {effectiveAlertsCount > 0 ? (
            <span className="pointer-events-none absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-surface bg-brand-purple px-1 text-tiny font-semibold leading-none text-white">
              {compactAlertsCount}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={dropdownAlign} className="w-[min(360px,90vw)] border-border bg-surface p-0 shadow-md">
        <div className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-text">Notificações</div>
            <div className="flex items-center gap-2">
              {effectiveAlertsCount > 0 ? (
                <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
                  {effectiveAlertsCount}
                </Badge>
              ) : null}
              {visibleNotifications.length ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-brand-blue transition hover:text-brand-blue/80"
                  onClick={() => {
                    void handleClearNotifications()
                  }}
                  disabled={isClearingNotifications || deletingNotificationIds.length > 0}
                >
                  Limpar tudo
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-3 max-h-72 space-y-2 overflow-auto" onScroll={handleNotificationsScroll}>
            {visibleNotifications.length ? (
              visibleNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className="flex items-start gap-2 rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 transition hover:border-brand-purple/40"
                >
                  {(() => {
                    const normalizedKind = normalizeKind(notification.kind)
                    const isNewContest = normalizedKind === "NEW_CONTEST" || normalizedKind === "CONTEST_NEW"
                    const salaryLabel = formatSalaryLabel(notification.salaryMin, notification.salaryMax)
                    const vacanciesLabel =
                      typeof notification.vacancies === "number" && Number.isFinite(notification.vacancies)
                        ? `${notification.vacancies} vagas`
                        : null
                    const contestStateLabel = notification.contestState?.trim() ? notification.contestState.trim() : null
                    const contestHeadlineTitle = notification.contestTitle?.trim() ? notification.contestTitle.trim() : null

                    if (isNewContest) {
                      return (
                        <>
                          <div className="min-w-0 flex-1 text-left">
                            {notification.contestState ? (
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                                  <MapPin className="h-3 w-3" />
                                  {notification.contestState}
                                </span>
                              </div>
                            ) : null}
                            <div className="mt-2 text-left text-sm leading-snug text-text">
                              <div className="font-semibold">
                                {contestHeadlineTitle ? (
                                  <>
                                    Sua vaga no <strong>{contestHeadlineTitle}</strong> está te esperando! 🚀
                                  </>
                                ) : (
                                  <>Sua vaga está te esperando! 🚀</>
                                )}
                              </div>
                              <div className="my-1 h-px w-full bg-border/70" aria-hidden="true" />
                              {vacanciesLabel && salaryLabel ? (
                                <>
                                  Oportunidade com <strong>{vacanciesLabel}</strong> e salário de{" "}
                                  <strong>{salaryLabel}</strong>.
                                </>
                              ) : (
                                <>
                                  {vacanciesLabel ? (
                                    <>
                                      Oportunidade com <strong>{vacanciesLabel}</strong>.
                                    </>
                                  ) : salaryLabel ? (
                                    <>
                                      Oportunidade com salário de <strong>{salaryLabel}</strong>.
                                    </>
                                  ) : (
                                    <>Oportunidade com potencial para sua evolução.</>
                                  )}
                                </>
                              )}
                              {contestStateLabel ? (
                                <>
                                  {" "}
                                  Prova em <strong>{contestStateLabel}</strong>.
                                </>
                              ) : null}
                              {" "}Não perca tempo: revise o edital, ajuste seu cronograma e saia na frente.
                            </div>
                            <div className="mt-2 text-sm font-semibold leading-tight text-text">
                              {notification.contestTitle ?? notification.title}
                            </div>
                            {notification.contestArea || notification.contestRole ? (
                              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                                {notification.contestArea ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Briefcase className="h-3.5 w-3.5" />
                                    {notification.contestArea}
                                  </span>
                                ) : null}
                                {notification.contestRole ? (
                                  <span className="inline-flex items-center gap-1">
                                    <GraduationCap className="h-3.5 w-3.5" />
                                    {notification.contestRole}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                            {salaryLabel || vacanciesLabel ? (
                              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px]">
                                {salaryLabel ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                                    <Wallet className="h-3.5 w-3.5" />
                                    {salaryLabel}
                                  </span>
                                ) : null}
                                {vacanciesLabel ? (
                                  <span className="inline-flex items-center gap-1 text-muted">
                                    <Users className="h-3.5 w-3.5" />
                                    {vacanciesLabel}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                            {notification.createdAt ? (
                              <div className="mt-3 text-[9px] text-muted">{formatAlertTime(notification.createdAt)}</div>
                            ) : null}
                          </div>
                          <div className="flex h-full min-h-[90px] shrink-0 flex-col items-center justify-between">
                            <span className="mt-1 inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden="true" />
                            <button
                              type="button"
                              onClick={() => {
                                void handleDismissNotification(notification.id)
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-white hover:text-[color:var(--danger-color)]"
                              aria-label={`Remover notificação: ${notification.title}`}
                              title="Remover notificação"
                              disabled={isClearingNotifications || deletingNotificationIds.length > 0}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </>
                      )
                    }

                    return (
                      <>
                        <div className="min-w-0 flex-1 text-left">
                          <div className="text-small font-semibold text-text">{notification.title}</div>
                          <div className="mt-1 text-xs text-muted">{notification.description}</div>
                          {notification.createdAt ? (
                            <div className="mt-2 text-[10px] text-muted">{formatAlertTime(notification.createdAt)}</div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDismissNotification(notification.id)
                          }}
                          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted transition hover:bg-white hover:text-[color:var(--danger-color)]"
                          aria-label={`Remover notificação: ${notification.title}`}
                          title="Remover notificação"
                          disabled={isClearingNotifications || deletingNotificationIds.length > 0}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )
                  })()}
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface-2)] px-3 py-4 text-center text-xs text-muted">
                Nenhuma notificação recente.
              </div>
            )}
            {visibleNotifications.length > 0 && alertNotifications.length < alertsCount ? (
              <div className="py-1 text-center text-small text-muted">Role para carregar mais notificacoes</div>
            ) : null}
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

