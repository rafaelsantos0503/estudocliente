import { env } from "@/lib/env"
import { parseRenewalDetails, saveRenewalContext } from "@/lib/renewal"
import {
  getCurrentPathWithSearch,
  getStoredSession,
  isSessionValid,
  logoutToLogin,
} from "@/lib/session"

const API_PREFIX = "/functions/v1"
const inFlightGetRequests = new Map<string, Promise<unknown>>()
const recentGetResponses = new Map<string, { value: unknown; expiresAt: number }>()
const GET_RESPONSE_MEMO_TTL_MS = 1_000
const MAX_RECENT_GET_RESPONSE_ENTRIES = 200

export class ApiError extends Error {
  status: number
  code?: string
  details?: unknown

  constructor(status: number, code: string | undefined, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

const buildGetRequestDedupeKey = (url: string, token: string | null) => `${url}::${token ?? "anon"}`

const pruneRecentGetResponses = () => {
  const now = Date.now()
  for (const [key, entry] of recentGetResponses) {
    if (entry.expiresAt <= now) {
      recentGetResponses.delete(key)
    }
  }
  if (recentGetResponses.size <= MAX_RECENT_GET_RESPONSE_ENTRIES) return

  // Remove oldest entries first when map grows beyond cap.
  for (const key of recentGetResponses.keys()) {
    recentGetResponses.delete(key)
    if (recentGetResponses.size <= MAX_RECENT_GET_RESPONSE_ENTRIES) break
  }
}

type ApiErrorPayload = {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
  error_code?: string
  message?: string
  details?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const hasRenewalSignal = (details: unknown): boolean => {
  if (!isRecord(details)) return false
  return (
    details.renewal_required === true ||
    typeof details.reason === "string" ||
    typeof details.renewal_path === "string" ||
    typeof details.renewalPath === "string"
  )
}

const getApiBaseUrl = () => {
  if (!env.NEXT_PUBLIC_NODE_API_URL) {
    throw new Error("NEXT_PUBLIC_NODE_API_URL is not set")
  }

  return env.NEXT_PUBLIC_NODE_API_URL.replace(/\/$/, "")
}

const getStoredToken = () => {
  const session = getStoredSession()
  return isSessionValid(session) ? session?.accessToken ?? null : null
}

export async function apiFetch<T>(path: string, init?: RequestInit) {
  const url = `${getApiBaseUrl()}${API_PREFIX}${path.startsWith("/") ? path : `/${path}`}`
  const method = (init?.method ?? "GET").toUpperCase()
  // "no-store" precisa sempre buscar do backend para evitar stale no dashboard
  // apos eventos de finalizacao/sincronizacao.
  const isNoStoreRequest = init?.cache === "no-store"
  const canDedupeGetRequest = method === "GET" && !init?.body && !init?.signal && !isNoStoreRequest
  const headers = new Headers(init?.headers ?? {})
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  const token = getStoredToken()
  const hadToken = Boolean(token)
  if (token) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const performRequest = async () => {
    const response = await fetch(url, {
      ...init,
      headers,
    })

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null
      try {
        payload = (await response.json()) as ApiErrorPayload
      } catch {
        payload = null
      }
      const code = payload?.error?.code ?? payload?.error_code
      const message =
        payload?.error?.message ?? payload?.message ?? `Request failed with status ${response.status}`
      const details = payload?.error?.details ?? payload?.details

      if (response.status === 401 && hadToken) {
        logoutToLogin(getCurrentPathWithSearch())
      }
      if (
        response.status === 403 &&
        hadToken &&
        (code === "SUBSCRIPTION_RENEWAL_REQUIRED" || (code === "SUBSCRIPTION_EXPIRED" && hasRenewalSignal(details)))
      ) {
        const renewal = parseRenewalDetails(details)
        saveRenewalContext({
          renewalPath: renewal.renewalPath,
          email: renewal.email,
          reason: renewal.reason,
        })
        logoutToLogin()
      } else if (response.status === 403 && hadToken && code === "SUBSCRIPTION_EXPIRED") {
        logoutToLogin(getCurrentPathWithSearch())
      }
      throw new ApiError(response.status, code, message, details)
    }

    const text = await response.text()
    if (!text) {
      return undefined as T
    }
    return JSON.parse(text) as T
  }

  if (canDedupeGetRequest) {
    const dedupeKey = buildGetRequestDedupeKey(url, token)
    const memoized = recentGetResponses.get(dedupeKey)
    if (memoized && memoized.expiresAt > Date.now()) {
      return memoized.value as T
    }
    if (memoized) {
      recentGetResponses.delete(dedupeKey)
    }

    const inFlight = inFlightGetRequests.get(dedupeKey)
    if (inFlight) {
      return inFlight as Promise<T>
    }

    const requestPromise = performRequest()
      .then((value) => {
        recentGetResponses.set(dedupeKey, {
          value,
          expiresAt: Date.now() + GET_RESPONSE_MEMO_TTL_MS,
        })
        pruneRecentGetResponses()
        return value
      })
      .finally(() => {
        inFlightGetRequests.delete(dedupeKey)
      })
    inFlightGetRequests.set(dedupeKey, requestPromise)
    return requestPromise
  }

  return performRequest()
}
