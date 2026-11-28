"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { MouseEvent } from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import {
  ALERTS_COUNT_EVENT,
  ALERTS_FEED_EVENT,
  ALERTS_NEW_EVENT,
  getAlertsCountStorageKey,
  getAlertsFeedStorageKey,
  getAlertsHomeBadgeStorageKey,
  getCurrentAlertsStorageScope,
} from "@/lib/alerts-storage"
import { REVIEW_QUEUE_UPDATED_EVENT } from "@/lib/review-events"
import { CONTEST_WATCH_UPDATED_EVENT } from "@/lib/contest-watch"
import {
  Award,
  BellRing,
  UserCog,
  Bug,
  BookOpen,
  Briefcase,
  Building2,
  ChevronRight,
  FilePlus2,
  Sparkles,
  Home,
  CalendarDays,
  LogOut,
  Moon,
  PanelLeft,
  Radar,
  RotateCcw,
  Search,
  Sun,
  Dumbbell,
  Trophy,
  NotepadTextDashed,
  NotebookPen,
  ChartSpline,
  Headset,
  GraduationCap,
  Pencil,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/cn"
import { AlertsMenu } from "@/components/notifications/AlertsMenu"
import { RightSidebar } from "@/components/layout/RightSidebar"
import { useTheme } from "@/hooks/use-theme"
import { UserProfileMenu } from "@/components/landing/header/UserProfileMenu"

const AUTH_EVENT = "qs-auth-change"
const USER_KEY = "qs_user_profile_v1"
const SESSION_KEY = "qs_user_session"
const REDIRECT_KEY = "qs_auth_redirect"
const OPEN_LOGIN_EVENT = "qs-auth-open-login"
const SUPPORT_OPEN_EVENT = "qs-support-open"
const LEFT_SIDEBAR_COLLAPSED_KEY = "qs-left-sidebar-collapsed"
const LEFT_SIDEBAR_COLLAPSE_EVENT = "qs-left-sidebar-collapse-change"
const SUPERADMIN_ROLE_ID = 5
const MIN_NOTIFICATION_SOUND_INTERVAL_MS = 600
const MIN_REVIEW_REFRESH_INTERVAL_MS = 15_000

type AlertNotification = {
  id: string
  title: string
  description: string
  createdAt: string
  kind?: string
  contestId?: string | null
}

type StoredUser = {
  nomeCompleto?: string
  email?: string
  planoAtual?: {
    codigo?: string
    nome?: string
    periodicidade?: string
    status?: string
  }
}

type StoredSession = {
  accessToken?: string
  expiresAt?: string
}

type LeftSidebarProps = {
  hideLeftSidebar?: boolean
}

type ReviewQueueResponse = {
  data?: unknown[]
  pagination?: {
    total?: number
  }
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const getStoredProfile = () => {
  const raw = window.localStorage.getItem(USER_KEY)
  return parseJson<StoredUser>(raw)
}

const getStoredSession = () => {
  const raw = window.localStorage.getItem(SESSION_KEY)
  const parsed = parseJson<StoredSession | boolean>(raw)
  if (typeof parsed === "object" && parsed) return parsed
  if (raw === "true" || parsed === true) return { accessToken: "legacy" } as StoredSession
  return null
}

const isSessionValid = (session: StoredSession | null) => {
  if (!session || !session.accessToken) return false
  if (session.accessToken === "legacy") return false
  if (!session.expiresAt) return true
  const expiresAt = Date.parse(session.expiresAt)
  return Number.isFinite(expiresAt) ? expiresAt > Date.now() : true
}

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "US"
  const first = parts[0][0] ?? ""
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : ""
  return `${first}${last}`.toUpperCase()
}

const activeNavIconClassById: Record<string, string> = {
  inicio: "text-[#2563EB]",
  questoes: "text-[#7C3AED]",
  revisao: "text-[#6366F1]",
  anotacoes: "text-[#0F766E]",
  cronograma: "text-[#C026D3]",
  estatisticas: "text-[#0891B2]",
  ranking: "text-[#F59E0B]",
  conquistas: "text-[#9333EA]",
  concursos: "text-[#10B981]",
  taf: "text-[#0EA5E9]",
  scanner: "text-[#14B8A6]",
  "admin-questoes": "text-[#2563EB]",
  "admin-edicao-questoes": "text-[#1D4ED8]",
  "admin-assistente": "text-[#4F46E5]",
  "admin-profissoes": "text-[#6366F1]",
  "admin-bancas": "text-[#E11D48]",
  "admin-materias": "text-[#EA580C]",
  "admin-analise-bugs": "text-[#7C3AED]",
  "admin-crm": "text-[#0EA5E9]",
  "admin-monitoramento": "text-[#F59E0B]",
  "admin-usuarios": "text-[#14B8A6]",
}

function MobileBottomNavIcon({
  id,
  active,
  className,
}: {
  id: string
  active: boolean
  className?: string
}) {
  const strokeProps = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  }
  const activeStrokeProps = {
    ...strokeProps,
    strokeWidth: 2,
  }

  switch (id) {
    case "inicio":
      return active ? (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <path d="M3.2 12.2 13 4l9.8 8.2v9.1a1.8 1.8 0 0 1-1.8 1.8h-3.6v-6.6h-8.8v6.6H5a1.8 1.8 0 0 1-1.8-1.8v-9.1Z" fill="currentColor" />
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <path d="M3.2 12.2 13 4l9.8 8.2v9.1a1.8 1.8 0 0 1-1.8 1.8h-3.6v-6.6h-8.8v6.6H5a1.8 1.8 0 0 1-1.8-1.8v-9.1Z" {...strokeProps} />
        </svg>
      )
    case "questoes":
      return active ? (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <rect x="3.5" y="4.5" width="19" height="17" rx="3.2" fill="currentColor" />
          <g fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m7.5 9 1.6 1.6L12 7.8" />
            <path d="M14.5 9.7h4.3" />
            <path d="m7.5 15 1.6 1.6L12 13.8" />
            <path d="M14.5 15.7h4.3" />
          </g>
        </svg>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <g {...strokeProps}>
            <rect x="3.5" y="4.5" width="19" height="17" rx="3.2" />
            <path d="m7.5 9 1.6 1.6L12 7.8" />
            <path d="M14.5 9.7h4.3" />
            <path d="m7.5 15 1.6 1.6L12 13.8" />
            <path d="M14.5 15.7h4.3" />
          </g>
        </svg>
      )
    case "revisao":
      return (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <g {...(active ? activeStrokeProps : strokeProps)}>
            <path d="M5 13a8 8 0 1 0 2.4-5.7" />
            <path d="M4 4v4.5h4.5" />
          </g>
        </svg>
      )
    case "cronograma":
      return (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <g {...(active ? activeStrokeProps : strokeProps)}>
            <rect x="3.5" y="5.5" width="19" height="16" rx="3" />
            <path d="M3.5 10h19" />
            <path d="M8 3.5v3.5M18 3.5v3.5" />
          </g>
        </svg>
      )
    case "mais":
      return (
        <svg aria-hidden="true" viewBox="0 0 26 26" className={className}>
          <g fill="currentColor">
            <circle cx="6.5" cy="13" r="1.8" />
            <circle cx="13" cy="13" r="1.8" />
            <circle cx="19.5" cy="13" r="1.8" />
          </g>
        </svg>
      )
    default:
      return null
  }
}

export function LeftSidebar({ hideLeftSidebar = false }: LeftSidebarProps) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const [isHydrated, setIsHydrated] = useState(false)
  const [isAuthed, setIsAuthed] = useState(false)
  const [user, setUser] = useState<StoredUser | null>(null)
  const [alertsStorageScope, setAlertsStorageScope] = useState(() => getCurrentAlertsStorageScope())
  const [alertsCount, setAlertsCount] = useState(0)
  const [alertNotifications, setAlertNotifications] = useState<AlertNotification[]>([])
  const [hasHomeUnreadDot, setHasHomeUnreadDot] = useState(false)
  const [isMobileQuickMenuOpen, setIsMobileQuickMenuOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [reviewPendingCount, setReviewPendingCount] = useState(0)
  const notificationAudioContextRef = useRef<AudioContext | null>(null)
  const lastNotificationSoundAtRef = useRef(0)
  const lastReviewRefreshAtRef = useRef(0)
  const isDarkTheme = theme === "dark"
  const isHome = pathname === "/"
  const compactAlertsCount = alertsCount > 99 ? "99+" : String(alertsCount)
  const showHomeUnreadDot = hasHomeUnreadDot && pathname !== "/"

  const playNotificationSound = useCallback(() => {
    if (typeof window === "undefined") return
    const now = Date.now()
    if (now - lastNotificationSoundAtRef.current < MIN_NOTIFICATION_SOUND_INTERVAL_MS) return
    lastNotificationSoundAtRef.current = now

    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return

      if (!notificationAudioContextRef.current) {
        notificationAudioContextRef.current = new AudioContextCtor()
      }

      const context = notificationAudioContextRef.current
      if (!context) return
      if (context.state === "suspended") {
        void context.resume()
      }

      const startAt = context.currentTime
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.exponentialRampToValueAtTime(0.035, startAt + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28)

      const oscillator = context.createOscillator()
      oscillator.type = "sine"
      oscillator.frequency.setValueAtTime(880, startAt)
      oscillator.frequency.exponentialRampToValueAtTime(660, startAt + 0.22)
      oscillator.connect(gain)
      gain.connect(context.destination)

      oscillator.start(startAt)
      oscillator.stop(startAt + 0.3)
    } catch {
      // ignore playback errors (autoplay policies/device limits)
    }
  }, [])

  const persistHomeUnreadDot = useCallback(
    (nextVisible: boolean) => {
      const key = getAlertsHomeBadgeStorageKey(alertsStorageScope)
      if (nextVisible) {
        window.sessionStorage.setItem(key, "1")
      } else {
        window.sessionStorage.removeItem(key)
      }
      setHasHomeUnreadDot(nextVisible)
    },
    [alertsStorageScope],
  )

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    setIsMobileQuickMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!hideLeftSidebar) return
    setIsMobileQuickMenuOpen(false)
  }, [hideLeftSidebar])

  useEffect(() => {
    if (!isMobileQuickMenuOpen) return
    const handleEscClose = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileQuickMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handleEscClose)
    return () => {
      window.removeEventListener("keydown", handleEscClose)
    }
  }, [isMobileQuickMenuOpen])

  useEffect(() => {
    if (!isMobileQuickMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isMobileQuickMenuOpen])

  useEffect(() => {
    const syncSidebarState = () => {
      const collapsed = window.localStorage.getItem(LEFT_SIDEBAR_COLLAPSED_KEY) === "1"
      setIsSidebarCollapsed(collapsed)
    }

    syncSidebarState()
    window.addEventListener(LEFT_SIDEBAR_COLLAPSE_EVENT, syncSidebarState as EventListener)
    window.addEventListener("storage", syncSidebarState)
    return () => {
      window.removeEventListener(LEFT_SIDEBAR_COLLAPSE_EVENT, syncSidebarState as EventListener)
      window.removeEventListener("storage", syncSidebarState)
    }
  }, [])

  useEffect(() => {
    const syncAuthState = () => {
      const session = getStoredSession()
      const validSession = isSessionValid(session)
      setIsAuthed(validSession)
      setUser(validSession ? getStoredProfile() : null)
      setAlertsStorageScope(getCurrentAlertsStorageScope())
    }

    syncAuthState()

    const handleAuthChange = () => syncAuthState()
    window.addEventListener(AUTH_EVENT, handleAuthChange as EventListener)
    window.addEventListener("storage", handleAuthChange)
    return () => {
      window.removeEventListener(AUTH_EVENT, handleAuthChange as EventListener)
      window.removeEventListener("storage", handleAuthChange)
    }
  }, [])

  useEffect(() => {
    if (!isAuthed) {
      setAlertsCount(0)
      setAlertNotifications([])
      persistHomeUnreadDot(false)
    }
  }, [isAuthed, persistHomeUnreadDot])

  useEffect(() => {
    return () => {
      if (notificationAudioContextRef.current) {
        void notificationAudioContextRef.current.close()
        notificationAudioContextRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const key = getAlertsHomeBadgeStorageKey(alertsStorageScope)
    const stored = window.sessionStorage.getItem(key) === "1"
    setHasHomeUnreadDot(pathname === "/" ? false : stored)
  }, [alertsStorageScope, pathname])

  useEffect(() => {
    if (pathname !== "/") return
    persistHomeUnreadDot(false)
  }, [pathname, persistHomeUnreadDot])

  useEffect(() => {
    const handleNewAlert = (event: Event) => {
      const detail = (event as CustomEvent<{ scope?: string; notificationId?: string }>).detail
      if (detail?.scope && detail.scope !== alertsStorageScope) return

      playNotificationSound()
      if (pathname === "/") {
        persistHomeUnreadDot(false)
        return
      }
      persistHomeUnreadDot(true)
    }

    window.addEventListener(ALERTS_NEW_EVENT, handleNewAlert as EventListener)
    return () => {
      window.removeEventListener(ALERTS_NEW_EVENT, handleNewAlert as EventListener)
    }
  }, [alertsStorageScope, pathname, persistHomeUnreadDot, playNotificationSound])

  useEffect(() => {
    const cached = Number(
      window.sessionStorage.getItem(getAlertsCountStorageKey(alertsStorageScope)) ?? "0",
    )
    if (Number.isFinite(cached) && cached >= 0) {
      setAlertsCount(cached)
    } else {
      setAlertsCount(0)
    }
  }, [alertsStorageScope])

  useEffect(() => {
    const handleAlertsCount = (event: Event) => {
      const detail = (event as CustomEvent<{ count?: number; scope?: string }>).detail
      if (detail?.scope && detail.scope !== alertsStorageScope) return
      setAlertsCount(typeof detail?.count === "number" ? detail.count : 0)
    }
    window.addEventListener(ALERTS_COUNT_EVENT, handleAlertsCount as EventListener)
    return () => {
      window.removeEventListener(ALERTS_COUNT_EVENT, handleAlertsCount as EventListener)
    }
  }, [alertsStorageScope])

  useEffect(() => {
    const cached = parseJson<AlertNotification[]>(
      window.sessionStorage.getItem(getAlertsFeedStorageKey(alertsStorageScope)),
    )
    if (Array.isArray(cached)) {
      setAlertNotifications(cached)
    } else {
      setAlertNotifications([])
    }
  }, [alertsStorageScope])

  useEffect(() => {
    const handleAlertsFeed = (event: Event) => {
      const detail = (event as CustomEvent<{ notifications?: AlertNotification[]; scope?: string }>)
        .detail
      if (detail?.scope && detail.scope !== alertsStorageScope) return
      setAlertNotifications(Array.isArray(detail?.notifications) ? detail.notifications : [])
    }
    window.addEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    return () => {
      window.removeEventListener(ALERTS_FEED_EVENT, handleAlertsFeed as EventListener)
    }
  }, [alertsStorageScope])

  const roleId = useMemo(() => {
    if (!isHydrated) return null
    const session = getStoredSession()
    if (!session?.accessToken) return null
    return getJwtRoleId(session.accessToken)
  }, [isHydrated])
  const isSuperAdmin = roleId === SUPERADMIN_ROLE_ID

  const refreshReviewPendingCount = useCallback(
    async (options?: { force?: boolean }) => {
      if (!isAuthed || isSuperAdmin) {
        setReviewPendingCount(0)
        lastReviewRefreshAtRef.current = 0
        return
      }

      const now = Date.now()
      if (
        !options?.force &&
        now - lastReviewRefreshAtRef.current < MIN_REVIEW_REFRESH_INTERVAL_MS
      ) {
        return
      }
      lastReviewRefreshAtRef.current = now

      try {
        const response = await apiFetch<ReviewQueueResponse>("/review?page=1&page_size=1", {
          method: "GET",
          cache: "no-store",
        })
        const totalCandidate = response.pagination?.total
        const parsedTotal =
          typeof totalCandidate === "number" ? totalCandidate : Number(totalCandidate ?? 0)
        if (Number.isFinite(parsedTotal) && parsedTotal >= 0) {
          setReviewPendingCount(Math.max(0, Math.trunc(parsedTotal)))
          return
        }
        setReviewPendingCount(Array.isArray(response.data) ? response.data.length : 0)
      } catch {
        // keep current badge value on temporary failures
      }
    },
    [isAuthed, isSuperAdmin],
  )

  useEffect(() => {
    if (!isAuthed || isSuperAdmin) {
      setReviewPendingCount(0)
      lastReviewRefreshAtRef.current = 0
      return
    }
    void refreshReviewPendingCount({ force: true })
  }, [isAuthed, isSuperAdmin, refreshReviewPendingCount])

  useEffect(() => {
    if (!isAuthed || isSuperAdmin) return

    const handleReviewQueueUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ total?: number }>).detail
      const totalCandidate = detail?.total
      const parsedTotal = typeof totalCandidate === "number" ? totalCandidate : Number.NaN
      if (Number.isFinite(parsedTotal) && parsedTotal >= 0) {
        setReviewPendingCount(Math.max(0, Math.trunc(parsedTotal)))
        return
      }
      void refreshReviewPendingCount({ force: true })
    }

    const handleWindowFocus = () => {
      void refreshReviewPendingCount()
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return
      void refreshReviewPendingCount()
    }

    window.addEventListener(REVIEW_QUEUE_UPDATED_EVENT, handleReviewQueueUpdate as EventListener)
    window.addEventListener("focus", handleWindowFocus)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.removeEventListener(
        REVIEW_QUEUE_UPDATED_EVENT,
        handleReviewQueueUpdate as EventListener,
      )
      window.removeEventListener("focus", handleWindowFocus)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [isAuthed, isSuperAdmin, refreshReviewPendingCount])

  const [contestWatchNewCount, setContestWatchNewCount] = useState(0)

  useEffect(() => {
    if (!isAuthed || !isSuperAdmin) {
      setContestWatchNewCount(0)
      return
    }

    const refreshContestWatchCount = async () => {
      try {
        const summary = await apiFetch<{ new_count?: number }>("/admin/contest-watch/summary", {
          method: "GET",
          cache: "no-store",
        })
        const parsed = Number(summary?.new_count ?? 0)
        setContestWatchNewCount(Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0)
      } catch {
        // keep current badge value on temporary failures
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshContestWatchCount()
    }

    void refreshContestWatchCount()
    const interval = window.setInterval(() => void refreshContestWatchCount(), 5 * 60 * 1000)
    window.addEventListener(CONTEST_WATCH_UPDATED_EVENT, refreshContestWatchCount)
    window.addEventListener("focus", refreshContestWatchCount)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener(CONTEST_WATCH_UPDATED_EVENT, refreshContestWatchCount)
      window.removeEventListener("focus", refreshContestWatchCount)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [isAuthed, isSuperAdmin])

  const currentPage = useMemo(() => {
    if (pathname === "/") return "inicio"
    if (pathname === "/questoes") return "questoes"
    if (pathname.startsWith("/revisao")) return "revisao"
    if (pathname === "/anotacoes" || pathname.startsWith("/anotacoes/")) return "anotacoes"
    if (pathname === "/cronograma") return "cronograma"
    if (pathname === "/progresso") return "estatisticas"
    if (pathname === "/ranking") return "ranking"
    if (pathname === "/conquistas") return "conquistas"
    if (pathname === "/concursos") return "concursos"
    if (pathname === "/taf") return "taf"
    if (pathname === "/scanner" || pathname.startsWith("/scanner/")) return "scanner"
    if (pathname.startsWith("/admin/questoes")) return "admin-questoes"
    if (pathname.startsWith("/admin/edicao-questoes")) return "admin-edicao-questoes"
    if (pathname.startsWith("/admin/assistente")) return "admin-assistente"
    if (pathname.startsWith("/admin/bancas")) return "admin-bancas"
    if (pathname.startsWith("/admin/profissoes")) return "admin-profissoes"
    if (pathname.startsWith("/admin/materias")) return "admin-materias"
    if (pathname.startsWith("/admin/analise-bugs")) return "admin-analise-bugs"
    if (pathname.startsWith("/admin/crm")) return "admin-crm"
    if (pathname.startsWith("/admin/monitoramento")) return "admin-monitoramento"
    if (pathname.startsWith("/admin/usuarios")) return "admin-usuarios"
    return null
  }, [pathname])

  const profile = useMemo(() => {
    if (!isAuthed) return null
    const name = user?.nomeCompleto ?? user?.email ?? "Usuário"
    const initials = getInitials(name)
    return { name, initials, planoAtual: user?.planoAtual }
  }, [isAuthed, user])

  const handleLogout = async () => {
    try {
      await apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" })
    } catch (error) {
      console.error("Logout error", error)
    } finally {
      window.localStorage.removeItem(USER_KEY)
      window.localStorage.removeItem(SESSION_KEY)
      document.cookie = "qs_auth=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax"
      document.cookie = "qs_access=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax"
      window.dispatchEvent(new CustomEvent(AUTH_EVENT))
      window.location.assign("/login")
    }
  }

  const handleProtectedNav = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (isAuthed) return
    event.preventDefault()
    window.localStorage.setItem(REDIRECT_KEY, href)
    window.dispatchEvent(new CustomEvent(OPEN_LOGIN_EVENT))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleComingSoon = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
  }

  const handleActiveNav = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
  }

  const navItems = useMemo(() => {
    if (isSuperAdmin) {
      return [
        {
          id: "admin-questoes",
          label: "Questões",
          href: "/admin/questoes",
          icon: FilePlus2,
          iconColor: "text-[#2563EB]",
        },
        {
          id: "admin-edicao-questoes",
          label: "Edição Questões",
          href: "/admin/edicao-questoes",
          icon: Pencil,
          iconColor: "text-[#1D4ED8]",
        },
        {
          id: "admin-assistente",
          label: "Assistente",
          href: "/admin/assistente",
          icon: Sparkles,
          iconColor: "text-[#4F46E5]",
        },
        {
          id: "admin-profissoes",
          label: "Profissão",
          href: "/admin/profissoes",
          icon: Briefcase,
          iconColor: "text-[#6366F1]",
        },
        {
          id: "admin-bancas",
          label: "Banca",
          href: "/admin/bancas",
          icon: Building2,
          iconColor: "text-[#E11D48]",
        },
        {
          id: "admin-materias",
          label: "Matéria",
          href: "/admin/materias",
          icon: BookOpen,
          iconColor: "text-[#EA580C]",
        },
        {
          id: "admin-analise-bugs",
          label: "Analise de bugs",
          href: "/admin/analise-bugs",
          icon: Bug,
          iconColor: "text-[#7C3AED]",
        },
        {
          id: "admin-crm",
          label: "Gestao CRM",
          href: "/admin/crm",
          icon: Headset,
          iconColor: "text-[#0EA5E9]",
        },
        {
          id: "admin-monitoramento",
          label: "Monitoramento",
          href: "/admin/monitoramento",
          icon: BellRing,
          iconColor: "text-[#F59E0B]",
        },
        {
          id: "admin-usuarios",
          label: "Usuários",
          href: "/admin/usuarios",
          icon: UserCog,
          iconColor: "text-[#14B8A6]",
        },
        {
          id: "concursos",
          label: "Concursos",
          href: "/concursos",
          icon: Radar,
          iconColor: "text-[#10B981]",
        },
      ] as const
    }

    return [
      { id: "inicio", label: "Início", href: "/", icon: Home, iconColor: "text-[#2563EB]" },
      {
        id: "questoes",
        label: "Questões",
        href: "/questoes",
        icon: NotepadTextDashed,
        iconColor: "text-[#7C3AED]",
      },
      {
        id: "revisao",
        label: "Revisão",
        href: "/revisao",
        icon: RotateCcw,
        iconColor: "text-[#6366F1]",
      },
      {
        id: "anotacoes",
        label: "Anotações",
        href: "/anotacoes",
        icon: NotebookPen,
        iconColor: "text-[#0F766E]",
      },
      {
        id: "cronograma",
        label: "Cronograma",
        href: "/cronograma",
        icon: CalendarDays,
        iconColor: "text-[#C026D3]",
      },
      {
        id: "estatisticas",
        label: "Desempenho",
        href: "/progresso",
        icon: ChartSpline,
        iconColor: "text-[#0891B2]",
      },
      {
        id: "ranking",
        label: "Ranking",
        href: "/ranking",
        icon: Trophy,
        iconColor: "text-[#F59E0B]",
      },
      {
        id: "conquistas",
        label: "Conquistas",
        href: "/conquistas",
        icon: Award,
        iconColor: "text-[#9333EA]",
      },
      {
        id: "concursos",
        label: "Radar",
        href: "/concursos",
        icon: Radar,
        iconColor: "text-[#10B981]",
      },
      {
        id: "taf",
        label: "TAF",
        href: "/taf",
        icon: Dumbbell,
        iconColor: "text-[#0EA5E9]",
        comingSoon: true,
      },
      {
        id: "scanner",
        label: "Scanner",
        href: "/scanner",
        icon: Search,
        iconColor: "text-[#14B8A6]",
        comingSoon: true,
      },
      {
        id: "professores",
        label: "Professores",
        href: "/professores",
        icon: GraduationCap,
        iconColor: "text-[#2563EB]",
        comingSoon: true,
      },
    ] as const
  }, [isSuperAdmin])

  const mobileSecondaryDescriptions: Record<string, string> = {
    concursos: "Topicos por dominar",
    estatisticas: "Estatisticas e graficos",
    anotacoes: "Resumo do que importa",
    ranking: "Sua posicao da semana",
    conquistas: "Marcos da sua evolucao",
    suporte: "Fale com a gente",
  }

  const mobileSecondaryIconClassById: Record<string, string> = {
    concursos: "bg-[#5B5CFF]/10 text-[#5B5CFF]",
    estatisticas: "bg-[#7A4DFF]/10 text-[#7A4DFF]",
    anotacoes: "bg-[#4F6BFF]/10 text-[#4F6BFF]",
    ranking: "bg-[#FF9500]/12 text-[#FF9500]",
    conquistas: "bg-[#8B4CFF]/10 text-[#8B4CFF]",
    suporte: "bg-[#34C759]/10 text-[#34C759]",
  }

  const mobilePrimaryNavItems = useMemo(() => {
    if (isSuperAdmin) {
      return navItems.filter(
        (item) =>
          item.id === "admin-questoes" ||
          item.id === "admin-profissoes" ||
          item.id === "admin-bancas",
      )
    }
    return navItems.filter(
      (item) =>
        item.id === "inicio" ||
        item.id === "questoes" ||
        item.id === "revisao" ||
        item.id === "cronograma",
    )
  }, [isSuperAdmin, navItems])

  const mobileSecondaryNavItems = useMemo(() => {
    const primaryIds = new Set<string>(mobilePrimaryNavItems.map((item) => item.id))
    return navItems.filter((item) => !primaryIds.has(item.id))
  }, [mobilePrimaryNavItems, navItems])

  const handleMobileMenuSelect = (item: { id: string; href: string; comingSoon?: boolean }) => {
    setIsMobileQuickMenuOpen(false)
    if (item.comingSoon) return
    if (currentPage === item.id) return
    if (!isAuthed && item.href !== "/") {
      window.localStorage.setItem(REDIRECT_KEY, item.href)
      window.dispatchEvent(new CustomEvent(OPEN_LOGIN_EVENT))
      window.scrollTo({ top: 0, behavior: "smooth" })
      return
    }
    window.location.assign(item.href)
  }

  const handleOpenSupport = () => {
    setIsMobileQuickMenuOpen(false)
    window.dispatchEvent(new CustomEvent(SUPPORT_OPEN_EVENT))
  }

  const handleToggleSidebarCollapse = () => {
    const next = !isSidebarCollapsed
    setIsSidebarCollapsed(next)
    window.localStorage.setItem(LEFT_SIDEBAR_COLLAPSED_KEY, next ? "1" : "0")
    window.dispatchEvent(new CustomEvent(LEFT_SIDEBAR_COLLAPSE_EVENT))
  }

  const headerActionButtonClass =
    "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-[color:var(--ds-surface-2)] text-muted transition-colors duration-150 ease-out hover:border-brand-purple/35 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35"

  const mobileHeaderActionButtonClass = cn(
    "relative inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
    isDarkTheme
      ? "border border-border/80 bg-[color:var(--ds-surface-modal)] text-text hover:bg-[color:var(--brand-purple-dark)]/80"
      : "bg-[rgba(120,120,128,0.14)] text-[rgba(60,60,67,0.85)] hover:bg-[rgba(120,120,128,0.2)] hover:text-text",
  )

  const mobileChromeSurfaceClass = isDarkTheme
    ? "bg-[color:var(--ds-surface-modal)]"
    : "bg-[rgba(248,248,250,0.82)] backdrop-blur-[28px]"

  const mobileHeaderSurfaceClass = isDarkTheme
    ? "bg-[color:var(--ds-bg)]"
    : "bg-[color:var(--ds-bg)]/94 backdrop-blur-xl"

  const mobileModalScrimClass = isDarkTheme
    ? "bg-black/52"
    : "bg-black/28 backdrop-blur-[2px]"

  const mobileActiveColorClass = "text-[color:var(--ds-primary)]"
  const mobileInactiveIconColorClass = isDarkTheme
    ? "text-[rgba(219,227,255,0.68)]"
    : "text-[rgba(60,60,67,0.62)]"
  const mobileInactiveLabelColorClass = isDarkTheme
    ? "text-[rgba(219,227,255,0.64)]"
    : "text-muted"
  const mobileInactiveMenuColorClass = isDarkTheme
    ? "text-[rgba(219,227,255,0.72)]"
    : "text-[rgba(60,60,67,0.82)]"

  return (
    <>
      <header
        className={cn(
          "fixed right-0 top-0 z-[1295] hidden h-[var(--app-header-height)] items-center border-b border-border/75 bg-[color:var(--ds-bg)]/95 px-6 backdrop-blur-md transition-[left] duration-150 ease-out motion-reduce:transition-none md:flex",
          hideLeftSidebar
            ? "left-0"
            : isSidebarCollapsed
              ? "left-[var(--app-sidebar-width-collapsed)]"
              : "left-[var(--app-sidebar-width-expanded)]",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="min-w-0 flex-1" aria-hidden="true" />

          {isAuthed ? (
            <div className="min-w-0 flex-1">
              <RightSidebar isHome={isHome} variant="header" />
            </div>
          ) : (
            <div className="hidden flex-1 lg:block" />
          )}

          <div className="flex flex-1 items-center justify-end gap-2">
            {isAuthed && profile ? (
              <>
                <AlertsMenu
                  ariaLabel="Abrir notificações"
                  buttonClassName={headerActionButtonClass}
                  iconClassName="h-[18px] w-[18px]"
                  dropdownAlign="end"
                />

                <UserProfileMenu
                  user={{ name: profile.name, planoAtual: profile.planoAtual }}
                  onLogout={handleLogout}
                  variant="header"
                  isActive={pathname.startsWith("/conta")}
                />
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-xl border border-border/80 px-4 text-ui font-semibold text-text hover:bg-[color:var(--ds-surface-2)]"
                onClick={() => {
                  window.localStorage.setItem(REDIRECT_KEY, pathname || "/")
                  window.dispatchEvent(new CustomEvent(OPEN_LOGIN_EVENT))
                  window.scrollTo({ top: 0, behavior: "smooth" })
                }}
              >
                Entrar
              </Button>
            )}
          </div>
        </div>
      </header>

      <header className={cn("fixed inset-x-0 top-0 z-[1295] md:hidden", mobileHeaderSurfaceClass)}>
        <div className="flex min-h-[var(--app-header-height)] w-full items-center justify-between px-5 py-3">
          <div className="min-w-0 flex-1 pr-3" aria-hidden="true" />

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkTheme ? "Ativar modo claro" : "Ativar modo escuro"}
              title={isDarkTheme ? "Tema escuro ativo" : "Tema claro ativo"}
              className={mobileHeaderActionButtonClass}
            >
              {isDarkTheme ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {isAuthed && profile ? (
              <UserProfileMenu
                user={{ name: profile.name, planoAtual: profile.planoAtual }}
                onLogout={handleLogout}
                variant="mobile"
                isActive={pathname.startsWith("/conta")}
              />
            ) : null}
          </div>
        </div>
      </header>

      {hideLeftSidebar ? null : (
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-[1180] hidden border-r border-border/80 bg-surface transition-[width] duration-150 ease-out motion-reduce:transition-none md:flex",
            isSidebarCollapsed
              ? "w-[var(--app-sidebar-width-collapsed)]"
              : "w-[var(--app-sidebar-width-expanded)]",
          )}
        >
          <div
            className={cn(
              "relative flex h-full w-full flex-col pb-4",
              isSidebarCollapsed ? "items-center gap-2 pt-2" : "items-start gap-4 pt-4",
            )}
          >
            <div className="w-full px-3">
              {isSidebarCollapsed ? (
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={handleToggleSidebarCollapse}
                    aria-label="Expandir menu lateral"
                    title="Expandir menu lateral"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-border/80 bg-[color:var(--ds-surface-2)] text-muted transition-colors duration-150 ease-out hover:border-brand-purple/35 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35"
                  >
                    <PanelLeft className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href="/"
                    prefetch={false}
                    className="inline-flex h-10 min-w-0 flex-1 items-center gap-2.5"
                  >
                    <Image
                      src="/images/login-img-hero.png"
                      alt="Estudo"
                      width={40}
                      height={40}
                      className="h-[40px] w-[40px] object-contain"
                      priority
                    />
                    <span className="truncate font-display text-lg font-extrabold leading-none tracking-tight text-text">
                      {isSuperAdmin ? "Admin" : "Estudo"}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleToggleSidebarCollapse}
                    aria-label="Minimizar menu lateral"
                    title="Minimizar menu lateral"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border/80 bg-[color:var(--ds-surface-2)] text-muted transition-colors duration-150 ease-out hover:border-brand-purple/35 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35"
                  >
                    <PanelLeft className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex w-full flex-1 flex-col">
              <nav
                className={cn(
                  "flex w-full flex-1 flex-col gap-[1px]",
                  isSidebarCollapsed ? "items-center px-2" : "items-start px-3",
                )}
              >
                {navItems.map((item) => {
                  const Icon = item.icon
                  const isComingSoon = "comingSoon" in item && Boolean(item.comingSoon)
                  const isActive = !isComingSoon && currentPage === item.id
                  const badgeCount =
                    item.id === "revisao"
                      ? reviewPendingCount
                      : item.id === "admin-monitoramento"
                        ? contestWatchNewCount
                        : 0
                  const showCountBadge = !isSidebarCollapsed && badgeCount > 0
                  const showHomeDot = item.id === "inicio" && showHomeUnreadDot
                  return (
                    <Link
                      key={`desktop-left-${item.id}`}
                      href={isComingSoon ? "#" : item.href}
                      prefetch={false}
                      aria-label={item.label}
                      title={item.label}
                      aria-disabled={isComingSoon ? true : undefined}
                      onClick={(event) => {
                        if (isComingSoon) {
                          handleComingSoon(event)
                          return
                        }
                        if (isActive) {
                          handleActiveNav(event)
                          return
                        }
                        if (item.href !== "/") {
                          handleProtectedNav(item.href)(event)
                        }
                      }}
                      className={cn(
                        "header-nav-link group relative flex items-center text-ui tracking-tight transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
                        isSidebarCollapsed
                          ? "h-[calc(var(--app-sidebar-item-height)-3px)] w-[44px] justify-center rounded-[var(--app-sidebar-item-radius)] px-0"
                          : "h-[calc(var(--app-sidebar-item-height)-3px)] w-full gap-[var(--app-sidebar-item-gap)] rounded-[var(--app-sidebar-item-radius)] px-[var(--app-sidebar-item-padding-x)]",
                        isActive
                          ? "bg-[color:var(--ds-menu-item-active-bg)] font-normal text-[color:var(--ds-text)] hover:text-[color:var(--ds-text)]"
                          : isComingSoon
                            ? "cursor-not-allowed font-normal text-[color:var(--ds-menu-item-disabled-text)]"
                            : "font-normal text-[color:var(--ds-text)] hover:bg-[color:var(--ds-menu-item-hover-bg)] hover:text-[color:var(--ds-text)]",
                      )}
                      data-active={isActive ? "true" : undefined}
                      data-tour-id={item.id}
                    >
                      <span className="relative inline-flex shrink-0">
                        <Icon
                          className="h-5 w-5 shrink-0 text-current transition-colors"
                        />
                        {showHomeDot ? (
                          <span className="pointer-events-none absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500" />
                        ) : null}
                      </span>
                      {isSidebarCollapsed ? null : <span className="truncate font-normal">{item.label}</span>}
                      {isComingSoon && !isSidebarCollapsed ? (
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-border/70 bg-[color:var(--ds-surface)] px-2 py-0.5 text-tiny font-semibold uppercase tracking-wider text-muted">
                          EM BREVE
                        </span>
                      ) : null}
                      {showCountBadge ? (
                        <span className="pointer-events-none ml-auto inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500 text-[10px] font-semibold leading-none text-white shadow-sm">
                          {badgeCount > 99 ? "99" : String(badgeCount)}
                        </span>
                      ) : null}
                    </Link>
                  )
                })}
                {isSuperAdmin && isAuthed ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Sair"
                    title="Sair"
                    className={cn(
                      "header-nav-link group relative flex items-center rounded-[var(--app-sidebar-item-radius)] text-ui font-medium tracking-tight text-[color:var(--ds-menu-item-text)] transition-colors duration-150 ease-out hover:bg-[color:var(--ds-menu-item-hover-bg)] hover:text-[color:var(--ds-menu-item-hover-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
                      isSidebarCollapsed
                        ? "h-[calc(var(--app-sidebar-item-height)-3px)] w-[44px] justify-center px-0"
                        : "h-[calc(var(--app-sidebar-item-height)-3px)] w-full gap-[var(--app-sidebar-item-gap)] px-[var(--app-sidebar-item-padding-x)]",
                    )}
                    data-tour-id="logout"
                  >
                    <LogOut className="h-5 w-5 shrink-0" />
                    {isSidebarCollapsed ? null : <span className="truncate">Sair</span>}
                  </button>
                ) : null}
              </nav>
              <div
                className={cn(
                  "mt-auto w-full border-t border-border/70 pt-3",
                  isSidebarCollapsed ? "px-2" : "px-3",
                )}
              >
                <button
                  type="button"
                  onClick={handleOpenSupport}
                  aria-label="Suporte"
                  title="Suporte"
                  className={cn(
                    "group relative flex items-center justify-center rounded-xl border border-border/80 bg-[color:var(--ds-control-bg)] text-[color:var(--ds-menu-item-text)] transition-colors duration-150 ease-out hover:border-brand-blue/35 hover:bg-[color:var(--ds-control-hover-bg)] hover:text-[color:var(--ds-menu-item-hover-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
                    isSidebarCollapsed ? "h-11 w-[44px] px-0" : "h-11 w-full gap-2 px-4",
                  )}
                  data-tour-id="support"
                >
                  <Headset className="h-5 w-5 shrink-0 text-[color:var(--brand-blue)]" />
                  {isSidebarCollapsed ? null : <span className="truncate text-sm font-medium">Suporte</span>}
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {hideLeftSidebar ? null : (
        <>
          <nav
            className={cn(
              "fixed inset-x-0 bottom-0 top-auto z-[1300] border-t md:hidden",
              isDarkTheme ? "border-border/80" : "border-border/75",
              mobileChromeSurfaceClass,
            )}
          >
            <div className="w-full pb-[max(22px,env(safe-area-inset-bottom))] pt-1.5">
              <div className="relative grid h-[72px] grid-cols-5 items-center px-1">
                {mobilePrimaryNavItems.map((item) => {
                    const isComingSoon = "comingSoon" in item && Boolean(item.comingSoon)
                    const isActive = !isComingSoon && currentPage === item.id
                    const showHomeDot = item.id === "inicio" && showHomeUnreadDot

                    return (
                      <Link
                        key={`mobile-primary-${item.id}`}
                        href={isComingSoon ? "#" : item.href}
                        prefetch={false}
                        aria-label={item.label}
                        aria-disabled={isComingSoon ? true : undefined}
                        onClick={(event) => {
                          setIsMobileQuickMenuOpen(false)
                          if (isComingSoon) {
                            handleComingSoon(event)
                            return
                          }
                          if (isActive) {
                            handleActiveNav(event)
                            return
                          }
                          if (item.href !== "/") {
                            handleProtectedNav(item.href)(event)
                          }
                        }}
                        className="relative flex h-full flex-col items-center justify-center gap-[3px]"
                        data-active={isActive ? "true" : undefined}
                      >
                        <span className="relative inline-flex">
                          <MobileBottomNavIcon
                            id={item.id}
                            active={isActive}
                            className={cn(
                              "h-[26px] w-[26px] transition-colors",
                              isActive ? mobileActiveColorClass : mobileInactiveIconColorClass,
                            )}
                          />
                          {showHomeDot ? (
                            <span className="pointer-events-none absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500" />
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            "max-w-full truncate px-1 text-[11px] font-medium leading-none tracking-[-0.01em]",
                            isActive ? mobileActiveColorClass : mobileInactiveLabelColorClass,
                          )}
                        >
                          {item.label}
                        </span>
                      </Link>
                    )
                  })}

                <button
                  type="button"
                  aria-label="Abrir menu Mais"
                  onClick={() => setIsMobileQuickMenuOpen((prev) => !prev)}
                  className="relative flex h-full flex-col items-center justify-center gap-[3px]"
                >
                  <MobileBottomNavIcon
                    id="mais"
                    active={isMobileQuickMenuOpen}
                    className={cn(
                      "h-[26px] w-[26px] transition-colors",
                      isMobileQuickMenuOpen ? mobileActiveColorClass : mobileInactiveMenuColorClass,
                    )}
                  />
                  <span
                    className={cn(
                      "text-[11px] font-medium leading-none tracking-[-0.01em]",
                      isMobileQuickMenuOpen ? mobileActiveColorClass : mobileInactiveLabelColorClass,
                    )}
                  >
                    Mais
                  </span>
                </button>
              </div>
              </div>

          </nav>

          <>
            <button
              type="button"
              aria-label="Fechar menu Mais"
              onClick={() => setIsMobileQuickMenuOpen(false)}
              className={cn(
                "fixed inset-0 z-[1340] transition-opacity duration-200 md:hidden",
                mobileModalScrimClass,
                isMobileQuickMenuOpen ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            />
            <div
              className={cn(
                "fixed inset-x-0 bottom-0 z-[1350] w-full max-h-[78dvh] overflow-hidden rounded-t-[20px] transition-transform duration-300 md:hidden",
                isDarkTheme
                  ? "bg-[color:var(--ds-bg)] shadow-[0_-18px_36px_rgba(0,0,0,0.42)]"
                  : "bg-[color:var(--ds-surface-2)] shadow-[0_-20px_40px_-10px_rgba(0,0,0,0.18)]",
                isMobileQuickMenuOpen ? "translate-y-0" : "pointer-events-none translate-y-full",
              )}
            >
              <div className="flex justify-center pt-3">
                <span
                  className={cn(
                    "h-[5px] w-9 rounded-full",
                    isDarkTheme ? "bg-[rgba(219,227,255,0.24)]" : "bg-[rgba(60,60,67,0.25)]",
                  )}
                />
              </div>
              <div className="overflow-y-auto px-4 pb-[max(26px,env(safe-area-inset-bottom))] pt-3">
                <div className="mb-4 flex items-center justify-between px-1">
                  <h2 className="text-[22px] font-semibold tracking-[-0.03em] text-text">Mais</h2>
                  <button
                    type="button"
                    onClick={() => setIsMobileQuickMenuOpen(false)}
                    aria-label="Fechar menu"
                    className={cn(
                      "inline-flex h-[30px] w-[30px] items-center justify-center rounded-full text-muted transition hover:text-text",
                      isDarkTheme
                        ? "border border-border/80 bg-[color:var(--ds-surface-modal)]"
                        : "bg-[rgba(120,120,128,0.16)]",
                    )}
                  >
                    <span className="text-lg leading-none">×</span>
                  </button>
                </div>

                <div
                  className={cn(
                    "overflow-hidden rounded-2xl",
                    isDarkTheme ? "bg-[color:var(--ds-surface-modal)]" : "bg-[color:var(--ds-surface)]",
                  )}
                >
                  {mobileSecondaryNavItems
                    .filter((item) => !("comingSoon" in item && item.comingSoon))
                    .map((item, index, filteredItems) => {
                      const Icon = item.icon
                      const isActive = currentPage === item.id
                      const subtitle = mobileSecondaryDescriptions[item.id] ?? "Abrir area"
                      return (
                        <button
                          key={`mobile-sheet-${item.id}`}
                          type="button"
                          onClick={() => handleMobileMenuSelect(item)}
                          className={cn(
                            "flex w-full items-center gap-3 px-[14px] py-[11px] text-left transition",
                            isActive
                              ? isDarkTheme
                                ? "bg-[rgba(139,76,255,0.16)]"
                                : "bg-[rgba(79,107,255,0.06)]"
                              : isDarkTheme
                                ? "hover:bg-[rgba(139,76,255,0.12)]"
                                : "hover:bg-[rgba(120,120,128,0.08)]",
                            index < filteredItems.length - 1 ? "border-b border-border/70" : "",
                          )}
                        >
                          <span
                            className={cn(
                              "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              isActive
                                ? isDarkTheme
                                  ? "bg-[rgba(139,76,255,0.22)] text-[color:var(--ds-primary)]"
                                  : "bg-[rgba(79,107,255,0.12)] text-[color:var(--ds-primary)]"
                                : mobileSecondaryIconClassById[item.id] ?? item.iconColor,
                            )}
                          >
                            <Icon className="h-[19px] w-[19px]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block text-[15px] font-medium tracking-[-0.02em]",
                                isActive ? mobileActiveColorClass : "text-text",
                              )}
                            >
                              {item.label}
                            </span>
                            <span className="block truncate text-[12px] leading-5 text-muted">{subtitle}</span>
                          </span>
                          <span
                            className={cn(
                              "text-base",
                              isActive
                                ? mobileActiveColorClass
                                : isDarkTheme
                                  ? "text-[rgba(219,227,255,0.28)]"
                                  : "text-[rgba(60,60,67,0.3)]",
                            )}
                          >
                            ›
                          </span>
                        </button>
                      )
                    })}

                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileQuickMenuOpen(false)
                      handleOpenSupport()
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 px-[14px] py-[11px] text-left transition",
                      isDarkTheme ? "hover:bg-[rgba(139,76,255,0.12)]" : "hover:bg-[rgba(120,120,128,0.08)]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                        mobileSecondaryIconClassById.suporte,
                      )}
                    >
                      <Headset className="h-[19px] w-[19px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium tracking-[-0.02em] text-text">Suporte</span>
                      <span className="block truncate text-[12px] leading-5 text-muted">Fale com a gente</span>
                    </span>
                    <span className={cn("text-base", isDarkTheme ? "text-[rgba(219,227,255,0.28)]" : "text-[rgba(60,60,67,0.3)]")}>›</span>
                  </button>
                </div>

                {mobileSecondaryNavItems.some(
                  (item) => "comingSoon" in item && item.comingSoon,
                ) ? (
                  <>
                    <div className="px-2 pb-2 pt-5 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
                      Em breve
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {mobileSecondaryNavItems
                        .filter((item) => "comingSoon" in item && item.comingSoon)
                        .map((item) => {
                          const Icon = item.icon
                          return (
                            <div
                              key={`mobile-sheet-soon-${item.id}`}
                              className={cn(
                                "flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-[14px] px-3 py-4 text-center text-muted opacity-50",
                                isDarkTheme ? "bg-[color:var(--ds-surface-modal)]" : "bg-[color:var(--ds-surface)]",
                              )}
                            >
                              <span
                                className={cn(
                                  "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                                  isDarkTheme ? "bg-[rgba(255,255,255,0.08)]" : "bg-[color:var(--ds-surface-2)]",
                                )}
                              >
                                <Icon className="h-5 w-5" />
                              </span>
                              <span className="text-[12px] font-medium leading-4">{item.label}</span>
                            </div>
                          )
                        })}
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </>
        </>
      )}
    </>
  )
}
