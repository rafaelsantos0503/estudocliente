"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { z } from "zod"
import {
  ALERTS_FEED_EVENT,
  ALERTS_OPEN_EVENT,
  getAlertsFeedStorageKey,
  getAlertsOpenStorageKey,
  getCurrentAlertsStorageScope,
} from "@/lib/alerts-storage"
import { apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { resolveImageUrl } from "@/lib/images"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { uploadAdminImage } from "@/lib/uploads"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/cn"
import { toast } from "sonner"
import {
  AlertTriangle,
  Archive,
  Bell,
  BellOff,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Copy,
  Filter,
  Heart,
  Loader2,
  Pencil,
  Search,
  ScrollText,
  Star,
  Trash2,
  Timer,
  UploadCloud,
  X,
  Zap,
} from "lucide-react"

type ContestStatus = "planned" | "open" | "closed"
type ContestStatusCategory = "running" | "upcoming" | "closed"

type ContestAlert = {
  kind: string
  days_before: number | null
} | null

type ContestApi = {
  id: string
  title: string
  image_url: string | null
  is_featured: boolean
  is_ai_generated: boolean
  career_id: string | null
  career: { id: string; name: string | null; slug: string | null } | null
  area: string | null
  scope: string | null
  level: string | null
  salary_min: number | null
  salary_max: number | null
  vacancies: number | null
  exam_date: string | null
  exam_time: string | null
  registration_end: string | null
  status: ContestStatus
  status_label: string | null
  exam_board_id: string | null
  exam_board: { id: string; name: string | null } | null
  subject_ids: string[]
  steps: string[]
  edital_url: string | null
  exam_location_address: string | null
  exam_location_zip: string | null
  exam_location_street: string | null
  exam_location_number: string | null
  exam_location_complement: string | null
  exam_location_city: string | null
  exam_location_state: string | null
  exam_location_url: string | null
  rectification_url: string | null
  final_result_url: string | null
  is_favorite: boolean
  alert: ContestAlert
  created_at: string
  updated_at: string
}

type ContestListResponse = {
  data: ContestApi[]
  last_update_at: string | null
  pagination: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
}

type NotificationItem = {
  id: string
  title: string
  description: string
  createdAt: string
  kind?: string
  contestId?: string | null
}

type RadarTab = "open" | "planned" | "closed" | "favorites"
type SortOption = "closest" | "updated" | "az"
const AUTH_EVENT = "qs-auth-change"

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
})

const formatBrlInput = (value: string) => {
  const digits = value.replace(/\D/g, "")
  if (!digits) return ""
  const numeric = Number(digits)
  if (Number.isNaN(numeric)) return ""
  return brlFormatter.format(numeric)
}

const parseBrlInputValue = (value: unknown) => {
  if (typeof value !== "string") return value
  const digits = value.replace(/\D/g, "")
  if (!digits) return undefined
  const numeric = Number(digits)
  return Number.isFinite(numeric) ? numeric : value
}

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value
  const trimmed = value.trim()
  return trimmed.length ? trimmed : undefined
}

const normalizeUrlInput = (value: unknown) => {
  if (typeof value !== "string") return value
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

const copyTextToClipboard = async (value: string) => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
    return
  }

  const textarea = document.createElement("textarea")
  textarea.value = value
  textarea.style.position = "fixed"
  textarea.style.left = "-9999px"
  textarea.style.top = "0"
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  const copied = document.execCommand("copy")
  document.body.removeChild(textarea)
  if (!copied) {
    throw new Error("Falha ao copiar para a area de transferencia.")
  }
}

const isDateOnOrAfterToday = (value: string) => {
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return false
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return date.getTime() >= today.getTime()
}

const getTodayInputValue = () => {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, "0")
  const day = String(today.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const requiredTrimmedString = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().min(1, "Título obrigatório."),
)

const optionalTrimmedString = z.preprocess(
  emptyToUndefined,
  z.string().min(1, "Campo inválido.").optional(),
)

const requiredUuid = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().uuid("Carreira inválida."),
)

const requiredExamBoardUuid = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().uuid("Banca inválida."),
)

const optionalDate = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
    .refine(isDateOnOrAfterToday, "Data não pode ser anterior a hoje.")
    .optional(),
)

const optionalDatePast = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.").optional(),
)

const optionalTime = z.preprocess(
  emptyToUndefined,
  z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.").optional(),
)

const optionalBrlNumber = z.preprocess(parseBrlInputValue, z.number().min(0).optional())

const optionalInt = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value
    const trimmed = value.trim()
    if (!trimmed) return undefined
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : value
  },
  z.number().int().min(0).optional(),
)

const optionalUrl = z.preprocess(normalizeUrlInput, z.string().url("URL inválida.").optional())

const adminContestSchema = z.object({
  title: requiredTrimmedString,
  image_url: optionalUrl,
  is_featured: z.boolean(),
  is_ai_generated: z.boolean(),
  status: z.enum(["planned", "open", "closed"]),
  status_label: optionalTrimmedString,
  career_id: requiredUuid,
  area: optionalTrimmedString,
  level: optionalTrimmedString,
  scope: optionalTrimmedString,
  exam_board_id: requiredExamBoardUuid,
  subject_ids: z.array(z.string().uuid("Matéria inválida.")).min(1, "Selecione ao menos uma matéria."),
  salary_min: optionalBrlNumber,
  vacancies: optionalInt,
  exam_date: optionalDatePast,
  registration_end: optionalDatePast,
  steps: optionalTrimmedString,
  edital_url: optionalUrl,
  rectification_url: optionalUrl,
  final_result_url: optionalUrl,
})

const cloneContestFormSchema = adminContestSchema.extend({
  exam_time: optionalTime,
  exam_location_address: optionalTrimmedString,
  exam_location_zip: optionalTrimmedString,
  exam_location_street: optionalTrimmedString,
  exam_location_number: optionalTrimmedString,
  exam_location_complement: optionalTrimmedString,
  exam_location_city: optionalTrimmedString,
  exam_location_state: optionalTrimmedString,
  exam_location_url: optionalUrl,
})

const CONTEST_JSON_EXAMPLE = `{
  "meta": {
    "name": "lote-concursos",
    "version": "1.0",
    "updatedAt": "2026-02-01"
  },
  "contests": [
    {
      "title": "Concurso PM SP 2026",
      "status": "planned",
      "is_featured": true,
      "is_ai_generated": false,
      "career_id": "00000000-0000-0000-0000-000000000000",
      "subject_ids": [
        "00000000-0000-0000-0000-000000000001",
        "00000000-0000-0000-0000-000000000002"
      ],
      "status_label": "Edital previsto",
      "exam_board_id": "00000000-0000-0000-0000-000000000003",
      "area": "Seguranca Publica",
      "level": "Nível Médio",
      "scope": "Estadual",
      "salary_min": 4600,
      "vacancies": 200,
      "exam_date": "2026-10-12",
      "registration_end": "2026-08-15",
      "steps": ["objetiva", "teste fisico"],
      "edital_url": "https://exemplo.gov.br/edital.pdf"
    }
  ]
}`

type ContestImportResult = {
  imported: number
  skipped: number
  errors: Array<{ line: number; external_id: string; reason: string }>
}

type ContestCloneMode = "full" | "partial"

type ContestCloneResponse = {
  id: string
  source_id: string
  cloned: boolean
}

type ContestSubjectReferenceInput = {
  id?: string
  slug?: string
}

type ResolveContestSubjectsResponse = {
  items: Array<{
    id: string
    name: string
    slug: string
    career_id: string | null
  }>
  selected_ids: string[]
  unresolved_refs: ContestSubjectReferenceInput[]
}

const SUBJECTS_JSON_EXAMPLE = `[
  {
    "id": "3e2c37b3-ebc7-4e0a-97e9-ea8bf94ebf79"
  },
  {
    "slug": "vocabulario-em-contexto-ingles"
  }
]`

const optionalSubjectRefString = z.preprocess(emptyToUndefined, z.string().min(1).optional())

const subjectReferenceJsonSchema = z
  .object({
    id: optionalSubjectRefString,
    slug: optionalSubjectRefString,
  })
  .refine((value) => Boolean(value.id || value.slug), {
    message: "Cada item deve ter id ou slug.",
  })

const subjectReferenceJsonPayloadSchema = z.union([
  z.object({
    subjects: z.array(subjectReferenceJsonSchema).min(1),
  }),
  z.array(subjectReferenceJsonSchema).min(1),
  subjectReferenceJsonSchema,
])

const toSubjectReferenceItems = (payload: z.infer<typeof subjectReferenceJsonPayloadSchema>) => {
  if (Array.isArray(payload)) return payload
  if ("subjects" in payload) return payload.subjects
  return [payload]
}

const optionalImportSalary = z.preprocess(
  (value) => {
    if (typeof value === "number") return value
    return parseBrlInputValue(value)
  },
  z.number().min(0).optional(),
)

const optionalImportSteps = z.preprocess(
  (value) => {
    if (Array.isArray(value)) {
      const steps = value
        .map((step) => (typeof step === "string" ? step.trim() : ""))
        .filter(Boolean)
      return steps.length ? steps.join(", ") : undefined
    }
    return value
  },
  optionalTrimmedString,
)

const contestImportItemSchema = z.object({
  title: requiredTrimmedString,
  image_url: optionalUrl,
  is_featured: z.boolean().optional(),
  is_ai_generated: z.boolean().optional(),
  status: z.enum(["planned", "open", "closed"]),
  status_label: optionalTrimmedString,
  career_id: requiredUuid,
  area: optionalTrimmedString,
  level: optionalTrimmedString,
  scope: optionalTrimmedString,
  exam_board_id: requiredExamBoardUuid,
  subject_ids: z.array(z.string().uuid("Matéria inválida.")).min(1, "Selecione ao menos uma matéria."),
  salary_min: optionalImportSalary,
  vacancies: optionalInt,
  exam_date: optionalDatePast,
  registration_end: optionalDatePast,
  steps: optionalImportSteps,
  edital_url: optionalUrl,
  rectification_url: optionalUrl,
  final_result_url: optionalUrl,
})

const contestImportPayloadSchema = z.union([
  z.object({
    meta: z
      .object({
        name: z.string().min(1).optional(),
        version: z.string().min(1).optional(),
        updatedAt: z.string().min(1).optional(),
      })
      .optional(),
    contests: z.array(contestImportItemSchema).min(1),
  }),
  z.array(contestImportItemSchema).min(1),
  contestImportItemSchema,
])

const toContestImportItems = (payload: z.infer<typeof contestImportPayloadSchema>) => {
  if (Array.isArray(payload)) return payload
  if ("contests" in payload) return payload.contests
  return [payload]
}

const normalizeZodIssuePath = (path: Array<string | number>) => {
  if (!path.length) return "payload"
  return path.map((segment) => (typeof segment === "number" ? `[${segment}]` : segment)).join(".").replace(/\.\[/g, "[")
}

const formatCurrency = (value: number | null) => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "A definir"
  }
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  })
}

const formatDate = (value: string | null) => {
  if (!value) return null
  const raw = value.includes("T") ? value : `${value}T00:00:00`
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString("pt-BR")
}

const getAlertDayLabel = (daysBefore: number | null) => {
  if (daysBefore === 0) return "D-0"
  if (daysBefore === 1) return "D-1"
  if (typeof daysBefore === "number") return `${daysBefore} dias antes`
  return null
}

const normalizeDateInput = (value: string | null) => {
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  return trimmed.includes("T") ? trimmed.slice(0, 10) : trimmed
}

const normalizeTimeInput = (value: string | null) => {
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  const normalized = trimmed.includes("T") ? trimmed.slice(11, 16) : trimmed
  return normalized.length >= 5 ? normalized.slice(0, 5) : ""
}

const getDaysUntil = (value: string | null) => {
  if (!value) return null
  const datePart = value.includes("T") ? value.split("T")[0] : value
  const target = new Date(`${datePart}T00:00:00Z`).getTime()
  if (Number.isNaN(target)) return null
  const now = new Date()
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const diff = Math.ceil((target - today) / (24 * 60 * 60 * 1000))
  return diff < 0 ? 0 : diff
}

const getStatusCategory = (status: ContestStatus): ContestStatusCategory => {
  if (status === "open") return "running"
  if (status === "planned") return "upcoming"
  return "closed"
}

const getStatusLabel = (contest: ContestApi) => {
  if (contest.status_label && contest.status_label.trim()) return contest.status_label
  if (contest.status === "open") return "Inscrições abertas"
  if (contest.status === "planned") return "Edital previsto"
  return "Concluído"
}

const useDebouncedValue = <T,>(value: T, delayMs: number) => {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(handle)
  }, [value, delayMs])
  return debounced
}

const getContestTimestamp = (value: string | null) => {
  if (!value) return null
  const normalized = value.includes("T") ? value : `${value}T00:00:00`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return null
  return date.getTime()
}

const sortContests = (contests: ContestApi[], order: SortOption) => {
  const list = [...contests]
  if (order === "az") {
    return list.sort((a, b) => a.title.localeCompare(b.title))
  }
  if (order === "updated") {
    return list.sort((a, b) => {
      const aTime = getContestTimestamp(a.updated_at ?? a.created_at) ?? 0
      const bTime = getContestTimestamp(b.updated_at ?? b.created_at) ?? 0
      return bTime - aTime
    })
  }
  return list.sort((a, b) => {
    const aTime = getContestTimestamp(a.exam_date ?? a.registration_end) ?? Number.MAX_SAFE_INTEGER
    const bTime = getContestTimestamp(b.exam_date ?? b.registration_end) ?? Number.MAX_SAFE_INTEGER
    return aTime - bTime
  })
}

export function ConcursosView() {
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  useEffect(() => {
    setIsHydrated(true)
    const session = getStoredSession()
    const sessionToken = isSessionValid(session) ? session?.accessToken ?? null : null
    setToken(sessionToken)
    setRoleId(sessionToken ? getJwtRoleId(sessionToken) : null)
  }, [])

  if (!isHydrated) {
    return (
      <main className="w-full px-6 py-8">
        <Card className="border-0 shadow-md bg-surface overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <CardContent className="p-6">
            <div className="text-ui font-semibold text-text">Carregando concursos...</div>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (!token) {
    return (
      <main className="w-full px-6 py-8">
        <Card className="border-0 shadow-md bg-surface overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <CardContent className="p-6">
            <div className="flex items-center gap-2 text-ui font-semibold text-text">
              <Heart className="h-4 w-4 text-brand-blue" />
              Faca login para acessar o radar de concursos.
            </div>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (roleId === 5) {
    return <AdminConcursosView />
  }

  return <UserConcursosView />
}

function UserConcursosView() {
  const [alertsStorageScope, setAlertsStorageScope] = useState(() => getCurrentAlertsStorageScope())
  const [query, setQuery] = useState("")
  const [order, setOrder] = useState<SortOption>("closest")
  const [activeTab, setActiveTab] = useState<RadarTab>("open")
  const [runningContests, setRunningContests] = useState<ContestApi[]>([])
  const [upcomingContests, setUpcomingContests] = useState<ContestApi[]>([])
  const [closedContests, setClosedContests] = useState<ContestApi[]>([])
  const [favoriteContests, setFavoriteContests] = useState<ContestApi[]>([])
  const [lastUpdateAt, setLastUpdateAt] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [isLoadingRunning, setIsLoadingRunning] = useState(false)
  const [isLoadingUpcoming, setIsLoadingUpcoming] = useState(false)
  const [isLoadingClosed, setIsLoadingClosed] = useState(false)
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [alertsOpen, setAlertsOpen] = useState(false)
  const [detailsContestId, setDetailsContestId] = useState<string | null>(null)
  const [contestDetailsById, setContestDetailsById] = useState<Record<string, ContestApi>>({})
  const [isLoadingDetails, setIsLoadingDetails] = useState(false)
  const [detailsError, setDetailsError] = useState<string | null>(null)

  const debouncedQuery = useDebouncedValue(query, 400)

  const PAGE_SIZE = 12
  const [pageRunning, setPageRunning] = useState(1)
  const [pageUpcoming, setPageUpcoming] = useState(1)
  const [pageClosed, setPageClosed] = useState(1)
  const [pageFavorites, setPageFavorites] = useState(1)
  const [paginationRunning, setPaginationRunning] = useState<ContestListResponse["pagination"] | null>(null)
  const [paginationUpcoming, setPaginationUpcoming] = useState<ContestListResponse["pagination"] | null>(null)
  const [paginationClosed, setPaginationClosed] = useState<ContestListResponse["pagination"] | null>(null)
  const [paginationFavorites, setPaginationFavorites] = useState<ContestListResponse["pagination"] | null>(null)
  const [favoritesRefreshKey, setFavoritesRefreshKey] = useState(0)
  const [loadedFilters, setLoadedFilters] = useState<Partial<Record<RadarTab, string>>>({})
  const [alertLoadingById, setAlertLoadingById] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const syncAlertsStorageScope = () => {
      setAlertsStorageScope(getCurrentAlertsStorageScope())
    }

    window.addEventListener(AUTH_EVENT, syncAlertsStorageScope as EventListener)
    window.addEventListener("storage", syncAlertsStorageScope)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncAlertsStorageScope as EventListener)
      window.removeEventListener("storage", syncAlertsStorageScope)
    }
  }, [])

  useEffect(() => {
    const cached = window.sessionStorage.getItem(getAlertsFeedStorageKey(alertsStorageScope))
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as NotificationItem[]
        if (Array.isArray(parsed)) {
          setNotifications(parsed)
        }
      } catch {
        // ignore invalid cache
      }
    } else {
      setNotifications([])
    }

    const handleAlertsFeed = (event: Event) => {
      const detail = (event as CustomEvent<{ notifications?: NotificationItem[]; scope?: string }>).detail
      if (detail?.scope && detail.scope !== alertsStorageScope) return
      setNotifications(Array.isArray(detail?.notifications) ? detail.notifications : [])
    }
    window.addEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    return () => {
      window.removeEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    }
  }, [alertsStorageScope])

  useEffect(() => {
    setPageRunning(1)
    setPageUpcoming(1)
    setPageClosed(1)
    setPageFavorites(1)
    setRunningContests([])
    setUpcomingContests([])
    setClosedContests([])
    setFavoriteContests([])
    setPaginationRunning(null)
    setPaginationUpcoming(null)
    setPaginationClosed(null)
    setPaginationFavorites(null)
    setError(null)
  }, [debouncedQuery])

  const allContests = useMemo(
    () => [...runningContests, ...upcomingContests, ...closedContests, ...favoriteContests],
    [runningContests, upcomingContests, closedContests, favoriteContests],
  )

  const mergeLastUpdateAt = (nextValue: string | null) => {
    if (!nextValue) return
    setLastUpdateAt((prev) => {
      if (!prev) return nextValue
      return new Date(nextValue) > new Date(prev) ? nextValue : prev
    })
  }

  useEffect(() => {
    if (activeTab !== "open") return
    let isMounted = true
    const filtersKey = `${debouncedQuery}`
    const loadContests = async () => {
      setIsLoadingRunning(true)

      const params = new URLSearchParams()
      params.set("page_size", String(PAGE_SIZE))
      params.set("page", String(pageRunning))
      params.set("view", "summary")
      params.set("is_ai_generated", "false")
      // Quando o cliente está buscando, não devemos limitar por status (abertos/previstos/encerrados).
      // A busca precisa varrer todos os concursos.
      if (!debouncedQuery) params.set("status", "open")

      if (debouncedQuery) params.set("q", debouncedQuery)

      try {
        const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
        if (!isMounted) return
        setRunningContests(response.data)
        setPaginationRunning(response.pagination)
        mergeLastUpdateAt(response.last_update_at)
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : "Falha ao carregar concursos.")
      } finally {
        if (isMounted) {
          setIsLoadingRunning(false)
          setLoadedFilters((prev) => ({ ...prev, open: filtersKey }))
        }
      }
    }

    void loadContests()
    return () => {
      isMounted = false
    }
  }, [activeTab, debouncedQuery, pageRunning])

  useEffect(() => {
    if (activeTab !== "planned") return
    let isMounted = true
    const filtersKey = `${debouncedQuery}`
    const loadContests = async () => {
      setIsLoadingUpcoming(true)

      const params = new URLSearchParams()
      params.set("page_size", String(PAGE_SIZE))
      params.set("page", String(pageUpcoming))
      params.set("view", "summary")
      params.set("is_ai_generated", "false")
      // Quando o cliente está buscando, não devemos limitar por status (abertos/previstos/encerrados).
      // A busca precisa varrer todos os concursos.
      if (!debouncedQuery) params.set("status", "planned")

      if (debouncedQuery) params.set("q", debouncedQuery)

      try {
        const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
        if (!isMounted) return
        setUpcomingContests(response.data)
        setPaginationUpcoming(response.pagination)
        mergeLastUpdateAt(response.last_update_at)
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : "Falha ao carregar concursos.")
      } finally {
        if (isMounted) {
          setIsLoadingUpcoming(false)
          setLoadedFilters((prev) => ({ ...prev, planned: filtersKey }))
        }
      }
    }

    void loadContests()
    return () => {
      isMounted = false
    }
  }, [activeTab, debouncedQuery, pageUpcoming])

  useEffect(() => {
    if (activeTab !== "closed") return
    let isMounted = true
    const filtersKey = `${debouncedQuery}`
    const loadContests = async () => {
      setIsLoadingClosed(true)

      const params = new URLSearchParams()
      params.set("page_size", String(PAGE_SIZE))
      params.set("page", String(pageClosed))
      params.set("view", "summary")
      params.set("is_ai_generated", "false")
      // Quando o cliente está buscando, não devemos limitar por status (abertos/previstos/encerrados).
      // A busca precisa varrer todos os concursos.
      if (!debouncedQuery) params.set("status", "closed")

      if (debouncedQuery) params.set("q", debouncedQuery)

      try {
        const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
        if (!isMounted) return
        setClosedContests(response.data)
        setPaginationClosed(response.pagination)
        mergeLastUpdateAt(response.last_update_at)
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : "Falha ao carregar concursos.")
      } finally {
        if (isMounted) {
          setIsLoadingClosed(false)
          setLoadedFilters((prev) => ({ ...prev, closed: filtersKey }))
        }
      }
    }

    void loadContests()
    return () => {
      isMounted = false
    }
  }, [activeTab, debouncedQuery, pageClosed])

  useEffect(() => {
    if (activeTab !== "favorites") return
    let isMounted = true
    const favoritesKey = `${debouncedQuery}|${favoritesRefreshKey}`
    const loadFavorites = async () => {
      setIsLoadingFavorites(true)

      const params = new URLSearchParams()
      params.set("page_size", String(PAGE_SIZE))
      params.set("page", String(pageFavorites))
      params.set("view", "summary")
      params.set("is_ai_generated", "false")
      params.set("favorites_only", "true")

      if (debouncedQuery) params.set("q", debouncedQuery)

      try {
        const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
        if (!isMounted) return
        setFavoriteContests(response.data)
        setPaginationFavorites(response.pagination)
        mergeLastUpdateAt(response.last_update_at)
      } catch (err) {
        if (!isMounted) return
        setError(err instanceof Error ? err.message : "Falha ao carregar favoritos.")
      } finally {
        if (isMounted) {
          setIsLoadingFavorites(false)
          setLoadedFilters((prev) => ({ ...prev, favorites: favoritesKey }))
        }
      }
    }

    void loadFavorites()
    return () => {
      isMounted = false
    }
  }, [activeTab, debouncedQuery, pageFavorites, favoritesRefreshKey])


  const counts = useMemo(
    () => ({
      open: paginationRunning?.total ?? 0,
      planned: paginationUpcoming?.total ?? 0,
      closed: paginationClosed?.total ?? 0,
      favorites: paginationFavorites?.total ?? 0,
    }),
    [paginationRunning, paginationUpcoming, paginationClosed, paginationFavorites],
  )

  const updateContestLists = (contestId: string, updater: (contest: ContestApi) => ContestApi | null) => {
    const applyUpdate = (list: ContestApi[]) =>
      list.flatMap((item) => {
        if (item.id !== contestId) return [item]
        const updated = updater(item)
        return updated ? [updated] : []
      })
    setRunningContests((prev) => applyUpdate(prev))
    setUpcomingContests((prev) => applyUpdate(prev))
    setClosedContests((prev) => applyUpdate(prev))
    setFavoriteContests((prev) => applyUpdate(prev))
    setContestDetailsById((prev) => {
      const current = prev[contestId]
      if (!current) return prev
      const updated = updater(current)
      if (!updated) {
        const next = { ...prev }
        delete next[contestId]
        return next
      }
      return { ...prev, [contestId]: updated }
    })
  }

  const setAlertLoading = (contestId: string, isLoading: boolean) => {
    setAlertLoadingById((prev) => {
      if (Boolean(prev[contestId]) === isLoading) return prev
      const next = { ...prev }
      if (isLoading) {
        next[contestId] = true
      } else {
        delete next[contestId]
      }
      return next
    })
  }

  const toggleFavorite = async (contest: ContestApi) => {
    setError(null)
    const wasFavorite = contest.is_favorite
    const nextFavorite = !wasFavorite
    const detailsSnapshot = contestDetailsById[contest.id] ?? null
    const snapshot = {
      running: runningContests,
      upcoming: upcomingContests,
      closed: closedContests,
      favorites: favoriteContests,
    }

    updateContestLists(contest.id, (item) => ({ ...item, is_favorite: nextFavorite }))
    if (nextFavorite) {
      setFavoriteContests((prev) =>
        prev.some((item) => item.id === contest.id) ? prev : [{ ...contest, is_favorite: true }, ...prev],
      )
    } else {
      setFavoriteContests((prev) => prev.filter((item) => item.id !== contest.id))
    }

    try {
      if (wasFavorite) {
        await apiFetch(`/contests/${contest.id}/favorite`, { method: "DELETE" })
      } else {
        await apiFetch(`/contests/${contest.id}/favorite`, { method: "POST" })
      }
      setFavoritesRefreshKey((prev) => prev + 1)
    } catch (err) {
      setRunningContests(snapshot.running)
      setUpcomingContests(snapshot.upcoming)
      setClosedContests(snapshot.closed)
      setFavoriteContests(snapshot.favorites)
      setContestDetailsById((prev) => {
        if (!detailsSnapshot) {
          if (!prev[contest.id]) return prev
          const next = { ...prev }
          delete next[contest.id]
          return next
        }
        return { ...prev, [contest.id]: detailsSnapshot }
      })
      setError(err instanceof Error ? err.message : "Falha ao favoritar.")
    }
  }

  const createAlert = async (contest: ContestApi) => {
    setError(null)
    try {
      setAlertLoading(contest.id, true)
      const response = await apiFetch<{
        kind: string
        days_before: number | null
        days_until_event: number
      }>(`/contests/${contest.id}/alerts`, {
        method: "POST",
        body: JSON.stringify({}),
      })
      updateContestLists(contest.id, (item) => ({
        ...item,
        alert: { kind: response.kind, days_before: response.days_before },
      }))
      toast.success(`Alerta ativado para ${contest.title}. Voce recebera lembretes em D-1 e D-0.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao criar alerta.")
    } finally {
      setAlertLoading(contest.id, false)
    }
  }

  const removeAlert = async (contest: ContestApi) => {
    if (!contest.alert) return
    setError(null)
    const params = new URLSearchParams()
    params.set("kind", contest.alert.kind)
    if (contest.alert.days_before !== null) {
      params.set("days_before", String(contest.alert.days_before))
    }

    try {
      setAlertLoading(contest.id, true)
      await apiFetch(`/contests/${contest.id}/alerts?${params.toString()}`, { method: "DELETE" })
      updateContestLists(contest.id, (item) => ({ ...item, alert: null }))
      toast.success(`Alerta removido de ${contest.title}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao remover alerta.")
    } finally {
      setAlertLoading(contest.id, false)
    }
  }

  const alertedContests = useMemo(() => {
    const map = new Map<string, ContestApi>()
    allContests.forEach((contest) => {
      if (contest.alert) map.set(contest.id, contest)
    })
    return Array.from(map.values())
  }, [allContests])

  useEffect(() => {
    if (!detailsContestId) {
      setDetailsError(null)
      setIsLoadingDetails(false)
      return
    }
    if (contestDetailsById[detailsContestId]) {
      setDetailsError(null)
      setIsLoadingDetails(false)
      return
    }

    let cancelled = false
    setIsLoadingDetails(true)
    setDetailsError(null)

    const loadDetails = async () => {
      try {
        const response = await apiFetch<ContestApi>(`/contests/${encodeURIComponent(detailsContestId)}`)
        if (cancelled) return
        setContestDetailsById((prev) => ({ ...prev, [detailsContestId]: response }))
      } catch (err) {
        if (cancelled) return
        setDetailsError(err instanceof Error ? err.message : "Falha ao carregar detalhes do concurso.")
      } finally {
        if (!cancelled) setIsLoadingDetails(false)
      }
    }

    void loadDetails()
    return () => {
      cancelled = true
    }
  }, [detailsContestId, contestDetailsById])

  useEffect(() => {
    const handleOpen = () => setAlertsOpen(true)
    window.addEventListener(ALERTS_OPEN_EVENT, handleOpen as EventListener)
    const alertsOpenKey = getAlertsOpenStorageKey(alertsStorageScope)
    const storedOpen = window.sessionStorage.getItem(alertsOpenKey)
    if (storedOpen === "1") {
      window.sessionStorage.removeItem(alertsOpenKey)
      setAlertsOpen(true)
    }
    return () => {
      window.removeEventListener(ALERTS_OPEN_EVENT, handleOpen as EventListener)
    }
  }, [alertsStorageScope])

  const updatedAtLabel = useMemo(() => {
    if (!lastUpdateAt) return "Sem atualizações"
    const date = new Date(lastUpdateAt)
    return date.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
  }, [lastUpdateAt])

  const activeConfig =
    activeTab === "open"
      ? {
          title: "Abertos",
          description: "Inscrições abertas ou em fase de provas.",
          emptyTitle: "Sem concursos abertos",
          emptyDescription: "Tente ajustar seus filtros ou volte mais tarde.",
          emptyIcon: <Zap className="h-5 w-5" />,
          list: runningContests,
          pagination: paginationRunning,
          page: pageRunning,
          setPage: setPageRunning,
          isLoading: isLoadingRunning,
        }
      : activeTab === "planned"
        ? {
            title: "Previstos",
            description: "Concursos em planejamento ou aguardando edital.",
            emptyTitle: "Sem concursos previstos",
            emptyDescription: "Nenhum concurso previsto para este filtro.",
            emptyIcon: <CalendarClock className="h-5 w-5" />,
            list: upcomingContests,
            pagination: paginationUpcoming,
            page: pageUpcoming,
            setPage: setPageUpcoming,
            isLoading: isLoadingUpcoming,
          }
        : activeTab === "closed"
          ? {
              title: "Encerrados",
              description: "Editais encerrados para consulta rápida.",
              emptyTitle: "Sem concursos encerrados",
              emptyDescription: "Nenhum concurso encerrado no momento.",
              emptyIcon: <Archive className="h-5 w-5" />,
              list: closedContests,
              pagination: paginationClosed,
              page: pageClosed,
              setPage: setPageClosed,
              isLoading: isLoadingClosed,
            }
          : {
              title: "Favoritos",
              description: "Seus concursos favoritos em um unico lugar.",
              emptyTitle: "Sem favoritos",
              emptyDescription: "Favorite concursos para aparecerem aqui.",
              emptyIcon: <Star className="h-5 w-5" />,
              list: favoriteContests,
              pagination: paginationFavorites,
              page: pageFavorites,
              setPage: setPageFavorites,
              isLoading: isLoadingFavorites,
            }

  const sortedContests = useMemo(() => sortContests(activeConfig.list, order), [activeConfig.list, order])
  const selectedContest = useMemo(() => {
    if (!detailsContestId) return null
    return contestDetailsById[detailsContestId] ?? null
  }, [contestDetailsById, detailsContestId])
  const filtersKey = `${debouncedQuery}`
  const favoritesKey = `${filtersKey}|${favoritesRefreshKey}`
  const activeFiltersKey = activeTab === "favorites" ? favoritesKey : filtersKey
  const contestCount = activeConfig.pagination?.total ?? activeConfig.list.length
  const contestCountLabel = contestCount === 1 ? "1 concurso" : `${contestCount} concursos`
  const isActiveLoading = activeConfig.isLoading || loadedFilters[activeTab] !== activeFiltersKey

  return (
    <main className="w-full px-2 py-4 md:px-6 md:py-8">
      <section className="space-y-4 md:space-y-6">
        <div>
          <span className="sr-only">Atualizado em {updatedAtLabel}</span>
        </div>

        <div className="sticky top-[calc(var(--app-header-height)+8px)] z-30 w-screen -ml-[calc(50vw-50%)] px-2 md:static md:top-auto md:w-auto md:ml-0 md:px-0">
          <Card className="overflow-hidden border border-border bg-[color:var(--ds-surface)]/95 shadow-sm backdrop-blur-md">
            <CardContent className="space-y-3 p-2.5 md:space-y-4 md:p-6">
              <div className="grid grid-cols-[minmax(0,1fr)_40px] gap-2 md:grid-cols-[minmax(0,1fr)_minmax(220px,360px)] md:gap-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="contestSearch"
                    type="search"
                    placeholder="Órgão, banca, área..."
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="h-9 rounded-xl border-border bg-[color:var(--ds-surface-2)] pl-9 focus:border-brand-blue/50 focus:ring-brand-blue/20 md:h-11 md:rounded-md md:border-border md:bg-[color:var(--ds-surface-2)]"
                  />
                </div>
                <div className="md:hidden">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Filtrar ordenação"
                        className="inline-flex h-9 w-10 items-center justify-center rounded-xl border border-border bg-[color:var(--ds-surface-2)] text-muted transition hover:text-text hover:border-border"
                      >
                        <Filter className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[180px]">
                      <DropdownMenuItem
                        onSelect={() => setOrder("closest")}
                        className={cn(order === "closest" ? "font-semibold text-text bg-[color:var(--ds-surface-2)]" : "")}
                      >
                        Mais próximos
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setOrder("updated")}
                        className={cn(order === "updated" ? "font-semibold text-text bg-[color:var(--ds-surface-2)]" : "")}
                      >
                        Atualizados
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setOrder("az")}
                        className={cn(order === "az" ? "font-semibold text-text bg-[color:var(--ds-surface-2)]" : "")}
                      >
                        A-Z
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="hidden md:block">
                  <Label htmlFor="contestOrder" className="sr-only">Ordenar</Label>
                  <Select value={order} onValueChange={(value) => setOrder(value as SortOption)}>
                    <SelectTrigger id="contestOrder" className="h-11 cursor-pointer rounded-md border-border bg-[color:var(--ds-surface-2)] px-3 focus:border-brand-blue/50 focus:ring-brand-blue/20">
                      <SelectValue placeholder="Mais próximos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="closest">Mais próximos</SelectItem>
                      <SelectItem value="updated">Atualizados</SelectItem>
                      <SelectItem value="az">A-Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <RadarTabs value={activeTab} onChange={setActiveTab} counts={counts} />

              {error ? (
                <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                  {error}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <CardContent className="p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-ui font-semibold text-text">{activeConfig.title}</div>
                <p className="text-small text-muted">{activeConfig.description}</p>
              </div>
              {contestCount > 0 ? (
                <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
                  {contestCountLabel}
                </Badge>
              ) : null}
            </div>

            <div className="relative mt-4">
              {isActiveLoading ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <ContestSkeletonCard key={`contest-skeleton-${index}`} />
                  ))}
                </div>
              ) : sortedContests.length ? (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sortedContests.map((contest) => (
                    <ContestSummaryCard
                      key={contest.id}
                      contest={contest}
                      isAlertLoading={Boolean(alertLoadingById[contest.id])}
                      onToggleFavorite={() => toggleFavorite(contest)}
                      onToggleAlert={() => (contest.alert ? removeAlert(contest) : createAlert(contest))}
                    />
                  ))}
                </div>
              ) : (
                <EmptyPanel
                  title={activeConfig.emptyTitle}
                  description={activeConfig.emptyDescription}
                  icon={activeConfig.emptyIcon}
                />
              )}
            </div>

              {sortedContests.length ? (
                <PaginationFooter
                  page={activeConfig.page}
                  pagination={activeConfig.pagination}
                  setPage={activeConfig.setPage}
                  isLoading={activeConfig.isLoading}
                />
              ) : null}
          </CardContent>
        </Card>
      </section>

      <AlertsPanel
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        alerts={alertedContests}
        notifications={notifications}
        onRemoveAlert={removeAlert}
        onOpenContest={(contestId) => {
          setDetailsContestId(contestId)
          setAlertsOpen(false)
        }}
      />

      <SideDrawer open={Boolean(detailsContestId)} onClose={() => setDetailsContestId(null)} title="Detalhes do concurso">
        {isLoadingDetails ? (
          <div className="text-small text-muted">Carregando detalhes do concurso...</div>
        ) : detailsError ? (
          <EmptyPanel title="Falha ao carregar detalhes" description={detailsError} icon={<AlertTriangle className="h-5 w-5" />} />
        ) : selectedContest ? (
          <ContestDetails
            contest={selectedContest}
            isAlertLoading={Boolean(alertLoadingById[selectedContest.id])}
            onToggleFavorite={() => toggleFavorite(selectedContest)}
            onToggleAlert={() => (selectedContest.alert ? removeAlert(selectedContest) : createAlert(selectedContest))}
          />
        ) : (
          <EmptyPanel title="Concurso não encontrado" description="Não foi possível carregar os detalhes." />
        )}
      </SideDrawer>

    </main>
  )
}

function AdminConcursosView() {
  const [query, setQuery] = useState("")
  const debouncedQuery = useDebouncedValue(query, 350)
  const [contests, setContests] = useState<ContestApi[]>([])
  const [examBoards, setExamBoards] = useState<Array<{ id: string; name: string }>>([])
  const [careers, setCareers] = useState<Array<{ id: string; name: string; slug: string }>>([])
  const [subjects, setSubjects] = useState<Array<{ id: string; name: string; slug: string }>>([])
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [subjectQuery, setSubjectQuery] = useState("")
  const [subjectPage, setSubjectPage] = useState(1)
  const [subjectInputMode, setSubjectInputMode] = useState<"table" | "json">("table")
  const [subjectsRawJson, setSubjectsRawJson] = useState("")
  const [subjectJsonError, setSubjectJsonError] = useState<string | null>(null)
  const [subjectJsonSuccess, setSubjectJsonSuccess] = useState<string | null>(null)
  const [isResolvingSubjectJson, setIsResolvingSubjectJson] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<ContestListResponse["pagination"] | null>(null)
  const [featuredFilter, setFeaturedFilter] = useState<"all" | "featured" | "regular">("all")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const titleInputRef = useRef<HTMLInputElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const [imageUploading, setImageUploading] = useState(false)
  const [imageTouched, setImageTouched] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [activeFormTab, setActiveFormTab] = useState<"manual" | "json">("manual")
  const [rawJson, setRawJson] = useState("")
  const [isCopyingExample, setIsCopyingExample] = useState(false)
  const [copiedExample, setCopiedExample] = useState(false)
  const [jsonSubmitting, setJsonSubmitting] = useState(false)
  const [jsonSubmitError, setJsonSubmitError] = useState<string | null>(null)
  const [jsonSubmitResult, setJsonSubmitResult] = useState<ContestImportResult | null>(null)

  const PAGE_SIZE = 5
  const SUBJECT_PAGE_SIZE = 5

  const canPrevPage = page > 1
  const canNextPage = pagination ? page < pagination.total_pages : false

  const [form, setForm] = useState({
    id: "",
    title: "",
    image_url: "",
    is_featured: false,
    is_ai_generated: false,
    status: "planned" as ContestStatus,
    status_label: "",
    career_id: "",
    area: "",
    level: "",
    scope: "",
    exam_board_id: "",
    subject_ids: [] as string[],
    salary_min: "",
    vacancies: "",
    exam_date: "",
    registration_end: "",
    steps: "",
    edital_url: "",
    rectification_url: "",
    final_result_url: "",
  })

  const createEmptyCloneForm = () => ({
    title: "",
    image_url: "",
    is_featured: false,
    is_ai_generated: false,
    status: "planned" as ContestStatus,
    status_label: "",
    career_id: "",
    area: "",
    level: "",
    scope: "",
    exam_board_id: "",
    subject_ids: [] as string[],
    salary_min: "",
    vacancies: "",
    exam_date: "",
    exam_time: "",
    registration_end: "",
    steps: "",
    edital_url: "",
    rectification_url: "",
    final_result_url: "",
    exam_location_address: "",
    exam_location_zip: "",
    exam_location_street: "",
    exam_location_number: "",
    exam_location_complement: "",
    exam_location_city: "",
    exam_location_state: "",
    exam_location_url: "",
  })

  const [cloneModeModalOpen, setCloneModeModalOpen] = useState(false)
  const [cloneEditorModalOpen, setCloneEditorModalOpen] = useState(false)
  const [cloneSourceContestId, setCloneSourceContestId] = useState<string | null>(null)
  const [cloneForm, setCloneForm] = useState(createEmptyCloneForm)
  const [cloneFieldErrors, setCloneFieldErrors] = useState<Record<string, string>>({})
  const [cloneError, setCloneError] = useState<string | null>(null)
  const [isPreparingCloneEditor, setIsPreparingCloneEditor] = useState(false)
  const [isCloningFull, setIsCloningFull] = useState(false)
  const [isCloningPartial, setIsCloningPartial] = useState(false)
  const [cloneSubjectQuery, setCloneSubjectQuery] = useState("")
  const [cloneSubjectPage, setCloneSubjectPage] = useState(1)

  const loadCatalogs = async () => {
    try {
      const response = await apiFetch<{
        exam_boards: Array<{ id: string; name: string }>
        careers: Array<{ id: string; name: string; slug: string }>
      }>(`/admin/catalogs`)
      setExamBoards(response.exam_boards ?? [])
      setCareers(response.careers ?? [])
    } catch {
      // ignore, we can still type a new board name
    }
  }

  const loadSubjects = async (careerId?: string) => {
    setIsLoadingSubjects(true)
    setSubjectsError(null)
    try {
      const query = careerId ? `?career_id=${encodeURIComponent(careerId)}` : ""
      const response = await apiFetch<{
        subjects?: Array<{ id: string; name: string; slug: string; career_id: string }>
      }>(`/admin/catalogs${query}`)
      setSubjects(response.subjects ?? [])
    } catch (error) {
      setSubjects([])
      setSubjectsError(error instanceof Error ? error.message : "Falha ao carregar matérias.")
    } finally {
      setIsLoadingSubjects(false)
    }
  }

  const loadContests = async () => {
    setIsLoading(true)
    setError(null)
    const params = new URLSearchParams()
    params.set("page_size", String(PAGE_SIZE))
    params.set("page", String(page))
    if (debouncedQuery) params.set("q", debouncedQuery)
    if (featuredFilter === "featured") params.set("featured", "true")
    if (featuredFilter === "regular") params.set("featured", "false")

    try {
      const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
      setContests(response.data)
      setPagination(response.pagination)
      if (response.pagination.total_pages > 0 && page > response.pagination.total_pages) {
        setPage(response.pagination.total_pages)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar concursos.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadCatalogs()
  }, [])

  useEffect(() => {
    setSubjectQuery("")
    setSubjectJsonError(null)
    setSubjectJsonSuccess(null)
    void loadSubjects(form.career_id)
  }, [form.career_id])

  useEffect(() => {
    if (!cloneEditorModalOpen) return
    void loadSubjects(cloneForm.career_id)
  }, [cloneEditorModalOpen, cloneForm.career_id])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, featuredFilter])

  useEffect(() => {
    void loadContests()
  }, [debouncedQuery, featuredFilter, page])

  const resetForm = () => {
    setForm({
      id: "",
      title: "",
      image_url: "",
      is_featured: false,
      is_ai_generated: false,
      status: "planned",
      status_label: "",
      career_id: "",
      area: "",
      level: "",
      scope: "",
      exam_board_id: "",
      subject_ids: [],
      salary_min: "",
      vacancies: "",
      exam_date: "",
      registration_end: "",
      steps: "",
      edital_url: "",
      rectification_url: "",
      final_result_url: "",
    })
    setFieldErrors({})
    setSubmitError(null)
    setSubmitSuccess(null)
    setImageTouched(false)
    setImageUploading(false)
    setImageError(null)
    setSubjectInputMode("table")
    setSubjectsRawJson("")
    setSubjectJsonError(null)
    setSubjectJsonSuccess(null)
    setIsResolvingSubjectJson(false)
    if (imageInputRef.current) {
      imageInputRef.current.value = ""
    }
  }

  const handleEdit = (contest: ContestApi) => {
    setActiveFormTab("manual")
    setForm({
      id: contest.id,
      title: contest.title ?? "",
      image_url: contest.image_url ?? "",
      is_featured: contest.is_featured ?? false,
      is_ai_generated: contest.is_ai_generated ?? false,
      status: contest.status,
      status_label: contest.status_label ?? "",
      career_id: contest.career_id ?? "",
      area: contest.area ?? "",
      level: contest.level ?? "",
      scope: contest.scope ?? "",
      exam_board_id: contest.exam_board_id ?? "",
      subject_ids: contest.subject_ids ?? [],
      salary_min:
        contest.salary_min !== null
          ? brlFormatter.format(contest.salary_min)
          : contest.salary_max !== null
            ? brlFormatter.format(contest.salary_max)
            : "",
      vacancies: contest.vacancies !== null ? String(contest.vacancies) : "",
      exam_date: normalizeDateInput(contest.exam_date),
      registration_end: normalizeDateInput(contest.registration_end),
      steps: contest.steps?.join(", ") ?? "",
      edital_url: contest.edital_url ?? "",
      rectification_url: contest.rectification_url ?? "",
      final_result_url: contest.final_result_url ?? "",
    })
    setFieldErrors({})
    setImageTouched(false)
    setImageUploading(false)
    setImageError(null)
  }

  const buildCloneFormFromContest = (contest: ContestApi) => {
    return {
      title: `${contest.title ?? "Novo concurso"} (Copia)`,
      image_url: contest.image_url ?? "",
      is_featured: contest.is_featured ?? false,
      is_ai_generated: contest.is_ai_generated ?? false,
      status: contest.status,
      status_label: contest.status_label ?? "",
      career_id: contest.career_id ?? "",
      area: contest.area ?? "",
      level: contest.level ?? "",
      scope: contest.scope ?? "",
      exam_board_id: contest.exam_board_id ?? "",
      subject_ids: contest.subject_ids ?? [],
      salary_min:
        contest.salary_min !== null
          ? brlFormatter.format(contest.salary_min)
          : contest.salary_max !== null
            ? brlFormatter.format(contest.salary_max)
            : "",
      vacancies: contest.vacancies !== null ? String(contest.vacancies) : "",
      exam_date: normalizeDateInput(contest.exam_date),
      exam_time: normalizeTimeInput(contest.exam_time),
      registration_end: normalizeDateInput(contest.registration_end),
      steps: contest.steps?.join(", ") ?? "",
      edital_url: contest.edital_url ?? "",
      rectification_url: contest.rectification_url ?? "",
      final_result_url: contest.final_result_url ?? "",
      exam_location_address: contest.exam_location_address ?? "",
      exam_location_zip: contest.exam_location_zip ?? "",
      exam_location_street: contest.exam_location_street ?? "",
      exam_location_number: contest.exam_location_number ?? "",
      exam_location_complement: contest.exam_location_complement ?? "",
      exam_location_city: contest.exam_location_city ?? "",
      exam_location_state: contest.exam_location_state ?? "",
      exam_location_url: contest.exam_location_url ?? "",
    }
  }

  const closeCloneModals = () => {
    setCloneModeModalOpen(false)
    setCloneEditorModalOpen(false)
    setCloneSourceContestId(null)
    setCloneFieldErrors({})
    setCloneError(null)
    setCloneSubjectQuery("")
    setCloneSubjectPage(1)
    setCloneForm(createEmptyCloneForm())
    void loadSubjects(form.career_id)
  }

  const focusEditForm = () => {
    titleInputRef.current?.focus()
  }

  const parseSteps = (raw: string) => {
    const steps = raw
      .split(/[\n,]+/)
      .map((value) => value.trim())
      .filter(Boolean)
    return steps.length ? steps : undefined
  }

  const buildContestPayload = (
    data: z.infer<typeof adminContestSchema> | z.infer<typeof contestImportItemSchema>,
    imageUrl?: string | null,
  ) => {
    const { steps, image_url: _rawImageUrl, is_ai_generated, ...rest } = data
    return {
      ...rest,
      is_ai_generated: Boolean(is_ai_generated),
      steps: steps ? parseSteps(steps) : undefined,
      ...(imageUrl !== undefined ? { image_url: imageUrl } : {}),
      salary_max: null,
      exam_time: null,
      exam_location_address: null,
      exam_location_zip: null,
      exam_location_street: null,
      exam_location_number: null,
      exam_location_complement: null,
      exam_location_city: null,
      exam_location_state: null,
      exam_location_url: null,
    }
  }

  const buildCloneOverridesPayload = (data: z.infer<typeof cloneContestFormSchema>) => {
    return {
      title: data.title,
      image_url: typeof normalizeUrlInput(data.image_url) === "string" ? (normalizeUrlInput(data.image_url) as string) : null,
      is_featured: data.is_featured,
      is_ai_generated: data.is_ai_generated,
      status: data.status,
      status_label: data.status_label ?? null,
      career_id: data.career_id,
      area: data.area ?? null,
      level: data.level ?? null,
      scope: data.scope ?? null,
      exam_board_id: data.exam_board_id,
      subject_ids: data.subject_ids,
      salary_min: data.salary_min ?? null,
      salary_max: null,
      vacancies: data.vacancies ?? null,
      exam_date: data.exam_date ?? null,
      exam_time: data.exam_time ?? null,
      registration_end: data.registration_end ?? null,
      steps: parseSteps(data.steps ?? "") ?? [],
      edital_url: typeof normalizeUrlInput(data.edital_url) === "string" ? (normalizeUrlInput(data.edital_url) as string) : null,
      rectification_url:
        typeof normalizeUrlInput(data.rectification_url) === "string"
          ? (normalizeUrlInput(data.rectification_url) as string)
          : null,
      final_result_url:
        typeof normalizeUrlInput(data.final_result_url) === "string"
          ? (normalizeUrlInput(data.final_result_url) as string)
          : null,
      exam_location_address: data.exam_location_address ?? null,
      exam_location_zip: data.exam_location_zip ?? null,
      exam_location_street: data.exam_location_street ?? null,
      exam_location_number: data.exam_location_number ?? null,
      exam_location_complement: data.exam_location_complement ?? null,
      exam_location_city: data.exam_location_city ?? null,
      exam_location_state: data.exam_location_state ?? null,
      exam_location_url:
        typeof normalizeUrlInput(data.exam_location_url) === "string"
          ? (normalizeUrlInput(data.exam_location_url) as string)
          : null,
    }
  }

  const openCloneModeModal = () => {
    if (!form.id) return
    setCloneSourceContestId(form.id)
    setCloneError(null)
    setCloneModeModalOpen(true)
  }

  const handleCloneFull = async () => {
    if (!cloneSourceContestId) return
    setCloneError(null)
    setIsCloningFull(true)
    try {
      const result = await apiFetch<ContestCloneResponse>(`/admin/contests/${cloneSourceContestId}/clone`, {
        method: "POST",
        body: JSON.stringify({ mode: "full" as ContestCloneMode }),
      })
      setCloneModeModalOpen(false)
      setCloneSourceContestId(null)
      setSubmitSuccess(`Concurso clonado com sucesso. ID: ${result.id}`)
      toast.success("Concurso clonado com sucesso.")
      await loadContests()
    } catch (error) {
      setCloneError(error instanceof Error ? error.message : "Falha ao clonar concurso.")
    } finally {
      setIsCloningFull(false)
    }
  }

  const handleStartPartialClone = async () => {
    if (!cloneSourceContestId) return
    setCloneError(null)
    setCloneFieldErrors({})
    setIsPreparingCloneEditor(true)
    try {
      const sourceContest = await apiFetch<ContestApi>(`/contests/${cloneSourceContestId}`)
      setCloneForm(buildCloneFormFromContest(sourceContest))
      setCloneSubjectQuery("")
      setCloneSubjectPage(1)
      setCloneModeModalOpen(false)
      setCloneEditorModalOpen(true)
    } catch (error) {
      setCloneError(error instanceof Error ? error.message : "Falha ao carregar dados para clone parcial.")
    } finally {
      setIsPreparingCloneEditor(false)
    }
  }

  const handleSubmitPartialClone = async () => {
    if (!cloneSourceContestId) return
    setCloneError(null)
    setCloneFieldErrors({})

    const parsed = cloneContestFormSchema.safeParse(cloneForm)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      Object.entries(parsed.error.flatten().fieldErrors).forEach(([key, messages]) => {
        if (messages && messages.length > 0) {
          nextErrors[key] = messages[0]
        }
      })
      setCloneFieldErrors(nextErrors)
      setCloneError("Corrija os campos destacados para clonar parcialmente.")
      return
    }

    setIsCloningPartial(true)
    try {
      const overrides = buildCloneOverridesPayload(parsed.data)
      const result = await apiFetch<ContestCloneResponse>(`/admin/contests/${cloneSourceContestId}/clone`, {
        method: "POST",
        body: JSON.stringify({
          mode: "partial" as ContestCloneMode,
          overrides,
        }),
      })
      setCloneEditorModalOpen(false)
      setCloneSourceContestId(null)
      setCloneForm(createEmptyCloneForm())
      setSubmitSuccess(`Concurso clonado com sucesso. ID: ${result.id}`)
      toast.success("Concurso clonado com sucesso.")
      await loadContests()
    } catch (error) {
      setCloneError(error instanceof Error ? error.message : "Falha ao clonar concurso.")
    } finally {
      setIsCloningPartial(false)
    }
  }

  const copyJsonExample = async () => {
    setIsCopyingExample(true)
    try {
      await copyTextToClipboard(CONTEST_JSON_EXAMPLE)
      setCopiedExample(true)
      window.setTimeout(() => setCopiedExample(false), 1200)
    } catch {
      toast.error("Não foi possível copiar o exemplo.")
    } finally {
      setIsCopyingExample(false)
    }
  }

  const handleCopyContestId = async (contestId: string) => {
    try {
      await copyTextToClipboard(contestId)
      toast.success("ID do concurso copiado.")
    } catch {
      toast.error("Não foi possível copiar o ID do concurso.")
    }
  }

  const hasJson = rawJson.trim().length > 0
  const jsonValidation = useMemo(() => {
    if (!rawJson.trim()) {
      return {
        ok: false as const,
        message: "Cole o JSON para validar.",
        itemsCount: 0,
        items: [] as Array<z.infer<typeof contestImportItemSchema>>,
      }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawJson)
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : "JSON inválido.",
        itemsCount: 0,
        items: [] as Array<z.infer<typeof contestImportItemSchema>>,
      }
    }

    const result = contestImportPayloadSchema.safeParse(parsed)
    if (!result.success) {
      const first = result.error.issues[0]
      const path = first ? normalizeZodIssuePath(first.path) : "payload"
      return {
        ok: false as const,
        message: `${path}: ${first?.message ?? "JSON inválido."}`,
        itemsCount: 0,
        items: [] as Array<z.infer<typeof contestImportItemSchema>>,
      }
    }

    const items = toContestImportItems(result.data)
    return {
      ok: true as const,
      message: null,
      itemsCount: items.length,
      items,
    }
  }, [rawJson])

  const toggleSubject = (subjectId: string) => {
    setForm((prev) => {
      if (prev.subject_ids.includes(subjectId)) {
        return { ...prev, subject_ids: prev.subject_ids.filter((id) => id !== subjectId) }
      }
      return { ...prev, subject_ids: [...prev.subject_ids, subjectId] }
    })
  }

  const toggleCloneSubject = (subjectId: string) => {
    setCloneForm((prev) => {
      if (prev.subject_ids.includes(subjectId)) {
        return { ...prev, subject_ids: prev.subject_ids.filter((id) => id !== subjectId) }
      }
      return { ...prev, subject_ids: [...prev.subject_ids, subjectId] }
    })
  }

  const handleResolveSubjectJson = async () => {
    setSubjectJsonError(null)
    setSubjectJsonSuccess(null)

    if (!subjectsRawJson.trim()) {
      setSubjectJsonError("Cole um JSON com matérias para continuar.")
      return
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(subjectsRawJson)
    } catch (error) {
      setSubjectJsonError(error instanceof Error ? error.message : "JSON inválido.")
      return
    }

    const parsedRefs = subjectReferenceJsonPayloadSchema.safeParse(parsed)
    if (!parsedRefs.success) {
      const firstIssue = parsedRefs.error.issues[0]
      const path = firstIssue ? normalizeZodIssuePath(firstIssue.path) : "payload"
      setSubjectJsonError(`${path}: ${firstIssue?.message ?? "JSON inválido."}`)
      return
    }

    const refs = toSubjectReferenceItems(parsedRefs.data)
    if (!refs.length) {
      setSubjectJsonError("Informe ao menos uma matéria com id ou slug.")
      return
    }

    setIsResolvingSubjectJson(true)
    try {
      const payload: { subjects: ContestSubjectReferenceInput[]; career_id?: string } = {
        subjects: refs,
      }
      if (form.career_id) {
        payload.career_id = form.career_id
      }

      const response = await apiFetch<ResolveContestSubjectsResponse>("/admin/contests/subjects/resolve", {
        method: "POST",
        body: JSON.stringify(payload),
      })

      const selectedIds = Array.isArray(response.selected_ids) ? response.selected_ids : []
      setForm((prev) => ({ ...prev, subject_ids: selectedIds }))

      const unresolvedCount = Array.isArray(response.unresolved_refs) ? response.unresolved_refs.length : 0
      if (selectedIds.length === 0) {
        setSubjectJsonError("Nenhuma matéria encontrada para as referências informadas.")
        return
      }

      if (unresolvedCount > 0) {
        setSubjectJsonSuccess(
          `${selectedIds.length} matéria(s) selecionada(s). ${unresolvedCount} referência(s) não encontrada(s).`,
        )
      } else {
        setSubjectJsonSuccess(`${selectedIds.length} matéria(s) selecionada(s) com sucesso.`)
      }
    } catch (error) {
      setSubjectJsonError(error instanceof Error ? error.message : "Falha ao resolver matérias.")
    } finally {
      setIsResolvingSubjectJson(false)
    }
  }

  const filteredSubjects = useMemo(() => {
    const query = subjectQuery.trim().toLowerCase()
    if (!query) return subjects
    return subjects.filter((subject) => {
      const name = subject.name.toLowerCase()
      const slug = subject.slug.toLowerCase()
      const id = subject.id.toLowerCase()
      return name.includes(query) || slug.includes(query) || id.includes(query)
    })
  }, [subjectQuery, subjects])

  const subjectTotalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredSubjects.length / SUBJECT_PAGE_SIZE)),
    [filteredSubjects.length, SUBJECT_PAGE_SIZE],
  )
  const subjectPageSafe = Math.min(subjectPage, subjectTotalPages)
  const subjectPageItems = useMemo(() => {
    const start = (subjectPageSafe - 1) * SUBJECT_PAGE_SIZE
    return filteredSubjects.slice(start, start + SUBJECT_PAGE_SIZE)
  }, [filteredSubjects, subjectPageSafe, SUBJECT_PAGE_SIZE])
  const canPrevSubjectPage = subjectPageSafe > 1
  const canNextSubjectPage = subjectPageSafe < subjectTotalPages

  const filteredCloneSubjects = useMemo(() => {
    const query = cloneSubjectQuery.trim().toLowerCase()
    if (!query) return subjects
    return subjects.filter((subject) => {
      const name = subject.name.toLowerCase()
      const slug = subject.slug.toLowerCase()
      const id = subject.id.toLowerCase()
      return name.includes(query) || slug.includes(query) || id.includes(query)
    })
  }, [cloneSubjectQuery, subjects])

  const cloneSubjectTotalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredCloneSubjects.length / SUBJECT_PAGE_SIZE)),
    [filteredCloneSubjects.length, SUBJECT_PAGE_SIZE],
  )
  const cloneSubjectPageSafe = Math.min(cloneSubjectPage, cloneSubjectTotalPages)
  const cloneSubjectPageItems = useMemo(() => {
    const start = (cloneSubjectPageSafe - 1) * SUBJECT_PAGE_SIZE
    return filteredCloneSubjects.slice(start, start + SUBJECT_PAGE_SIZE)
  }, [cloneSubjectPageSafe, filteredCloneSubjects, SUBJECT_PAGE_SIZE])
  const canPrevCloneSubjectPage = cloneSubjectPageSafe > 1
  const canNextCloneSubjectPage = cloneSubjectPageSafe < cloneSubjectTotalPages

  useEffect(() => {
    setSubjectPage(1)
  }, [subjectQuery])

  useEffect(() => {
    if (subjectPage > subjectTotalPages) {
      setSubjectPage(subjectTotalPages)
    }
  }, [subjectPage, subjectTotalPages])

  useEffect(() => {
    setCloneSubjectPage(1)
  }, [cloneSubjectQuery])

  useEffect(() => {
    if (cloneSubjectPage > cloneSubjectTotalPages) {
      setCloneSubjectPage(cloneSubjectTotalPages)
    }
  }, [cloneSubjectPage, cloneSubjectTotalPages])

  const todayInputValue = useMemo(() => getTodayInputValue(), [])

  const handleBrlChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatBrlInput(event.target.value)
    setForm((prev) => ({ ...prev, salary_min: formatted }))
  }

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImageError(null)
    setImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "contests")
      setForm((prev) => ({ ...prev, image_url: result.full.url }))
      setImageTouched(true)
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "Falha ao enviar imagem.")
    } finally {
      setImageUploading(false)
      if (event.target) {
        event.target.value = ""
      }
    }
  }

  const handleClearImage = () => {
    setForm((prev) => ({ ...prev, image_url: "" }))
    setImageTouched(true)
    setImageError(null)
    if (imageInputRef.current) {
      imageInputRef.current.value = ""
    }
  }

  const previewContest = useMemo<ContestApi>(() => {
    const examBoard = examBoards.find((board) => board.id === form.exam_board_id) ?? null
    const career = careers.find((item) => item.id === form.career_id) ?? null
    const salaryMinParsed = parseBrlInputValue(form.salary_min)
    const vacanciesParsed = Number(form.vacancies)
    const steps = parseSteps(form.steps) ?? []

    return {
      id: form.id || "preview",
      title: form.title.trim() || "Novo concurso",
      image_url: form.image_url.trim() || null,
      is_featured: form.is_featured,
      is_ai_generated: form.is_ai_generated,
      career_id: form.career_id || null,
      career: career
        ? {
            id: career.id,
            name: career.name,
            slug: career.slug,
          }
        : null,
      area: form.area.trim() || null,
      scope: form.scope.trim() || null,
      level: form.level.trim() || null,
      salary_min: typeof salaryMinParsed === "number" ? salaryMinParsed : null,
      salary_max: null,
      vacancies: Number.isFinite(vacanciesParsed) ? vacanciesParsed : null,
      exam_date: form.exam_date || null,
      exam_time: null,
      registration_end: form.registration_end || null,
      status: form.status,
      status_label: form.status_label.trim() || null,
      exam_board_id: form.exam_board_id || null,
      exam_board: examBoard ? { id: examBoard.id, name: examBoard.name } : null,
      subject_ids: form.subject_ids,
      steps,
      edital_url: typeof normalizeUrlInput(form.edital_url) === "string" ? (normalizeUrlInput(form.edital_url) as string) : null,
      exam_location_address: null,
      exam_location_zip: null,
      exam_location_street: null,
      exam_location_number: null,
      exam_location_complement: null,
      exam_location_city: null,
      exam_location_state: null,
      exam_location_url: null,
      rectification_url:
        typeof normalizeUrlInput(form.rectification_url) === "string"
          ? (normalizeUrlInput(form.rectification_url) as string)
          : null,
      final_result_url:
        typeof normalizeUrlInput(form.final_result_url) === "string"
          ? (normalizeUrlInput(form.final_result_url) as string)
          : null,
      is_favorite: false,
      alert: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  }, [examBoards, careers, form])

  const handleSubmit = async () => {
    setSubmitError(null)
    setSubmitSuccess(null)
    setFieldErrors({})
    if (imageUploading) {
      setSubmitError("Aguarde o upload da imagem.")
      return
    }
    const parsed = adminContestSchema.safeParse(form)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      Object.entries(parsed.error.flatten().fieldErrors).forEach(([key, messages]) => {
        if (messages && messages.length > 0) {
          nextErrors[key] = messages[0]
        }
      })
      setFieldErrors(nextErrors)
      setSubmitError("Corrija os campos destacados.")
      return
    }

    setIsSubmitting(true)
    const payloadImage = imageTouched ? (resolveImageUrl(form.image_url) || null) : undefined
    const payload = buildContestPayload(parsed.data, payloadImage)

    try {
      if (form.id) {
        await apiFetch(`/admin/contests/${form.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        })
        setSubmitSuccess("Concurso atualizado.")
      } else {
        await apiFetch(`/admin/contests`, {
          method: "POST",
          body: JSON.stringify(payload),
        })
        setSubmitSuccess("Concurso criado.")
      }
      resetForm()
      await loadContests()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Falha ao salvar concurso.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleJsonSubmit = async () => {
    setJsonSubmitError(null)
    setJsonSubmitResult(null)

    if (!jsonValidation.ok) {
      setJsonSubmitError("JSON inválido. Corrija antes de cadastrar.")
      return
    }

    setJsonSubmitting(true)
    try {
      const contestsPayload = jsonValidation.items.map((item) => {
        const payloadImage = item.image_url !== undefined ? (resolveImageUrl(item.image_url) || null) : undefined
        return buildContestPayload(item, payloadImage)
      })

      const result = await apiFetch<ContestImportResult>(`/admin/contests/import`, {
        method: "POST",
        body: JSON.stringify({ contests: contestsPayload }),
      })

      setJsonSubmitResult(result)
      if (result.imported > 0) {
        await loadContests()
      }
    } catch (error) {
      setJsonSubmitError(error instanceof Error ? error.message : "Falha ao importar concursos.")
    } finally {
      setJsonSubmitting(false)
    }
  }

  const handleDelete = async (contest: ContestApi) => {
    const confirmDelete = window.confirm(`Excluir concurso "${contest.title}"?`)
    if (!confirmDelete) return
    try {
      await apiFetch(`/admin/contests/${contest.id}`, { method: "DELETE" })
      await loadContests()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao excluir concurso.")
    }
  }

  return (
    <main className="w-full px-6 py-8">
      <header className="mb-6">
        <p className="text-small text-muted max-w-[70ch]">
          CRUD completo com busca em tempo real para editar ou apagar concursos.
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card className="overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <CardContent className="p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-display text-h5 text-text">Buscar concursos</h2>
                <p className="text-small text-muted mt-1">Use a busca com debounce para listar resultados.</p>
              </div>
              <div className="min-w-[260px] flex items-center gap-2">
                <Input
                  type="search"
                  placeholder="Digite para buscar"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <Select value={featuredFilter} onValueChange={(value) => setFeaturedFilter(value as "all" | "featured" | "regular")}>
                  <SelectTrigger className="h-10 w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="featured">Apenas destaque</SelectItem>
                    <SelectItem value="regular">Sem destaque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

              {error ? (
                <div className="mt-4 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                  {error}
                </div>
              ) : null}

              <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-small text-muted">
                  Página {pagination?.page ?? page}
                  {pagination?.total_pages ? ` de ${pagination.total_pages}` : ""}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={!canPrevPage || isLoading}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    onClick={() => setPage((current) => current + 1)}
                    disabled={!canNextPage || isLoading}
                    aria-label="Próxima página"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="mt-4 grid gap-3">
                {isLoading ? (
                  <div className="text-small text-muted">Carregando...</div>
              ) : contests.length ? (
                contests.map((contest) => (
                  <Card
                    key={contest.id}
                    className="border border-border bg-[color:var(--ds-surface-2)] cursor-pointer hover:border-brand-purple/40"
                    onClick={() => handleEdit(contest)}
                  >
                    <CardContent className="p-4 flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-[220px]">
                        <div className="text-ui font-semibold text-text">{contest.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <div className="text-ui font-semibold text-muted">
                            ID: <span className="font-mono font-bold text-text">{contest.id}</span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2"
                            onClick={(event) => {
                              event.stopPropagation()
                              void handleCopyContestId(contest.id)
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copiar
                          </Button>
                        </div>
                        <div className="text-small text-muted mt-1">
                          Status: {contest.status}
                          {contest.is_featured ? " | Destaque: sim" : " | Destaque: não"}
                          {contest.is_ai_generated ? " | IA: sim" : " | IA: não"}
                          {contest.career?.name ? ` | Carreira: ${contest.career.name}` : ""}
                          {contest.exam_board?.name ? ` | Banca: ${contest.exam_board.name}` : ""}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              ) : (
                <div className="text-small text-muted">Nenhum concurso encontrado.</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <div className="h-1 bg-brand-gradient" />
          <CardContent className="p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-display text-h5 text-text">
                  {activeFormTab === "manual" ? (form.id ? "Editar concurso" : "Novo concurso") : "Importar concursos por JSON"}
                </h2>
                <p className="text-small text-muted mt-1">
                  {activeFormTab === "manual"
                    ? "Preencha os dados para salvar."
                    : "Valide os campos obrigatórios e importe vários concursos de uma vez."}
                </p>
                {activeFormTab === "manual" ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p className="text-small text-muted">
                      ID do concurso:{" "}
                      {form.id ? (
                        <span className="font-display text-h5 font-bold text-text">{form.id}</span>
                      ) : (
                        "será gerado automaticamente ao cadastrar"
                      )}
                    </p>
                    {form.id ? (
                      <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => void handleCopyContestId(form.id)}>
                        <Copy className="h-4 w-4" />
                        Copiar ID
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {activeFormTab === "manual" && form.id ? (
                <Button variant="ghost" onClick={resetForm}>
                  Limpar edição
                </Button>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={activeFormTab === "manual" ? "default" : "outline"}
                onClick={() => setActiveFormTab("manual")}
                disabled={jsonSubmitting || isSubmitting}
              >
                Cadastro manual
              </Button>
              <Button
                type="button"
                variant={activeFormTab === "json" ? "default" : "outline"}
                onClick={() => setActiveFormTab("json")}
                disabled={jsonSubmitting || isSubmitting}
              >
                Importar JSON
              </Button>
            </div>

            {activeFormTab === "manual" ? (
              <>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={focusEditForm}>
                    <Pencil className="h-4 w-4" />
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={openCloneModeModal}
                    disabled={!form.id || isCloningFull || isPreparingCloneEditor || isCloningPartial}
                  >
                    <Copy className="h-4 w-4" />
                    Clonar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-red-600 hover:text-red-700"
                    onClick={() => (form.id ? handleDelete(previewContest) : null)}
                    disabled={!form.id}
                  >
                    <Trash2 className="h-4 w-4" />
                    Excluir
                  </Button>
                </div>
              </div>
              <div className="mt-4">
                <ContestSummaryCard
                  contest={previewContest}
                  isAlertLoading={false}
                  onToggleFavorite={() => {}}
                  onToggleAlert={() => {}}
                  showActions={false}
                />
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Título</Label>
                <Input
                  ref={titleInputRef}
                  value={form.title}
                  onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                  placeholder="Nome do concurso"
                />
                <FieldError message={fieldErrors.title} />
              </div>
                <div className="space-y-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Status</Label>
                  <Select value={form.status} onValueChange={(value) => setForm((prev) => ({ ...prev, status: value as ContestStatus }))}>
                    <SelectTrigger className="h-11">
                      <SelectValue />
                    </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planned">Previsto</SelectItem>
                    <SelectItem value="open">Aberto</SelectItem>
                    <SelectItem value="closed">Encerrado</SelectItem>
                  </SelectContent>
                  </Select>
                  <FieldError message={fieldErrors.status} />
                </div>
                <div className="space-y-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Destaque</Label>
                  <label className="flex h-11 items-center gap-3 rounded-md border border-border px-3">
                    <Checkbox
                      checked={form.is_featured}
                      onChange={(event) => setForm((prev) => ({ ...prev, is_featured: event.target.checked }))}
                      disabled={isSubmitting}
                    />
                    <span className="text-small text-text">Marcar concurso como destaque</span>
                  </label>
                  <FieldError message={fieldErrors.is_featured} />
                </div>
                <div className="space-y-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Origem IA</Label>
                  <label className="flex h-11 items-center gap-3 rounded-md border border-border px-3">
                    <Checkbox
                      checked={form.is_ai_generated}
                      onChange={(event) => setForm((prev) => ({ ...prev, is_ai_generated: event.target.checked }))}
                      disabled={isSubmitting}
                    />
                    <span className="text-small text-text">Marcar concurso como gerado por IA</span>
                  </label>
                  <FieldError message={fieldErrors.is_ai_generated} />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Imagem (opcional)</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      disabled={isSubmitting || imageUploading}
                      className="h-11 flex-1 min-w-[220px] cursor-pointer"
                    />
                    {form.image_url ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleClearImage}
                        disabled={isSubmitting || imageUploading}
                      >
                        Remover imagem
                      </Button>
                    ) : null}
                  </div>
                  {imageUploading ? <p className="text-small text-muted">Enviando imagem...</p> : null}
                  {imageError ? <p className="text-small text-red-600">{imageError}</p> : null}
                  <FieldError message={fieldErrors.image_url} />
                  {form.image_url ? (
                    <img
                      src={resolveImageUrl(form.image_url)}
                      alt="Preview da imagem"
                      loading="lazy"
                      className="h-20 w-20 rounded-md border border-border object-cover"
                    />
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Carreira/Profissão</Label>
                  <Select
                    value={form.career_id}
                    onValueChange={(value) => setForm((prev) => ({ ...prev, career_id: value }))}
                  >
                    <SelectTrigger className="h-11">
                      <SelectValue placeholder="Selecione a carreira" />
                    </SelectTrigger>
                    <SelectContent>
                      {careers.map((career) => (
                        <SelectItem key={career.id} value={career.id}>
                          {career.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={fieldErrors.career_id} />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Matérias</Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={subjectInputMode === "table" ? "default" : "outline"}
                      onClick={() => setSubjectInputMode("table")}
                      disabled={isSubmitting || isResolvingSubjectJson}
                    >
                      Lista
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={subjectInputMode === "json" ? "default" : "outline"}
                      onClick={() => setSubjectInputMode("json")}
                      disabled={isSubmitting || isResolvingSubjectJson}
                    >
                      Modo JSON
                    </Button>
                  </div>
                  {subjectInputMode === "table" ? (
                    <>
                      <Input
                        value={subjectQuery}
                        onChange={(event) => setSubjectQuery(event.target.value)}
                        placeholder="Buscar matéria"
                        className="h-11"
                        disabled={isLoadingSubjects}
                      />
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>Selecionadas: {form.subject_ids.length}</span>
                        <span>
                          Página {subjectPageSafe} de {subjectTotalPages}
                        </span>
                      </div>
                      <div className="overflow-hidden rounded-xl border border-border bg-white">
                        <table className="w-full text-sm">
                          <thead className="bg-[color:var(--ds-surface-2)] text-xs uppercase text-muted">
                            <tr>
                              <th className="px-3 py-2 text-left">Selecionar</th>
                              <th className="px-3 py-2 text-left">Matéria</th>
                              <th className="px-3 py-2 text-left">Slug</th>
                            </tr>
                          </thead>
                          <tbody>
                            {isLoadingSubjects ? (
                              <tr>
                                <td className="px-3 py-3 text-small text-muted" colSpan={3}>
                                  Carregando matérias...
                                </td>
                              </tr>
                            ) : subjectPageItems.length ? (
                              subjectPageItems.map((subject) => {
                                const isSelected = form.subject_ids.includes(subject.id)
                                return (
                                  <tr key={subject.id} className="border-t border-border">
                                    <td className="px-3 py-2">
                                      <Checkbox
                                        checked={isSelected}
                                        onChange={() => toggleSubject(subject.id)}
                                        disabled={isSubmitting}
                                      />
                                    </td>
                                    <td className="px-3 py-2 text-text">{subject.name}</td>
                                    <td className="px-3 py-2 text-muted">{subject.slug}</td>
                                  </tr>
                                )
                              })
                            ) : (
                              <tr>
                                <td className="px-3 py-3 text-small text-muted" colSpan={3}>
                                  Nenhuma matéria encontrada.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!canPrevSubjectPage}
                          onClick={() => setSubjectPage((prev) => Math.max(1, prev - 1))}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!canNextSubjectPage}
                          onClick={() => setSubjectPage((prev) => Math.min(subjectTotalPages, prev + 1))}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs text-muted">
                        Cole um JSON com várias matérias por <code>id</code> e/ou <code>slug</code>.
                      </div>
                      <Textarea
                        value={subjectsRawJson}
                        onChange={(event) => setSubjectsRawJson(event.target.value)}
                        placeholder={SUBJECTS_JSON_EXAMPLE}
                        className="min-h-[140px] font-mono text-xs leading-relaxed"
                        disabled={isResolvingSubjectJson || isSubmitting}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setSubjectsRawJson(SUBJECTS_JSON_EXAMPLE)
                            setSubjectJsonError(null)
                            setSubjectJsonSuccess(null)
                          }}
                          disabled={isResolvingSubjectJson || isSubmitting}
                        >
                          Usar exemplo
                        </Button>
                        <Button
                          type="button"
                          onClick={() => void handleResolveSubjectJson()}
                          disabled={isResolvingSubjectJson || isSubmitting}
                        >
                          {isResolvingSubjectJson ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Buscando matérias...
                            </>
                          ) : (
                            "Aplicar matérias do JSON"
                          )}
                        </Button>
                        <span className="text-xs text-muted">Selecionadas: {form.subject_ids.length}</span>
                      </div>
                    </div>
                  )}
                  {subjectJsonSuccess ? <p className="text-small text-[color:var(--color-success-text)]">{subjectJsonSuccess}</p> : null}
                  {subjectJsonError ? <p className="text-small text-red-600">{subjectJsonError}</p> : null}
                  {subjectsError ? <p className="text-small text-red-600">{subjectsError}</p> : null}
                  <FieldError message={fieldErrors.subject_ids} />
                </div>
                <div className="space-y-2">
                  <Label className="text-label font-semibold text-muted uppercase tracking-wide">Status label</Label>
                  <Input
                    value={form.status_label}
                  onChange={(event) => setForm((prev) => ({ ...prev, status_label: event.target.value }))}
                  placeholder="Ex: Inscrições abertas"
                />
                <FieldError message={fieldErrors.status_label} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Área</Label>
                <Input
                  value={form.area}
                  onChange={(event) => setForm((prev) => ({ ...prev, area: event.target.value }))}
                  placeholder="Ex: Saúde"
                />
                <FieldError message={fieldErrors.area} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Nível</Label>
                <Input
                  value={form.level}
                  onChange={(event) => setForm((prev) => ({ ...prev, level: event.target.value }))}
                  placeholder="Ex: Nível Superior"
                />
                <FieldError message={fieldErrors.level} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Alcance</Label>
                <Input
                  value={form.scope}
                  onChange={(event) => setForm((prev) => ({ ...prev, scope: event.target.value }))}
                  placeholder="Ex: Nacional"
                />
                <FieldError message={fieldErrors.scope} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Banca</Label>
                <Select
                  value={form.exam_board_id}
                  onValueChange={(value) => setForm((prev) => ({ ...prev, exam_board_id: value }))}
                >
                  <SelectTrigger className="h-11">
                    <SelectValue placeholder="Selecione a banca" />
                  </SelectTrigger>
                  <SelectContent>
                    {examBoards.map((board) => (
                      <SelectItem key={board.id} value={board.id}>
                        {board.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError message={fieldErrors.exam_board_id} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Remuneração base</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={form.salary_min}
                  onChange={handleBrlChange}
                  placeholder="Ex: R$ 3.500"
                />
                <FieldError message={fieldErrors.salary_min} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Vagas</Label>
                <Input
                  type="number"
                  value={form.vacancies}
                  onChange={(event) => setForm((prev) => ({ ...prev, vacancies: event.target.value }))}
                  placeholder="Ex: 120"
                />
                <FieldError message={fieldErrors.vacancies} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Fim inscricoes</Label>
                <Input
                  type="date"
                  value={form.registration_end}
                  onChange={(event) => setForm((prev) => ({ ...prev, registration_end: event.target.value }))}
                />
                <FieldError message={fieldErrors.registration_end} />
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Data da prova</Label>
                <Input
                  type="date"
                  value={form.exam_date}
                  onChange={(event) => setForm((prev) => ({ ...prev, exam_date: event.target.value }))}
                />
                <FieldError message={fieldErrors.exam_date} />
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Etapas</Label>
                <Textarea
                  value={form.steps}
                  onChange={(event) => setForm((prev) => ({ ...prev, steps: event.target.value }))}
                  placeholder="Ex: objetiva, discursiva, títulos"
                />
                <FieldError message={fieldErrors.steps} />
                <p className="text-small text-muted">Separe por vírgula ou linha.</p>
              </div>
              <div className="space-y-2">
                <Label className="text-label font-semibold text-muted uppercase tracking-wide">Edital URL</Label>
                <Input
                  value={form.edital_url}
                  onChange={(event) => setForm((prev) => ({ ...prev, edital_url: event.target.value }))}
                  placeholder="https://"
                />
                <FieldError message={fieldErrors.edital_url} />
                <Label className="text-label font-semibold text-muted uppercase tracking-wide mt-3">Retificacao URL</Label>
                <Input
                  value={form.rectification_url}
                  onChange={(event) => setForm((prev) => ({ ...prev, rectification_url: event.target.value }))}
                  placeholder="https://"
                />
                <FieldError message={fieldErrors.rectification_url} />
                <Label className="text-label font-semibold text-muted uppercase tracking-wide mt-3">Resultado final URL</Label>
                <Input
                  value={form.final_result_url}
                  onChange={(event) => setForm((prev) => ({ ...prev, final_result_url: event.target.value }))}
                  placeholder="https://"
                />
                <FieldError message={fieldErrors.final_result_url} />
              </div>
            </div>

            {submitError ? (
              <div className="mt-4 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                {submitError}
              </div>
            ) : null}

            {submitSuccess ? (
              <div className="mt-4 rounded-lg border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.06)] px-4 py-3 text-small text-[rgba(22,163,74,1)]">
                {submitSuccess}
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap gap-3">
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? "Salvando..." : form.id ? "Atualizar" : "Cadastrar"}
              </Button>
              <Button variant="outline" onClick={resetForm} disabled={isSubmitting}>
                Limpar
              </Button>
            </div>
            </>
            ) : (
              <ContestJsonImportPanel
                hasJson={hasJson}
                validation={jsonValidation}
                rawJson={rawJson}
                isCopyingExample={isCopyingExample}
                copiedExample={copiedExample}
                isSubmitting={jsonSubmitting}
                submitError={jsonSubmitError}
                submitResult={jsonSubmitResult}
                onChangeRawJson={setRawJson}
                onCopyExample={copyJsonExample}
                onSubmit={handleJsonSubmit}
                onClear={() => {
                  setRawJson("")
                  setJsonSubmitError(null)
                  setJsonSubmitResult(null)
                }}
              />
            )}
          </CardContent>
        </Card>
      </section>

      <CenteredModal
        open={cloneModeModalOpen}
        onClose={() => setCloneModeModalOpen(false)}
        title="Clonar concurso"
        widthClassName="max-w-xl"
      >
        <p className="text-small text-muted">
          Escolha se deseja clonar tudo automaticamente ou revisar e editar os campos antes de criar.
        </p>
        {cloneError ? (
          <div className="mt-4 rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
            {cloneError}
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setCloneModeModalOpen(false)}
            disabled={isCloningFull || isPreparingCloneEditor}
          >
            Cancelar
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleStartPartialClone()}
            disabled={isCloningFull || isPreparingCloneEditor}
          >
            {isPreparingCloneEditor ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparando...
              </>
            ) : (
              "Clonar parcial"
            )}
          </Button>
          <Button onClick={() => void handleCloneFull()} disabled={isCloningFull || isPreparingCloneEditor}>
            {isCloningFull ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Clonando...
              </>
            ) : (
              "Clonar tudo"
            )}
          </Button>
        </div>
      </CenteredModal>

      <CenteredModal
        open={cloneEditorModalOpen}
        onClose={closeCloneModals}
        title="Clone parcial do concurso"
        widthClassName="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="text-small text-muted">
            Edite os campos abaixo e confirme para criar o novo concurso clonado.
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Título</Label>
              <Input
                value={cloneForm.title}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder="Nome do concurso"
              />
              <FieldError message={cloneFieldErrors.title} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Status</Label>
              <Select
                value={cloneForm.status}
                onValueChange={(value) => setCloneForm((prev) => ({ ...prev, status: value as ContestStatus }))}
              >
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Previsto</SelectItem>
                  <SelectItem value="open">Aberto</SelectItem>
                  <SelectItem value="closed">Encerrado</SelectItem>
                </SelectContent>
              </Select>
              <FieldError message={cloneFieldErrors.status} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Status label</Label>
              <Input
                value={cloneForm.status_label}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, status_label: event.target.value }))}
                placeholder="Ex: Inscrições abertas"
              />
              <FieldError message={cloneFieldErrors.status_label} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Destaque</Label>
              <label className="flex h-11 items-center gap-3 rounded-md border border-border px-3">
                <Checkbox
                  checked={cloneForm.is_featured}
                  onChange={(event) => setCloneForm((prev) => ({ ...prev, is_featured: event.target.checked }))}
                />
                <span className="text-small text-text">Marcar concurso como destaque</span>
              </label>
              <FieldError message={cloneFieldErrors.is_featured} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Origem IA</Label>
              <label className="flex h-11 items-center gap-3 rounded-md border border-border px-3">
                <Checkbox
                  checked={cloneForm.is_ai_generated}
                  onChange={(event) => setCloneForm((prev) => ({ ...prev, is_ai_generated: event.target.checked }))}
                />
                <span className="text-small text-text">Marcar concurso como gerado por IA</span>
              </label>
              <FieldError message={cloneFieldErrors.is_ai_generated} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Imagem URL (opcional)</Label>
              <Input
                value={cloneForm.image_url}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, image_url: event.target.value }))}
                placeholder="https://"
              />
              <FieldError message={cloneFieldErrors.image_url} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Carreira/Profissão</Label>
              <Select
                value={cloneForm.career_id}
                onValueChange={(value) => setCloneForm((prev) => ({ ...prev, career_id: value }))}
              >
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Selecione a carreira" />
                </SelectTrigger>
                <SelectContent>
                  {careers.map((career) => (
                    <SelectItem key={career.id} value={career.id}>
                      {career.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={cloneFieldErrors.career_id} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Banca</Label>
              <Select
                value={cloneForm.exam_board_id}
                onValueChange={(value) => setCloneForm((prev) => ({ ...prev, exam_board_id: value }))}
              >
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Selecione a banca" />
                </SelectTrigger>
                <SelectContent>
                  {examBoards.map((board) => (
                    <SelectItem key={board.id} value={board.id}>
                      {board.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={cloneFieldErrors.exam_board_id} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Área</Label>
              <Input
                value={cloneForm.area}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, area: event.target.value }))}
                placeholder="Ex: Saúde"
              />
              <FieldError message={cloneFieldErrors.area} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Nível</Label>
              <Input
                value={cloneForm.level}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, level: event.target.value }))}
                placeholder="Ex: Nível Superior"
              />
              <FieldError message={cloneFieldErrors.level} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Alcance</Label>
              <Input
                value={cloneForm.scope}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, scope: event.target.value }))}
                placeholder="Ex: Nacional"
              />
              <FieldError message={cloneFieldErrors.scope} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Remuneração base</Label>
              <Input
                type="text"
                inputMode="numeric"
                value={cloneForm.salary_min}
                onChange={(event) =>
                  setCloneForm((prev) => ({ ...prev, salary_min: formatBrlInput(event.target.value) }))
                }
                placeholder="Ex: R$ 3.500"
              />
              <FieldError message={cloneFieldErrors.salary_min} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Vagas</Label>
              <Input
                type="number"
                value={cloneForm.vacancies}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, vacancies: event.target.value }))}
                placeholder="Ex: 120"
              />
              <FieldError message={cloneFieldErrors.vacancies} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Fim inscricoes</Label>
              <Input
                type="date"
                value={cloneForm.registration_end}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, registration_end: event.target.value }))}
              />
              <FieldError message={cloneFieldErrors.registration_end} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Data da prova</Label>
              <Input
                type="date"
                value={cloneForm.exam_date}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_date: event.target.value }))}
              />
              <FieldError message={cloneFieldErrors.exam_date} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Horário da prova</Label>
              <Input
                type="time"
                value={cloneForm.exam_time}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_time: event.target.value }))}
              />
              <FieldError message={cloneFieldErrors.exam_time} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Etapas</Label>
              <Textarea
                value={cloneForm.steps}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, steps: event.target.value }))}
                placeholder="Ex: objetiva, discursiva, títulos"
              />
              <FieldError message={cloneFieldErrors.steps} />
              <p className="text-small text-muted">Separe por vírgula ou linha.</p>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Matérias</Label>
              <Input
                value={cloneSubjectQuery}
                onChange={(event) => setCloneSubjectQuery(event.target.value)}
                placeholder="Buscar matéria"
                className="h-11"
                disabled={isLoadingSubjects}
              />
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Selecionadas: {cloneForm.subject_ids.length}</span>
                <span>
                  Página {cloneSubjectPageSafe} de {cloneSubjectTotalPages}
                </span>
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-[color:var(--ds-surface-2)] text-xs uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Selecionar</th>
                      <th className="px-3 py-2 text-left">Matéria</th>
                      <th className="px-3 py-2 text-left">Slug</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoadingSubjects ? (
                      <tr>
                        <td className="px-3 py-3 text-small text-muted" colSpan={3}>
                          Carregando matérias...
                        </td>
                      </tr>
                    ) : cloneSubjectPageItems.length ? (
                      cloneSubjectPageItems.map((subject) => {
                        const isSelected = cloneForm.subject_ids.includes(subject.id)
                        return (
                          <tr key={subject.id} className="border-t border-border">
                            <td className="px-3 py-2">
                              <Checkbox checked={isSelected} onChange={() => toggleCloneSubject(subject.id)} />
                            </td>
                            <td className="px-3 py-2 text-text">{subject.name}</td>
                            <td className="px-3 py-2 text-muted">{subject.slug}</td>
                          </tr>
                        )
                      })
                    ) : (
                      <tr>
                        <td className="px-3 py-3 text-small text-muted" colSpan={3}>
                          Nenhuma matéria encontrada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!canPrevCloneSubjectPage}
                  onClick={() => setCloneSubjectPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!canNextCloneSubjectPage}
                  onClick={() => setCloneSubjectPage((prev) => Math.min(cloneSubjectTotalPages, prev + 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <FieldError message={cloneFieldErrors.subject_ids} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Edital URL</Label>
              <Input
                value={cloneForm.edital_url}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, edital_url: event.target.value }))}
                placeholder="https://"
              />
              <FieldError message={cloneFieldErrors.edital_url} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Retificacao URL</Label>
              <Input
                value={cloneForm.rectification_url}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, rectification_url: event.target.value }))}
                placeholder="https://"
              />
              <FieldError message={cloneFieldErrors.rectification_url} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Resultado final URL</Label>
              <Input
                value={cloneForm.final_result_url}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, final_result_url: event.target.value }))}
                placeholder="https://"
              />
              <FieldError message={cloneFieldErrors.final_result_url} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Endereco da prova</Label>
              <Input
                value={cloneForm.exam_location_address}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_address: event.target.value }))}
                placeholder="Ex: Av. Central, 1200"
              />
              <FieldError message={cloneFieldErrors.exam_location_address} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">CEP</Label>
              <Input
                value={cloneForm.exam_location_zip}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_zip: event.target.value }))}
                placeholder="Ex: 20000-000"
              />
              <FieldError message={cloneFieldErrors.exam_location_zip} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Rua</Label>
              <Input
                value={cloneForm.exam_location_street}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_street: event.target.value }))}
                placeholder="Ex: Rua das Flores"
              />
              <FieldError message={cloneFieldErrors.exam_location_street} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Número</Label>
              <Input
                value={cloneForm.exam_location_number}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_number: event.target.value }))}
                placeholder="Ex: 120"
              />
              <FieldError message={cloneFieldErrors.exam_location_number} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Complemento</Label>
              <Input
                value={cloneForm.exam_location_complement}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_complement: event.target.value }))}
                placeholder="Ex: Bloco B"
              />
              <FieldError message={cloneFieldErrors.exam_location_complement} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Cidade</Label>
              <Input
                value={cloneForm.exam_location_city}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_city: event.target.value }))}
                placeholder="Ex: Rio de Janeiro"
              />
              <FieldError message={cloneFieldErrors.exam_location_city} />
            </div>
            <div className="space-y-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Estado</Label>
              <Input
                value={cloneForm.exam_location_state}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_state: event.target.value }))}
                placeholder="Ex: RJ"
              />
              <FieldError message={cloneFieldErrors.exam_location_state} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-label font-semibold uppercase tracking-wide text-muted">Mapa URL</Label>
              <Input
                value={cloneForm.exam_location_url}
                onChange={(event) => setCloneForm((prev) => ({ ...prev, exam_location_url: event.target.value }))}
                placeholder="https://"
              />
              <FieldError message={cloneFieldErrors.exam_location_url} />
            </div>
          </div>

          {cloneError ? (
            <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
              {cloneError}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" onClick={closeCloneModals} disabled={isCloningPartial}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSubmitPartialClone()} disabled={isCloningPartial}>
              {isCloningPartial ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Clonando...
                </>
              ) : (
                "Clonar com edição"
              )}
            </Button>
          </div>
        </div>
      </CenteredModal>
    </main>
  )
}

function CenteredModal({
  open,
  onClose,
  title,
  children,
  widthClassName = "max-w-2xl",
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  widthClassName?: string
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button type="button" aria-label="Fechar modal" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={cn("relative z-10 w-full rounded-2xl border border-border bg-surface-modal shadow-xl", widthClassName)}>
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h3 className="text-h6 font-display text-text">{title}</h3>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="max-h-[82vh] overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

function ContestJsonImportPanel({
  hasJson,
  validation,
  rawJson,
  isCopyingExample,
  copiedExample,
  isSubmitting,
  submitError,
  submitResult,
  onChangeRawJson,
  onCopyExample,
  onSubmit,
  onClear,
}: {
  hasJson: boolean
  validation: { ok: boolean; message: string | null; itemsCount: number }
  rawJson: string
  isCopyingExample: boolean
  copiedExample: boolean
  isSubmitting: boolean
  submitError: string | null
  submitResult: ContestImportResult | null
  onChangeRawJson: (value: string) => void
  onCopyExample: () => void
  onSubmit: () => void
  onClear: () => void
}) {
  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-ui text-text">Importar JSON</h3>
          <p className="text-small text-muted">Aceita objeto unico, array de objetos ou chave `contests`.</p>
        </div>
        {!hasJson ? (
          <Badge variant="outline" className="text-muted bg-transparent">
            Cole o JSON para validar
          </Badge>
        ) : validation.ok ? (
          <Badge
            variant="outline"
            className="border-[rgba(34,197,94,0.35)] text-[rgba(22,163,74,1)] bg-[rgba(34,197,94,0.06)]"
          >
            <CheckCircle2 className="h-4 w-4" />
            JSON valido - {validation.itemsCount} concurso(s)
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="border-[rgba(239,68,68,0.35)] text-[rgba(185,28,28,1)] bg-[rgba(239,68,68,0.06)]"
          >
            <AlertTriangle className="h-4 w-4" />
            JSON inválido
          </Badge>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="contestJsonPayload" className="text-label font-semibold text-muted uppercase tracking-wide">
            JSON
          </Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-muted hover:text-text"
            onClick={onCopyExample}
            disabled={isSubmitting || isCopyingExample}
          >
            <Copy className="h-4 w-4" />
            {copiedExample ? "Copiado!" : "Copiar exemplo"}
          </Button>
        </div>
        <Textarea
          id="contestJsonPayload"
          value={rawJson}
          onChange={(event) => onChangeRawJson(event.target.value)}
          className="min-h-[300px] font-mono text-[13px] leading-[1.6]"
          placeholder={CONTEST_JSON_EXAMPLE}
        />
        <div className="text-small text-muted">
          {validation.ok ? (
            <>
              Pronto para importar. Concursos detectados: <strong className="text-text">{validation.itemsCount}</strong>.
            </>
          ) : (
            <>Validacao: {validation.message}</>
          )}
          <div>Obrigatório: title, status, career_id, exam_board_id, subject_ids (array de UUID).</div>
          <div>
            Opcionais: image_url, is_featured, is_ai_generated, status_label, area, level, scope, salary_min, vacancies, exam_date,
            registration_end, steps, edital_url, rectification_url, final_result_url.
          </div>
          <div>ID do concurso não entra no JSON: o banco gera automaticamente no cadastro.</div>
          <div>Imagem é opcional.</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button onClick={onSubmit} disabled={isSubmitting || !validation.ok}>
          <UploadCloud className="h-4 w-4" />
          {isSubmitting ? "Importando..." : "Importar concursos"}
        </Button>
        <Button type="button" variant="outline" className="text-muted hover:text-text" onClick={onClear} disabled={isSubmitting}>
          <Trash2 className="h-4 w-4" />
          Limpar
        </Button>
      </div>

      {submitError ? (
        <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
          Erro: {submitError}
        </div>
      ) : null}

      {submitResult ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">imported: {submitResult.imported}</Badge>
            <Badge variant="secondary">skipped: {submitResult.skipped}</Badge>
            <Badge variant="secondary">errors: {submitResult.errors.length}</Badge>
          </div>
          {submitResult.errors.length ? (
            <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
              <div className="text-ui font-semibold text-text">Erros (ate 20)</div>
              <ul className="mt-2 max-h-56 overflow-auto space-y-1 text-small text-muted">
                {submitResult.errors.slice(0, 20).map((err) => (
                  <li key={`${err.line}-${err.external_id}`}>
                    linha {err.line} ({err.external_id || "sem-id"}): {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function RadarTabs({
  value,
  onChange,
  counts,
}: {
  value: RadarTab
  onChange: (value: RadarTab) => void
  counts: { open: number; planned: number; closed: number; favorites: number }
}) {
  const tabs = [
    {
      value: "open" as const,
      label: "Abertos",
      icon: <Zap className="h-4 w-4" />,
      count: counts.open,
    },
    {
      value: "planned" as const,
      label: "Previstos",
      icon: <CalendarClock className="h-4 w-4" />,
      count: counts.planned,
    },
    {
      value: "closed" as const,
      label: "Encerrados",
      icon: <Archive className="h-4 w-4" />,
      count: counts.closed,
    },
    { value: "favorites" as const, label: "Favoritos", icon: <Star className="h-4 w-4" />, count: counts.favorites },
  ]

  return (
    <div className="scrollbar-hidden flex gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-4 md:items-stretch md:gap-3 md:overflow-visible md:pb-0">
      {tabs.map((tab) => {
        const isActive = value === tab.value
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-center leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 md:h-10 md:w-full md:shrink md:px-3",
              isActive
                ? "border-brand-blue/45 bg-brand-blue/10 text-brand-blue"
                : "border-border bg-[color:var(--ds-surface-2)] text-muted hover:text-text hover:border-border",
            )}
          >
            <span className={cn("shrink-0", isActive ? "opacity-100" : "opacity-70")}>
              {tab.icon}
            </span>
            <span className="whitespace-nowrap text-micro font-semibold">{tab.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function ContestSummaryCard({
  contest,
  isAlertLoading,
  onToggleFavorite,
  onToggleAlert,
  showActions = true,
}: {
  contest: ContestApi
  isAlertLoading: boolean
  onToggleFavorite: () => void
  onToggleAlert: () => void
  showActions?: boolean
}) {
  const statusCategory = getStatusCategory(contest.status)
  const statusLabel = getStatusLabel(contest)
  const isAlertAvailable = Boolean(contest.exam_date) && contest.status !== "closed"
  const bancaName = contest.exam_board?.name ?? "A definir"
  const salaryLabel = formatCurrency(contest.salary_min ?? contest.salary_max ?? null)
  const registrationLabel = formatDate(contest.registration_end) ?? "A definir"
  const examDateLabel = formatDate(contest.exam_date) ?? "A definir"
  const countdownTarget = contest.exam_date ?? contest.registration_end
  const countdownDays = getDaysUntil(countdownTarget)
  const countdownLabel = countdownDays !== null ? `Faltam ${countdownDays} dias` : "Prazo a definir"
  const stepsLabel = contest.steps?.length ? contest.steps.join(" + ") : "Etapas a definir"
  const hasEdital = Boolean(contest.edital_url)
  const contestImageUrl = resolveImageUrl(contest.image_url) || "/images/contest-empty.svg"

  const handleOpenEdital = () => {
    if (!contest.edital_url) return
    window.open(contest.edital_url, "_blank", "noopener,noreferrer")
  }

  return (
    <Card className="h-full overflow-hidden">
      <div className="h-1 bg-brand-gradient" />
      <CardContent className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <StatusPill category={statusCategory}>{statusLabel}</StatusPill>
          </div>
          {showActions ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className={cn("rounded-full cursor-pointer", contest.is_favorite ? "text-amber-500" : "text-muted")}
                onClick={onToggleFavorite}
                aria-pressed={contest.is_favorite}
              >
                <Star className={cn("h-4 w-4", contest.is_favorite ? "fill-amber-500" : "fill-transparent")} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={cn("rounded-full cursor-pointer", contest.alert ? "text-brand-purple" : "text-muted")}
                onClick={onToggleAlert}
                aria-pressed={Boolean(contest.alert)}
                aria-busy={isAlertLoading}
                disabled={isAlertLoading || !isAlertAvailable}
              >
                <span className="relative inline-flex">
                  {isAlertAvailable ? (
                    <Bell
                      className={cn(
                        "h-4 w-4",
                        contest.alert ? "fill-brand-purple" : "fill-transparent",
                        isAlertLoading ? "opacity-40" : "",
                      )}
                    />
                  ) : (
                    <BellOff className="h-4 w-4 text-muted" />
                  )}
                  {isAlertLoading && isAlertAvailable ? (
                    <Loader2
                      className="absolute inset-0 m-auto h-4 w-4 text-brand-purple"
                      style={{ animation: "spin 1s linear infinite" }}
                    />
                  ) : null}
                </span>
              </Button>
            </div>
          ) : null}
        </div>

        <div>
          <div className="mb-2 flex justify-center">
            <img
              src={contestImageUrl}
              alt={contest.image_url ? `Imagem do concurso ${contest.title}` : "Imagem indisponivel"}
              loading="lazy"
              className="h-24 w-24 rounded-lg border border-border bg-[color:var(--ds-surface-2)] object-cover p-1"
            />
          </div>
          <h3 className="text-ui font-semibold text-text">{contest.title}</h3>
          <p className="mt-1 text-xs text-muted">
            Banca {bancaName} - {contest.vacancies ?? "?"} vagas - Remuneração base {salaryLabel}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {contest.area ? (
            <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
              {contest.area}
            </Badge>
          ) : null}
          {contest.level ? (
            <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
              {contest.level}
            </Badge>
          ) : null}
          {contest.scope ? (
            <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
              {contest.scope}
            </Badge>
          ) : null}
        </div>

        <div className="grid gap-2 text-xs text-muted">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-brand-purple" />
            <span>Inscrições: {registrationLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-brand-purple" />
            <span>Prova: {examDateLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-brand-purple" />
            <span>{countdownLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-brand-purple" />
            <span>{stepsLabel}</span>
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Button
            size="sm"
            className={cn("w-full rounded-full", hasEdital ? "cursor-pointer" : "cursor-not-allowed")}
            disabled={!hasEdital}
            onClick={handleOpenEdital}
          >
            Ver Edital
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function SideDrawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative ml-auto flex h-full w-full max-w-xl flex-col bg-surface-modal shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="text-ui font-semibold text-text">{title}</div>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

function ContestDetails({
  contest,
  isAlertLoading,
  onToggleFavorite,
  onToggleAlert,
}: {
  contest: ContestApi
  isAlertLoading: boolean
  onToggleFavorite: () => void
  onToggleAlert: () => void
}) {
  const statusCategory = getStatusCategory(contest.status)
  const statusLabel = getStatusLabel(contest)
  const isAlertAvailable = Boolean(contest.exam_date) && contest.status !== "closed"
  const bancaName = contest.exam_board?.name ?? "A definir"
  const careerLabel = contest.career?.name ?? "A definir"
  const registrationLabel = formatDate(contest.registration_end) ?? "A definir"
  const examDateLabel = formatDate(contest.exam_date) ?? "A definir"
  const countdownTarget = contest.exam_date ?? contest.registration_end
  const countdownDays = getDaysUntil(countdownTarget)
  const countdownLabel = countdownDays !== null ? `Faltam ${countdownDays} dias` : "Prazo a definir"
  const stepsLabel = contest.steps?.length ? contest.steps.join(" + ") : "A definir"
  const links = [
    { label: "Edital", url: contest.edital_url },
    { label: "Retificacao", url: contest.rectification_url },
    { label: "Resultado final", url: contest.final_result_url },
  ].filter((link) => link.url)

  const openLink = (url: string | null | undefined) => {
    if (!url) return
    window.open(url, "_blank", "noopener,noreferrer")
  }

  const InfoRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) => (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
      <span className="text-brand-purple">{icon}</span>
      <div>
        <div className="text-xs font-semibold text-muted uppercase tracking-wide">{label}</div>
        <div className="text-small text-text">{value}</div>
      </div>
    </div>
  )

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill category={statusCategory}>{statusLabel}</StatusPill>
        </div>
        <h2 className="text-h5 font-display text-text">{contest.title}</h2>
        <p className="text-small text-muted">
          Banca {bancaName} - Carreira {careerLabel} - {contest.vacancies ?? "?"} vagas
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {contest.area ? (
          <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
            {contest.area}
          </Badge>
        ) : null}
        {contest.level ? (
          <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
            {contest.level}
          </Badge>
        ) : null}
        {contest.scope ? (
          <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
            {contest.scope}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={contest.is_favorite ? "default" : "outline"} size="sm" onClick={onToggleFavorite}>
          <Star
            className={cn(
              "h-4 w-4",
              contest.is_favorite ? "text-amber-500 fill-amber-500" : "text-muted fill-transparent",
            )}
          />
          Favoritar
        </Button>
        <Button
          variant={contest.alert ? "default" : "outline"}
          size="sm"
          onClick={onToggleAlert}
          aria-busy={isAlertLoading}
          disabled={isAlertLoading || !isAlertAvailable}
        >
          <span className="relative inline-flex">
            {isAlertAvailable ? (
              <Bell
                className={cn(
                  "h-4 w-4",
                  contest.alert ? "text-brand-purple fill-brand-purple" : "text-muted fill-transparent",
                  isAlertLoading ? "opacity-40" : "",
                )}
              />
            ) : (
              <BellOff className="h-4 w-4 text-muted" />
            )}
            {isAlertLoading && isAlertAvailable ? (
              <Loader2
                className="absolute inset-0 m-auto h-4 w-4 text-brand-purple"
                style={{ animation: "spin 1s linear infinite" }}
              />
            ) : null}
          </span>
          {contest.alert ? "Remover alerta" : "Criar alerta"}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <InfoRow icon={<CalendarClock className="h-4 w-4" />} label="Inscrições" value={registrationLabel} />
        <InfoRow icon={<CalendarCheck className="h-4 w-4" />} label="Prova" value={examDateLabel} />
        <InfoRow icon={<Timer className="h-4 w-4" />} label="Contagem" value={countdownLabel} />
        <InfoRow icon={<ScrollText className="h-4 w-4" />} label="Etapas" value={stepsLabel} />
      </div>

      <div className="rounded-xl border border-border bg-background p-4">
        <div className="text-label font-semibold text-muted uppercase tracking-wide">Remuneração base</div>
        <div className="mt-2 text-small text-text">{formatCurrency(contest.salary_min ?? contest.salary_max ?? null)}</div>
      </div>

      <div className="space-y-2">
        <div className="text-label font-semibold text-muted uppercase tracking-wide">Links</div>
        {links.length ? (
          <div className="flex flex-wrap gap-2">
            {links.map((link) => (
              <Button key={link.label} variant="outline" size="sm" onClick={() => openLink(link.url)}>
                {link.label}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-small text-muted">Sem links disponiveis.</p>
        )}
      </div>
    </div>
  )
}

function AlertsPanel({
  open,
  onClose,
  alerts,
  notifications,
  onRemoveAlert,
  onOpenContest,
}: {
  open: boolean
  onClose: () => void
  alerts: ContestApi[]
  notifications: NotificationItem[]
  onRemoveAlert: (contest: ContestApi) => void
  onOpenContest: (contestId: string) => void
}) {
  if (!open) return null

  return (
    <SideDrawer open={open} onClose={onClose} title="Alertas e notificacoes">
      <div className="space-y-6">
        <div>
          <div className="flex items-center justify-between">
            <div className="text-ui font-semibold text-text">Alertas ativos</div>
            <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
              {alerts.length}
            </Badge>
          </div>
          {alerts.length ? (
            <div className="mt-3 space-y-2">
              {alerts.map((contest) => {
                const alertDays = contest.alert?.days_before ?? null
                const alertLabel = getAlertDayLabel(alertDays) ?? "Lembretes D-1 e D-0"
                return (
                  <button
                    key={contest.id}
                    type="button"
                    onClick={() => onOpenContest(contest.id)}
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-left transition-all hover:border-brand-purple/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-small font-semibold text-text">{contest.title}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <StatusPill category={getStatusCategory(contest.status)}>{getStatusLabel(contest)}</StatusPill>
                          <span className="text-xs text-muted">{alertLabel}</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation()
                          onRemoveAlert(contest)
                        }}
                      >
                        Remover
                      </Button>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="mt-3">
              <EmptyPanel title="Sem alertas" description="Crie alertas nos concursos para acompanhar prazos." />
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <div className="text-ui font-semibold text-text">Notificacoes recentes</div>
            <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-xs">
              {notifications.length}
            </Badge>
          </div>
          {notifications.length ? (
            <div className="mt-3 space-y-2">
              {notifications.map((notification) => {
                const canOpen = Boolean(notification.contestId)
                const createdLabel = new Date(notification.createdAt).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })
                return (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => (notification.contestId ? onOpenContest(notification.contestId) : null)}
                    className={cn(
                      "w-full rounded-xl border border-border bg-background px-4 py-3 text-left transition-all",
                      canOpen ? "hover:border-brand-purple/40" : "cursor-default opacity-70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-small font-semibold text-text">{notification.title}</div>
                        <div className="mt-1 text-xs text-muted">{notification.description}</div>
                      </div>
                      <span className="text-xs text-muted">{createdLabel}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="mt-3">
              <EmptyPanel title="Sem notificacoes" description="Quando houver alertas, elas aparecem aqui." />
            </div>
          )}
        </div>
      </div>
    </SideDrawer>
  )
}

function PaginationFooter({
  page,
  pagination,
  setPage,
  isLoading,
}: {
  page: number
  pagination: ContestListResponse["pagination"] | null
  setPage: React.Dispatch<React.SetStateAction<number>>
  isLoading?: boolean
}) {
  if (!pagination || pagination.total_pages <= 1) return null

  const canPrev = page > 1
  const canNext = page < pagination.total_pages

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div className="text-xs text-muted">
        Página {page} de {pagination.total_pages} - {pagination.total} concursos
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          disabled={!canPrev || isLoading}
          aria-label="Anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          onClick={() => setPage((prev) => prev + 1)}
          disabled={!canNext || isLoading}
          aria-label="Proximo"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function EmptyPanel({
  title,
  description,
  icon,
}: {
  title: string
  description: string
  icon?: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-[color:var(--ds-surface-2)] p-6 text-center">
      {icon ? (
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-background text-muted">
          {icon}
        </div>
      ) : null}
      <div className="text-ui font-semibold text-text">{title}</div>
      <p className="mt-1 text-small text-muted">{description}</p>
    </div>
  )
}

const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("animate-pulse rounded-lg bg-[color:var(--ds-surface-2)]", className)} />
)

function ContestSkeletonCard() {
  return (
    <Card className="overflow-hidden">
      <div className="h-1 bg-[color:var(--ds-surface-2)]" />
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-6 w-28" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-8 w-8 rounded-full" />
          </div>
        </div>
        <div className="space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-9 w-24 rounded-full" />
      </CardContent>
    </Card>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-small text-[rgba(185,28,28,1)]">{message}</p>
}

function StatusPill({ category, children }: { category: ContestStatusCategory; children: React.ReactNode }) {
  const classes =
    category === "running"
      ? "border-emerald-200/70 bg-emerald-50 text-emerald-700"
      : category === "upcoming"
        ? "border-amber-200/70 bg-amber-50 text-amber-800"
        : "border-slate-200/70 bg-slate-100 text-slate-700"

  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-label font-semibold", classes)}>
      {children}
    </span>
  )
}

