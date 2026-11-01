"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { io, type Socket } from "socket.io-client"
import { toast } from "sonner"
import {
  ALERTS_COUNT_EVENT,
  ALERTS_FEED_EVENT,
  ALERTS_LOAD_MORE_EVENT,
  ALERTS_NEW_EVENT,
  getAlertsCountStorageKey,
  getAlertsFeedStorageKey,
  getCurrentAlertsStorageScope,
} from "@/lib/alerts-storage"
import { env } from "@/lib/env"
import { apiFetch } from "@/lib/http"
import { getAchievementIconGlyph } from "@/lib/achievement-icons"
import { getJwtSubject } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"

const AUTH_EVENT = "qs-auth-change"
const NOTIFICATIONS_PAGE_SIZE = 5
const NOTIFICATIONS_POLL_INTERVAL_MS = 60_000
const MIN_NOTIFICATIONS_REFRESH_INTERVAL_MS = 15_000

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

type NotificationDraft = {
  id: string
  kind: string | null
  contestId: string | null
  contestTitle: string | null
  contestArea: string | null
  contestState: string | null
  contestRole: string | null
  salaryMin: number | null
  salaryMax: number | null
  vacancies: number | null
  fireAt: string | null
  createdAt: string
  daysBefore: number | null
  trialStatus: string | null
  trialEndsAt: string | null
  limitType: string | null
  watchOrgName: string | null
  watchSourceLabel: string | null
  watchVacancies: string | null
  watchRegistrationEnd: string | null
}

type SocketNotificationPayload = {
  id?: string | null
  kind?: string | null
  contest_id?: string | null
  fire_at?: string | null
  payload?: Record<string, unknown> | null
  created_at?: string | null
}

type SocketAchievementPayload = {
  id?: string | null
  code?: string | null
  name?: string | null
  tier?: string | null
  icon_key?: string | null
  rule_type?: string | null
  rule_value?: number | null
  unlocked_at?: string | null
}

type NotificationListResponse = {
  data?: Array<{
    id: string
    kind: string
    payload?: Record<string, unknown> | null
    created_at: string
  }>
  pagination?: {
    total?: number
  }
}

type ContestListResponse = {
  data?: Array<{
    id: string
    title: string | null
  }>
}

type ContestDetailsResponse = {
  id: string
  title: string | null
}

const getApiBaseUrl = () => {
  if (!env.NEXT_PUBLIC_NODE_API_URL) return ""
  return env.NEXT_PUBLIC_NODE_API_URL.replace(/\/$/, "")
}

const getStoredToken = () => {
  const session = getStoredSession()
  return isSessionValid(session) ? session?.accessToken ?? null : null
}

const toObject = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null

const UUID_TEXT_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi
const TECHNICAL_CONTENT_PATTERN =
  /\b(?:contest_id|contestid|payload|jsonb|presenq_mvp|notification_kind|contest_subjects|table_name)\b/i
const TECHNICAL_SNAKE_CASE_PATTERN = /^[a-z]+(?:_[a-z0-9]+)+$/i
const PARTIAL_HEX_TOKEN_PATTERN = /\b[0-9a-f]{6,}\b/i
const GENERIC_CONTEST_TITLE_PATTERN =
  /^(?:concurso|contest)\s+(?:open|draft|import(?:\s+multi)?|global)(?:\s+[0-9a-f]{6,})?$/i
const BLOCKED_CONTEST_TITLES = new Set([
  "open",
  "draft",
  "import",
  "import multi",
  "global",
  "concurso open",
  "concurso draft",
  "concurso import",
  "concurso import multi",
  "concurso global",
  "contest open",
  "contest draft",
  "contest import",
  "contest import multi",
  "contest global",
])
const NEW_CONTEST_KINDS = new Set(["NEW_CONTEST", "CONTEST_NEW"])

const getStringValue = (record: Record<string, unknown> | null, keys: string[]) => {
  if (!record) return null
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed) return trimmed
    }
  }
  return null
}

const sanitizeUserFacingText = (value: string | null): string | null => {
  if (!value) return null

  let normalized = value
    .replace(UUID_TEXT_PATTERN, " ")
    .replace(/\bcontest\b/gi, "concurso")
    .replace(/[_|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  if (!normalized) return null
  if (TECHNICAL_CONTENT_PATTERN.test(normalized)) return null
  if (TECHNICAL_SNAKE_CASE_PATTERN.test(normalized) && /(contest|payload|notification|table|presenq)/i.test(normalized)) {
    return null
  }

  return normalized
}

const sanitizeContestTitle = (value: string | null): string | null => {
  const normalized = sanitizeUserFacingText(value)
  if (!normalized) return null

  const lower = normalized.toLowerCase().replace(/\s+/g, " ").trim()
  if (BLOCKED_CONTEST_TITLES.has(lower)) return null
  if (GENERIC_CONTEST_TITLE_PATTERN.test(lower)) return null

  const hasTechnicalContext = /\b(?:concurso|contest|global)\b/i.test(lower)
  if (hasTechnicalContext && PARTIAL_HEX_TOKEN_PATTERN.test(lower)) return null

  return normalized
}

const getNumberValue = (record: Record<string, unknown> | null, keys: string[]) => {
  if (!record) return null
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "number" && Number.isFinite(value)) return value
    if (typeof value === "string") {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return null
}

const getContestTitleFromPayload = (payload: Record<string, unknown> | null) => {
  const direct = getStringValue(payload, [
    "contest_title",
    "contestTitle",
    "contest_name",
    "contestName",
    "contest_label",
    "contestLabel",
    "title",
  ])
  const sanitizedDirect = sanitizeContestTitle(direct)
  if (sanitizedDirect) return sanitizedDirect

  const contestObject = toObject(payload?.contest)
  return sanitizeContestTitle(getStringValue(contestObject, ["title", "name"]))
}

const getContestAreaFromPayload = (payload: Record<string, unknown> | null) => {
  const direct = getStringValue(payload, ["area", "contest_area", "contestArea"])
  const sanitizedDirect = sanitizeUserFacingText(direct)
  if (sanitizedDirect) return sanitizedDirect

  const contestObject = toObject(payload?.contest)
  return sanitizeUserFacingText(getStringValue(contestObject, ["area"]))
}

const getContestStateFromPayload = (payload: Record<string, unknown> | null) => {
  const direct = getStringValue(payload, ["state", "uf", "exam_location_state", "contest_state", "contestState"])
  const sanitizedDirect = sanitizeUserFacingText(direct)
  if (sanitizedDirect) return sanitizedDirect

  const contestObject = toObject(payload?.contest)
  return sanitizeUserFacingText(getStringValue(contestObject, ["exam_location_state", "state", "uf"]))
}

const getContestRoleFromPayload = (payload: Record<string, unknown> | null) => {
  const direct = getStringValue(payload, ["cargo", "role", "level", "contest_role", "contestRole"])
  const sanitizedDirect = sanitizeUserFacingText(direct)
  if (sanitizedDirect) return sanitizedDirect

  const contestObject = toObject(payload?.contest)
  return sanitizeUserFacingText(getStringValue(contestObject, ["cargo", "role", "level"]))
}

const formatSalary = (salaryMin: number | null, salaryMax: number | null) => {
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

const normalizeKind = (kind: string | null | undefined) => {
  if (!kind) return ""
  const normalized = kind.trim()
  return normalized ? normalized.toUpperCase() : ""
}

const formatDate = (value: string | null | undefined) => {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-")
    return `${day}/${month}/${year}`
  }

  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
}

const formatDateTime = (value: string | null | undefined) => {
  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  if (date.getHours() === 0 && date.getMinutes() === 0) return null
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const formatPlanLimitLabel = (limitType: string | null) => {
  if (!limitType) return "uso do plano"
  const normalized = limitType.trim().toUpperCase()
  if (normalized.includes("QUESTION")) return "questoes"
  if (normalized.includes("PERFORMANCE") || normalized.includes("INSIGHT") || normalized.includes("REPORT")) {
    return "relatorios de desempenho"
  }
  if (normalized.includes("SIMULATION") || normalized.includes("SIMULADO")) return "simulados"
  return "uso do plano"
}

const formatRelativeWindow = (daysBefore: number | null) => {
  if (daysBefore === 0) return "hoje"
  if (daysBefore === 1) return "amanha"
  if (typeof daysBefore === "number" && Number.isFinite(daysBefore) && daysBefore > 1) return `em ${daysBefore} dias`
  return "em breve"
}

const buildNotificationCopy = (draft: NotificationDraft) => {
  const normalizedKind = normalizeKind(draft.kind)
  const fireDate = formatDate(draft.fireAt)
  const fireDateTime = formatDateTime(draft.fireAt)
  const fireLabel = fireDateTime ?? fireDate
  const contestLabel = draft.contestTitle ? draft.contestTitle : "este concurso"
  const trialStatus = normalizeKind(draft.trialStatus)

  if (normalizedKind === "TRIAL_END") {
    const trialLabel = formatDate(draft.trialEndsAt ?? draft.fireAt)
    if (trialStatus === "EXPIRED") {
      return {
        title: "Periodo de teste encerrado",
        description: trialLabel
          ? `Seu periodo de teste encerrou em ${trialLabel}.`
          : "Seu periodo de teste encerrou.",
      }
    }
    return {
      title: "Periodo de teste acabando",
      description: trialLabel
        ? `Seu periodo de teste termina em ${trialLabel}.`
        : "Seu periodo de teste esta perto do fim.",
    }
  }

  if (normalizedKind === "PLAN_LIMIT") {
    const limitLabel = formatPlanLimitLabel(draft.limitType)
    return {
      title: "Limite do plano atingido",
      description: `Voce atingiu o limite de ${limitLabel} do seu plano atual.`,
    }
  }

  if (normalizedKind === "CONTEST_WATCH_NEW") {
    const org = draft.watchOrgName ?? "Novo concurso"
    const place = draft.watchSourceLabel ? ` (${draft.watchSourceLabel})` : ""
    const vacancies = draft.watchVacancies ? `: ${draft.watchVacancies}` : ""
    const registrationEnd = formatDate(draft.watchRegistrationEnd)
    return {
      title: "Novo concurso no monitoramento",
      description: `${org}${place}${vacancies}.${registrationEnd ? ` Inscricoes ate ${registrationEnd}.` : ""}`,
    }
  }

  if (normalizedKind === "LEAD_CHAT_MESSAGE") {
    return {
      title: "Nova mensagem no suporte",
      description: "Um lead enviou uma nova mensagem no chat de suporte.",
    }
  }

  if (normalizedKind === "NEW_CONTEST" || normalizedKind === "CONTEST_NEW") {
    const summaryParts: string[] = []
    if (draft.contestState) summaryParts.push(`no estado de ${draft.contestState}`)
    if (draft.contestRole) summaryParts.push(`para o cargo de ensino: ${draft.contestRole}`)

    const salaryLabel = formatSalary(draft.salaryMin, draft.salaryMax)
    if (salaryLabel) summaryParts.push(`com salario de ${salaryLabel}`)
    if (typeof draft.vacancies === "number" && Number.isFinite(draft.vacancies)) {
      summaryParts.push(`com ${draft.vacancies} vagas`)
    }

    const title = draft.contestArea ? `Novo concurso na area de ${draft.contestArea}` : "Novo concurso publicado"
    const intro = draft.contestTitle ? `${contestLabel} acabou de ser publicado` : "Acabou de sair um novo concurso"
    const details = summaryParts.length ? `${intro}, ${summaryParts.join(", ")}.` : `${intro}.`

    return {
      title,
      description: details,
    }
  }

  if (normalizedKind.includes("DAY_BEFORE_END") || normalizedKind.includes("BEFORE_END")) {
    return {
      title: "Inscricoes encerrando",
      description: `As inscricoes de ${contestLabel} encerram ${formatRelativeWindow(draft.daysBefore)}${fireLabel ? ` (${fireLabel})` : ""}.`,
    }
  }

  if (normalizedKind.includes("DAY_BEFORE_EXAM") || normalizedKind.includes("BEFORE_EXAM")) {
    return {
      title: "Prova se aproximando",
      description: `A prova de ${contestLabel} acontece ${formatRelativeWindow(draft.daysBefore)}${fireLabel ? ` (${fireLabel})` : ""}.`,
    }
  }

  if (
    normalizedKind.includes("EXAM_DAY") ||
    normalizedKind.includes("DAY_OF") ||
    normalizedKind.includes("DAY_0") ||
    normalizedKind.includes("D-0")
  ) {
    return {
      title: "Dia de prova",
      description: `A prova de ${contestLabel} e hoje${fireLabel ? ` (${fireLabel})` : ""}.`,
    }
  }

  if (normalizedKind.includes("EXAM")) {
    return {
      title: "Alerta de prova",
      description: fireLabel
        ? `A prova de ${contestLabel} esta marcada para ${fireLabel}.`
        : `Voce recebeu um alerta sobre a prova de ${contestLabel}.`,
    }
  }

  if (draft.contestId || draft.contestTitle) {
    return {
      title: "Alerta de concurso",
      description: fireLabel
        ? `Novo alerta para ${contestLabel} em ${fireLabel}.`
        : `Novo alerta relacionado a ${contestLabel}.`,
    }
  }

  return {
    title: "Notificacao",
    description: "Voce recebeu uma nova notificacao.",
  }
}

const getContestWatchFields = (payload: Record<string, unknown> | null) => ({
  watchOrgName: getStringValue(payload, ["org_name"]),
  watchSourceLabel: getStringValue(payload, ["source_label"]),
  watchVacancies: getStringValue(payload, ["vacancies_text"]),
  watchRegistrationEnd: getStringValue(payload, ["registration_end"]),
})

const normalizeSocketNotificationDraft = (payload: SocketNotificationPayload): NotificationDraft => {
  const extraPayload = toObject(payload.payload)
  const payloadKind = getStringValue(extraPayload, ["kind"])
  const contestId = payload.contest_id ?? getStringValue(extraPayload, ["contest_id", "contestId"])
  const fireAt = payload.fire_at ?? getStringValue(extraPayload, ["fire_at", "fireAt"])

  return {
    id: payload.id ?? `notification-${Date.now()}`,
    kind: payload.kind ?? payloadKind ?? null,
    contestId,
    contestTitle: getContestTitleFromPayload(extraPayload),
    contestArea: getContestAreaFromPayload(extraPayload),
    contestState: getContestStateFromPayload(extraPayload),
    contestRole: getContestRoleFromPayload(extraPayload),
    salaryMin: getNumberValue(extraPayload, ["salary_min", "salaryMin"]),
    salaryMax: getNumberValue(extraPayload, ["salary_max", "salaryMax"]),
    vacancies: getNumberValue(extraPayload, ["vacancies"]),
    fireAt,
    createdAt: payload.created_at ?? new Date().toISOString(),
    daysBefore: getNumberValue(extraPayload, ["days_before", "daysBefore"]),
    trialStatus: getStringValue(extraPayload, ["status"]),
    trialEndsAt: getStringValue(extraPayload, ["trial_ends_at", "trialEndsAt"]),
    limitType: getStringValue(extraPayload, ["limit_type", "limitType"]),
    ...getContestWatchFields(extraPayload),
  }
}

const normalizeListNotificationDraft = (row: {
  id: string
  kind: string
  payload?: Record<string, unknown> | null
  created_at: string
}): NotificationDraft => {
  const payload = toObject(row.payload)
  const payloadKind = getStringValue(payload, ["kind"])
  const contestId = getStringValue(payload, ["contest_id", "contestId"])
  const fireAt = getStringValue(payload, ["fire_at", "fireAt"])

  return {
    id: row.id,
    kind: payloadKind ?? row.kind,
    contestId,
    contestTitle: getContestTitleFromPayload(payload),
    contestArea: getContestAreaFromPayload(payload),
    contestState: getContestStateFromPayload(payload),
    contestRole: getContestRoleFromPayload(payload),
    salaryMin: getNumberValue(payload, ["salary_min", "salaryMin"]),
    salaryMax: getNumberValue(payload, ["salary_max", "salaryMax"]),
    vacancies: getNumberValue(payload, ["vacancies"]),
    fireAt,
    createdAt: row.created_at,
    daysBefore: getNumberValue(payload, ["days_before", "daysBefore"]),
    trialStatus: getStringValue(payload, ["status"]),
    trialEndsAt: getStringValue(payload, ["trial_ends_at", "trialEndsAt"]),
    limitType: getStringValue(payload, ["limit_type", "limitType"]),
    ...getContestWatchFields(payload),
  }
}

const hasCompleteNewContestMetadata = (draft: NotificationDraft): boolean => {
  const hasTitle = typeof draft.contestTitle === "string" && draft.contestTitle.trim().length > 0
  const hasArea = typeof draft.contestArea === "string" && draft.contestArea.trim().length > 0
  const hasRole = typeof draft.contestRole === "string" && draft.contestRole.trim().length > 0
  const hasSalary = typeof draft.salaryMin === "number" || typeof draft.salaryMax === "number"
  const hasVacancies = typeof draft.vacancies === "number" && Number.isFinite(draft.vacancies) && draft.vacancies > 0

  return hasTitle && hasArea && hasRole && hasSalary && hasVacancies
}

const normalizeNotification = (draft: NotificationDraft): AlertNotification => {
  const normalizedKind = normalizeKind(draft.kind)
  const shouldDowngradeNewContest =
    NEW_CONTEST_KINDS.has(normalizedKind) && !hasCompleteNewContestMetadata(draft)
  const normalizedDraft: NotificationDraft = shouldDowngradeNewContest ? { ...draft, kind: null } : draft
  const copy = buildNotificationCopy(normalizedDraft)

  return {
    id: normalizedDraft.id,
    title: copy.title,
    description: copy.description,
    createdAt: normalizedDraft.createdAt,
    kind: normalizedDraft.kind ?? undefined,
    contestId: normalizedDraft.contestId,
    contestTitle: normalizedDraft.contestTitle,
    contestArea: normalizedDraft.contestArea,
    contestState: normalizedDraft.contestState,
    contestRole: normalizedDraft.contestRole,
    salaryMin: normalizedDraft.salaryMin,
    salaryMax: normalizedDraft.salaryMax,
    vacancies: normalizedDraft.vacancies,
  }
}

const dedupeNotifications = (items: AlertNotification[]) => {
  const seen = new Set<string>()
  const normalized: AlertNotification[] = []
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    normalized.push(item)
  }
  return normalized
}

const formatTierLabel = (tier: string | null | undefined) => {
  if (!tier) return "bronze"
  const normalized = tier.trim().toLowerCase()
  if (!normalized) return "bronze"
  return normalized
}

const formatTierDisplay = (tier: string) => tier.charAt(0).toUpperCase() + tier.slice(1)

const normalizeAchievementToast = (payload: SocketAchievementPayload) => {
  const name = typeof payload.name === "string" ? payload.name.trim() : ""
  if (!name) return null
  const code = typeof payload.code === "string" ? payload.code.trim() : null
  const iconKey = typeof payload.icon_key === "string" ? payload.icon_key.trim() : null
  return {
    id: payload.id ?? null,
    code,
    iconKey,
    name,
    tier: formatTierLabel(payload.tier),
  }
}

export function AlertsRealtimeBridge() {
  const [token, setToken] = useState<string | null>(null)
  const [storageScope, setStorageScope] = useState(() => getCurrentAlertsStorageScope())
  const [state, setState] = useState<{ count: number; notifications: AlertNotification[] }>({
    count: 0,
    notifications: [],
  })
  const contestTitleCacheRef = useRef<Record<string, string>>({})
  const notificationIdsRef = useRef<Set<string>>(new Set())
  const lastSessionFingerprintRef = useRef<string>("")
  const lastForegroundRefreshAtRef = useRef(0)
  const loadMoreStateRef = useRef<{ nextPage: number; hasMore: boolean; isLoading: boolean }>({
    nextPage: 2,
    hasMore: false,
    isLoading: false,
  })

  useEffect(() => {
    const syncSession = () => {
      const nextToken = getStoredToken()
      const nextScope = getCurrentAlertsStorageScope()
      const nextFingerprint = `${nextScope}::${nextToken ?? ""}`
      const hasSessionChanged = nextFingerprint !== lastSessionFingerprintRef.current

      setToken(nextToken)
      setStorageScope(nextScope)
      if (hasSessionChanged) {
        lastSessionFingerprintRef.current = nextFingerprint
        contestTitleCacheRef.current = {}
        notificationIdsRef.current = new Set()
        loadMoreStateRef.current = { nextPage: 2, hasMore: false, isLoading: false }
        setState({ count: 0, notifications: [] })
      }
    }

    syncSession()
    window.addEventListener(AUTH_EVENT, syncSession as EventListener)
    window.addEventListener("storage", syncSession)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncSession as EventListener)
      window.removeEventListener("storage", syncSession)
    }
  }, [])

  useEffect(() => {
    notificationIdsRef.current = new Set(state.notifications.map((notification) => notification.id))
  }, [state.notifications])

  useEffect(() => {
    window.sessionStorage.setItem(getAlertsCountStorageKey(storageScope), String(state.count))
    window.sessionStorage.setItem(getAlertsFeedStorageKey(storageScope), JSON.stringify(state.notifications))

    window.dispatchEvent(
      new CustomEvent(ALERTS_COUNT_EVENT, {
        detail: { count: state.count, scope: storageScope },
      }),
    )
    window.dispatchEvent(
      new CustomEvent(ALERTS_FEED_EVENT, {
        detail: { notifications: state.notifications, scope: storageScope },
      }),
    )
  }, [state.count, state.notifications, storageScope])

  const apiBase = useMemo(() => getApiBaseUrl(), [])

  const resolveContestTitles = useCallback(async (contestIds: string[]) => {
    const normalizedIds = Array.from(
      new Set(
        contestIds
          .map((contestId) => contestId.trim())
          .filter((contestId) => contestId.length > 0),
      ),
    )
    if (!normalizedIds.length) return {} as Record<string, string>

    const missingIds = normalizedIds.filter((contestId) => !contestTitleCacheRef.current[contestId])
    if (missingIds.length) {
      const fetchedMap: Record<string, string> = {}

      try {
        const params = new URLSearchParams()
        params.set("view", "summary")
        params.set("page_size", String(missingIds.length))
        params.set("page", "1")
        params.set("ids", missingIds.join(","))

        const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        })

        for (const contest of response.data ?? []) {
          const contestId = contest.id?.trim()
          const contestTitle = sanitizeContestTitle(typeof contest.title === "string" ? contest.title : null)
          if (!contestId || !contestTitle) continue
          fetchedMap[contestId] = contestTitle
        }
      } catch {
        // ignore and fallback to individual requests
      }

      const stillMissing = missingIds.filter((contestId) => !fetchedMap[contestId])
      if (stillMissing.length) {
        const detailsResponses = await Promise.allSettled(
          stillMissing.map((contestId) =>
            apiFetch<ContestDetailsResponse>(`/contests/${encodeURIComponent(contestId)}`, {
              method: "GET",
              cache: "no-store",
            }),
          ),
        )

        detailsResponses.forEach((response, index) => {
          if (response.status !== "fulfilled") return
          const contestId = stillMissing[index]
          const contestTitle = sanitizeContestTitle(typeof response.value.title === "string" ? response.value.title : null)
          if (!contestId || !contestTitle) return
          fetchedMap[contestId] = contestTitle
        })
      }

      if (Object.keys(fetchedMap).length > 0) {
        contestTitleCacheRef.current = { ...contestTitleCacheRef.current, ...fetchedMap }
      }
    }

    const resolved: Record<string, string> = {}
    for (const contestId of normalizedIds) {
      const contestTitle = contestTitleCacheRef.current[contestId]
      if (contestTitle) {
        resolved[contestId] = contestTitle
      }
    }
    return resolved
  }, [])

  const hydrateContestTitles = useCallback(
    async (drafts: NotificationDraft[]) => {
      const missingIds = drafts
        .filter((draft) => draft.contestId && !draft.contestTitle)
        .map((draft) => draft.contestId as string)
      if (!missingIds.length) return drafts

      const titleById = await resolveContestTitles(missingIds)
      return drafts.map((draft) => {
        if (!draft.contestId || draft.contestTitle) return draft
        const resolvedTitle = titleById[draft.contestId]
        return resolvedTitle ? { ...draft, contestTitle: resolvedTitle } : draft
      })
    },
    [resolveContestTitles],
  )

  useEffect(() => {
    if (!token || !apiBase) {
      contestTitleCacheRef.current = {}
      notificationIdsRef.current = new Set()
      lastForegroundRefreshAtRef.current = 0
      loadMoreStateRef.current = { nextPage: 2, hasMore: false, isLoading: false }
      setState({ count: 0, notifications: [] })
      return
    }

    let cancelled = false

    const resolveTotalFromPagination = (total: unknown, fallbackCount: number) => {
      if (typeof total === "number" && total >= 0 && Number.isFinite(total)) return total
      return fallbackCount
    }

    const loadPage = async (page: number) => {
      const response = await apiFetch<NotificationListResponse>(
        `/notifications?page_size=${NOTIFICATIONS_PAGE_SIZE}&page=${page}`,
      )
      if (cancelled) return null

      const raw = Array.isArray(response.data) ? response.data : []
      const hydratedDrafts = await hydrateContestTitles(raw.map((row) => normalizeListNotificationDraft(row)))
      if (cancelled) return null

      const notifications = dedupeNotifications(hydratedDrafts.map((draft) => normalizeNotification(draft)))
      const total = resolveTotalFromPagination(response.pagination?.total, notifications.length)
      return { notifications, total }
    }

    const loadRecent = async () => {
      try {
        const page = await loadPage(1)
        if (!page) return

        setState((prev) => {
          const merged = dedupeNotifications([...page.notifications, ...prev.notifications])
          const count = Math.max(page.total, merged.length)
          const notifications = merged.slice(0, count)
          loadMoreStateRef.current = {
            ...loadMoreStateRef.current,
            nextPage: Math.max(loadMoreStateRef.current.nextPage, 2),
            hasMore: notifications.length < count,
          }
          return { count, notifications }
        })
      } catch {
        // keep latest known state on transient failures
      }
    }

    const loadMore = async () => {
      const snapshot = loadMoreStateRef.current
      if (snapshot.isLoading || !snapshot.hasMore) return

      const pageToLoad = snapshot.nextPage
      loadMoreStateRef.current = { ...snapshot, isLoading: true }
      try {
        const page = await loadPage(pageToLoad)
        if (!page) return

        setState((prev) => {
          const merged = dedupeNotifications([...prev.notifications, ...page.notifications])
          const count = Math.max(page.total, merged.length)
          const notifications = merged.slice(0, count)
          const hasMore = page.notifications.length > 0 && notifications.length < count
          loadMoreStateRef.current = {
            nextPage: hasMore ? pageToLoad + 1 : pageToLoad,
            hasMore,
            isLoading: false,
          }
          return { count, notifications }
        })
      } catch {
        loadMoreStateRef.current = { ...loadMoreStateRef.current, isLoading: false }
      } finally {
        if (cancelled) return
        loadMoreStateRef.current = { ...loadMoreStateRef.current, isLoading: false }
      }
    }

    lastForegroundRefreshAtRef.current = Date.now()
    void loadRecent()
    const pollTimer = window.setInterval(() => {
      void loadRecent()
    }, NOTIFICATIONS_POLL_INTERVAL_MS)

    const refreshNotifications = () => {
      if (document.visibilityState !== "visible") return
      const now = Date.now()
      if (now - lastForegroundRefreshAtRef.current < MIN_NOTIFICATIONS_REFRESH_INTERVAL_MS) return
      lastForegroundRefreshAtRef.current = now
      void loadRecent()
    }

    window.addEventListener("focus", refreshNotifications)
    window.addEventListener("online", refreshNotifications)
    document.addEventListener("visibilitychange", refreshNotifications)

    const handleLoadMoreEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ scope?: string }>).detail
      if (detail?.scope && detail.scope !== storageScope) return
      void loadMore()
    }

    window.addEventListener(ALERTS_LOAD_MORE_EVENT, handleLoadMoreEvent as EventListener)

    const socket: Socket = io(apiBase, {
      auth: { token, access_token: token },
    })
    const currentUserId = getJwtSubject(token)

    const handleNotification = (payload: SocketNotificationPayload) => {
      void (async () => {
        let draft = normalizeSocketNotificationDraft(payload)
        if (!draft.contestTitle && draft.contestId) {
          const titleById = await resolveContestTitles([draft.contestId])
          const resolvedTitle = titleById[draft.contestId]
          if (resolvedTitle) {
            draft = { ...draft, contestTitle: resolvedTitle }
          }
        }
        if (cancelled) return

        const normalized = normalizeNotification(draft)
        const alreadyKnown = notificationIdsRef.current.has(normalized.id)
        if (!alreadyKnown) {
          const nextKnownIds = new Set(notificationIdsRef.current)
          nextKnownIds.add(normalized.id)
          notificationIdsRef.current = nextKnownIds
        }

        setState((prev) => {
          const alreadyExists = prev.notifications.some((item) => item.id === normalized.id)
          const notifications = dedupeNotifications([normalized, ...prev.notifications])
          const count = alreadyExists ? prev.count : prev.count + 1
          loadMoreStateRef.current = {
            ...loadMoreStateRef.current,
            hasMore: notifications.length < count,
          }
          return {
            count: Math.max(count, notifications.length),
            notifications,
          }
        })

        if (!alreadyKnown) {
          window.dispatchEvent(
            new CustomEvent(ALERTS_NEW_EVENT, {
              detail: { scope: storageScope, notificationId: normalized.id },
            }),
          )
        }
      })()
    }

    const handleAchievementUnlocked = (payload: SocketAchievementPayload) => {
      const achievement = normalizeAchievementToast(payload)
      if (!achievement) return
      const iconGlyph = getAchievementIconGlyph(achievement.iconKey, achievement.code)

      toast.custom(
        () => (
          <div className="ps-achievement-toast" role="status" aria-live="polite">
            <div className="ps-achievement-toast__icon" aria-hidden="true">
              {iconGlyph ? <span className="text-base leading-none">{iconGlyph}</span> : <i className="fa-solid fa-trophy" />}
            </div>
            <div className="ps-achievement-toast__content">
              <span className="ps-achievement-toast__eyebrow">Conquista desbloqueada</span>
              <strong className="ps-achievement-toast__title">{achievement.name}</strong>
              <span className="ps-achievement-toast__meta">Nivel {formatTierDisplay(achievement.tier)}</span>
            </div>
          </div>
        ),
        {
          id: achievement.id ? `achievement-${achievement.id}` : undefined,
          position: "top-right",
          duration: 5200,
          className: "ps-achievement-toast-shell",
        },
      )
    }

    const handleSessionFinalizationComplete = (payload: { session_id?: string; user_id?: string }) => {
      const sessionId = typeof payload.session_id === "string" ? payload.session_id.trim() : ""
      if (!sessionId) return
      if (!currentUserId) return
      const userId = typeof payload.user_id === "string" ? payload.user_id.trim() : ""
      if (!userId || userId !== currentUserId) return

      // Repassa para o AppChrome via window event (evita acoplamento direto entre componentes).
      window.dispatchEvent(
        new CustomEvent("session:finalization:complete", {
          detail: { session_id: sessionId, user_id: userId || undefined },
        }),
      )
    }

    socket.on("notification", handleNotification)
    socket.on("achievement:unlocked", handleAchievementUnlocked)
    socket.on("session:finalization:complete", handleSessionFinalizationComplete)

    return () => {
      cancelled = true
      window.clearInterval(pollTimer)
      window.removeEventListener("focus", refreshNotifications)
      window.removeEventListener("online", refreshNotifications)
      document.removeEventListener("visibilitychange", refreshNotifications)
      window.removeEventListener(ALERTS_LOAD_MORE_EVENT, handleLoadMoreEvent as EventListener)
      socket.off("notification", handleNotification)
      socket.off("achievement:unlocked", handleAchievementUnlocked)
      socket.off("session:finalization:complete", handleSessionFinalizationComplete)
      socket.disconnect()
    }
  }, [apiBase, hydrateContestTitles, resolveContestTitles, storageScope, token])

  return null
}
