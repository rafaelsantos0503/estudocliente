"use client"

import type { ReactNode } from "react"
import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { HomeRightPanel } from "@/components/layout/HomeRightPanel"
import { LeftSidebar } from "@/components/layout/LeftSidebar"
import { SessionManager } from "@/components/auth/SessionManager"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { getJwtRoleId, getJwtSubject } from "@/lib/jwt"
import { applyTheme, isThemeLightLockedPath, resolveTheme } from "@/lib/theme"
import { apiFetch } from "@/lib/http"
import { OnboardingTour } from "@/components/onboarding/OnboardingTour"
import { AlertsRealtimeBridge } from "@/components/notifications/AlertsRealtimeBridge"
import { SupportWidget } from "@/components/support/SupportWidget"

type AppChromeProps = {
  children: ReactNode
  hasAuthCookie?: boolean
}

const AUTH_EVENT = "qs-auth-change"
const USER_KEY = "qs_user_profile_v1"
const ONBOARDING_DONE_KEY = "qs_onboarding_completed"
const LEFT_SIDEBAR_COLLAPSED_KEY = "qs-left-sidebar-collapsed"
const LEFT_SIDEBAR_COLLAPSE_EVENT = "qs-left-sidebar-collapse-change"
const LEFT_SIDEBAR_VISIBILITY_EVENT = "qs-left-sidebar-visibility-change"
const SESSION_SYNC_PENDING_STORAGE_KEY = "presenq_session_sync_pending"
const SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY = "presenq_session_finalization_nav_toast_pending"
const SESSION_FINALIZATION_PENDING_ID_KEY = "presenq_session_finalization_pending_id"
const SESSION_FINALIZATION_PENDING_USER_ID_KEY = "presenq_session_finalization_pending_user_id"
// Evento disparado pelas páginas produtoras (questoes/revisao) ao iniciar finalização.
// Permite que o tracker inicie imediatamente sem depender de mudança de pathname.
export const SESSION_FINALIZATION_START_EVENT = "session:finalization:start"
const SESSION_FINALIZATION_COMPLETE_EVENT = "session:finalization:complete"
const SESSION_FINALIZATION_REFRESH_EVENT = "session:finalization:refresh"
const HOME_DASHBOARD_REFRESH_EVENT = "qs-home-dashboard-refresh"
const SESSION_FINALIZATION_POLL_INTERVAL_MS = 2_000
const SESSION_FINALIZATION_OUTBOX_GRACE_MS = 12_000
// Tempo máximo na fase final antes de auto-completar quando o backend oscila.
const SESSION_FINALIZATION_FINALIZING_PHASE_MAX_MS = 10_000
// Timeout global: se após 90s o tracker ainda não concluiu, força a conclusão.
const SESSION_FINALIZATION_HARD_TIMEOUT_MS = 90_000

const getStoredUser = (): { firstAccess?: boolean } | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as { firstAccess?: boolean }
  } catch {
    return null
  }
}

const getStoredFirstAccess = (): boolean => Boolean(getStoredUser()?.firstAccess)
const getStoredOnboardingDone = (): boolean =>
  typeof window !== "undefined" && window.localStorage.getItem(ONBOARDING_DONE_KEY) === "1"

export function AppChrome({ children, hasAuthCookie = false }: AppChromeProps) {
  const pathname = usePathname()
  const isHome = pathname === "/"
  const [isLeftSidebarCollapsed, setIsLeftSidebarCollapsed] = useState(false)
  const [isLeftSidebarForceHidden, setIsLeftSidebarForceHidden] = useState(false)
  const [isFirstAccess, setIsFirstAccess] = useState(false)
  const [hasValidSession, setHasValidSession] = useState(hasAuthCookie)
  const [hasUserProfile, setHasUserProfile] = useState(false)
  const [isHydratingAuth, setIsHydratingAuth] = useState(hasAuthCookie)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const isOnboarding = pathname.startsWith("/onboarding")
  const isRenewal = pathname.startsWith("/renovar")
  const isPasswordReset = pathname.startsWith("/resetar-senha")
  const isPasswordSetup = pathname.startsWith("/completar-cadastro")
  const isPaymentStatus = pathname.startsWith("/pagamento")
  const isAuthThemeRoute = isThemeLightLockedPath(pathname)

  useEffect(() => {
    const sync = () => {
      const session = getStoredSession()
      const validSession = isSessionValid(session)
      const user = getStoredUser()
      const hasProfile = Boolean(user)
      const roleId = session?.accessToken ? getJwtRoleId(session.accessToken) : null
      const isAdmin = roleId === 5

      setHasValidSession(validSession)
      setHasUserProfile(hasProfile)
      const onboardingDone = getStoredOnboardingDone()
      const firstAccess = typeof user?.firstAccess === "boolean" ? user.firstAccess : null
      if (!onboardingDone && firstAccess === false) {
        window.localStorage.setItem(ONBOARDING_DONE_KEY, "1")
      }
      if (onboardingDone && firstAccess === true) {
        window.localStorage.removeItem(ONBOARDING_DONE_KEY)
      }
      setIsFirstAccess(validSession && firstAccess === true)
      setIsSuperAdmin(isAdmin)
      setIsHydratingAuth(false)
    }
    sync()
    window.addEventListener(AUTH_EVENT, sync as EventListener)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(AUTH_EVENT, sync as EventListener)
      window.removeEventListener("storage", sync)
    }
  }, [])

  // ─── Finalization Tracker ────────────────────────────────────────────────────
  // AppChrome nunca desmonta (é o layout raiz), portanto todos os refs são estáveis
  // durante toda a sessão do usuário. O tracker usa uma máquina de estados simples:
  //   IDLE → TRACKING (polling ativo) → DONE (completo ou timeout)
  //
  // O tracking roda silenciosamente para não expor detalhes internos ao cliente.
  // finalizationFinalizingAtRef + hard timeout garantem saída.
  // Conclusão é idempotente: finalizationCompletedRef impede dupla execução.

  const finalizationPollRef = useRef<number | null>(null)
  const finalizationHardTimeoutRef = useRef<number | null>(null)
  const finalizationPollStartedAtRef = useRef<number>(0)
  const finalizationFinalizingAtRef = useRef<number>(0)
  const finalizationConsecutiveDoneRef = useRef(0)
  const finalizationCompletedRef = useRef(false)

  const stopFinalizationPoll = () => {
    if (finalizationPollRef.current !== null) {
      window.clearInterval(finalizationPollRef.current)
      finalizationPollRef.current = null
    }
    if (finalizationHardTimeoutRef.current !== null) {
      window.clearTimeout(finalizationHardTimeoutRef.current)
      finalizationHardTimeoutRef.current = null
    }
    finalizationPollStartedAtRef.current = 0
    finalizationFinalizingAtRef.current = 0
    finalizationConsecutiveDoneRef.current = 0
  }

  const clearFinalizationStorage = () => {
    try {
      window.localStorage.removeItem(SESSION_SYNC_PENDING_STORAGE_KEY)
      window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY)
      window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_ID_KEY)
      window.localStorage.removeItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
    } catch { /* best effort */ }
  }

  const getCurrentSessionUserId = () => {
    const session = getStoredSession()
    const token = typeof session?.accessToken === "string" ? session.accessToken : ""
    return token ? getJwtSubject(token) : null
  }

  // Idempotente: pode ser chamada pelo polling E pelo socket simultaneamente.
  const finishFinalizationTracking = () => {
    if (finalizationCompletedRef.current) return
    finalizationCompletedRef.current = true
    stopFinalizationPoll()
    clearFinalizationStorage()
    window.dispatchEvent(new CustomEvent(SESSION_FINALIZATION_REFRESH_EVENT))
    // Atualiza o dashboard mesmo quando sessionSyncPending não está ativo na home
    // (usuário já estava na home antes da finalização ou voltou sem remontar).
    window.dispatchEvent(
      new CustomEvent(HOME_DASHBOARD_REFRESH_EVENT, {
        detail: { phase: "done", shouldRefresh: true },
      }),
    )
  }

  // Inicia o tracking de uma sessão pendente. Idempotente via pollRef guard.
  // Chamada por: (1) mudança de pathname, (2) montagem, (3) evento "session:finalization:start".
  const startFinalizationTracking = () => {
    const syncPending = window.localStorage.getItem(SESSION_SYNC_PENDING_STORAGE_KEY)
    if (syncPending !== "1") return
    if (finalizationPollRef.current !== null) return // já rodando

    const currentUserId = getCurrentSessionUserId()
    const rawPendingUserId = window.localStorage.getItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
    const pendingUserId = typeof rawPendingUserId === "string" ? rawPendingUserId.trim() : ""
    if (!currentUserId) { clearFinalizationStorage(); return }
    if (!pendingUserId) { clearFinalizationStorage(); return }
    if (pendingUserId !== currentUserId) { clearFinalizationStorage(); return }

    const rawSessionId = window.localStorage.getItem(SESSION_FINALIZATION_PENDING_ID_KEY)
    const sessionId = typeof rawSessionId === "string" ? rawSessionId.trim() : ""
    if (!sessionId.length) { clearFinalizationStorage(); return }

    try { window.localStorage.removeItem(SESSION_FINALIZATION_NAVIGATION_TOAST_STORAGE_KEY) } catch { /* best effort */ }

    // Reseta estado para nova sessão de tracking
    finalizationCompletedRef.current = false
    finalizationPollStartedAtRef.current = Date.now()
    finalizationFinalizingAtRef.current = 0
    finalizationConsecutiveDoneRef.current = 0
    // Timeout global: garante que o tracking nunca fique preso indefinidamente.
    finalizationHardTimeoutRef.current = window.setTimeout(() => {
      finishFinalizationTracking()
    }, SESSION_FINALIZATION_HARD_TIMEOUT_MS)

    const poll = async () => {
      // Fase final: se passou do limite, força conclusão.
      if (finalizationFinalizingAtRef.current > 0) {
        const finalizingElapsed = Date.now() - finalizationFinalizingAtRef.current
        if (finalizingElapsed >= SESSION_FINALIZATION_FINALIZING_PHASE_MAX_MS) {
          finishFinalizationTracking()
          return
        }
      }

      try {
        const status = await apiFetch<{ pending?: boolean; outbox_status?: string | null }>(
          `/sessions/finalization/status?session_id=${encodeURIComponent(sessionId)}`,
          { method: "GET", cache: "no-store" },
        )

        if (!status.pending) {
          const elapsedMs =
            finalizationPollStartedAtRef.current > 0
              ? Date.now() - finalizationPollStartedAtRef.current
              : Number.POSITIVE_INFINITY
          const outboxStatus =
            typeof status.outbox_status === "string" && status.outbox_status.trim().length > 0
              ? status.outbox_status
              : null

          // Grace period: outbox ainda não foi publicada, aguarda até 12s.
          // Sessões sem plano podem não gerar outbox, então depois da janela
          // de tolerância seguimos para conclusão silenciosa.
          if (outboxStatus === null && elapsedMs < SESSION_FINALIZATION_OUTBOX_GRACE_MS) {
            finalizationConsecutiveDoneRef.current = 0
            finalizationFinalizingAtRef.current = 0
            return
          }

          // Se a outbox existe mas ainda nao concluiu, aguarda para evitar
          // refresh prematuro com dados antigos no dashboard.
          if (outboxStatus !== null && outboxStatus !== "DONE") {
            finalizationConsecutiveDoneRef.current = 0
            finalizationFinalizingAtRef.current = 0
            return
          }

          // Fase finalizando: pending=false e outbox confirmada (ou grace expirada).
          // Marca o início desta fase para o timeout de 10s.
          if (finalizationFinalizingAtRef.current === 0) {
            finalizationFinalizingAtRef.current = Date.now()
          }
          finalizationConsecutiveDoneRef.current += 1

          // Caminho rápido: 2 confirmações consecutivas → conclui imediatamente.
          // Se a 2ª confirmação falhar, o finalizingPhaseTimeout (10s) resolve.
          if (finalizationConsecutiveDoneRef.current >= 2) {
            finishFinalizationTracking()
          }
          return
        }

        // Backend ainda processando: reseta fase finalizando (pode ter oscilado)
        finalizationFinalizingAtRef.current = 0
        finalizationConsecutiveDoneRef.current = 0
      } catch {
        // Erro transitório: mantém polling; hard timeout garante saída eventual.
      }
    }

    void poll()
    finalizationPollRef.current = window.setInterval(
      () => void poll(),
      SESSION_FINALIZATION_POLL_INTERVAL_MS,
    )
  }

  // Gatilho 1: mudança de pathname (comportamento original — mantido como fallback).
  useEffect(() => {
    startFinalizationTracking()
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  // Gatilho 2: montagem + evento direto das páginas produtoras.
  // Necessário para: (a) refresh F5, (b) finalização iniciada na mesma página
  // (pathname não muda), (c) usuário já estava na home quando a sessão finalizou.
  useEffect(() => {
    startFinalizationTracking()

    const handleStartEvent = () => startFinalizationTracking()
    window.addEventListener(SESSION_FINALIZATION_START_EVENT, handleStartEvent)
    return () => window.removeEventListener(SESSION_FINALIZATION_START_EVENT, handleStartEvent)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Gatilho 3: socket event (caminho rápido — bypassa polling completamente).
  useEffect(() => {
    const handleFinalizationComplete = (event: Event) => {
      const customEvent = event as CustomEvent<{ session_id?: string; user_id?: string }>
      const syncPending = window.localStorage.getItem(SESSION_SYNC_PENDING_STORAGE_KEY)
      if (syncPending !== "1") return

      const completedSessionId =
        typeof customEvent.detail?.session_id === "string" ? customEvent.detail.session_id.trim() : ""
      const completedUserId =
        typeof customEvent.detail?.user_id === "string" ? customEvent.detail.user_id.trim() : ""
      const currentUserId = getCurrentSessionUserId()
      const rawPendingUserId = window.localStorage.getItem(SESSION_FINALIZATION_PENDING_USER_ID_KEY)
      const pendingUserId = typeof rawPendingUserId === "string" ? rawPendingUserId.trim() : ""
      const trackedSessionIdRaw = window.localStorage.getItem(SESSION_FINALIZATION_PENDING_ID_KEY)
      const trackedSessionId = typeof trackedSessionIdRaw === "string" ? trackedSessionIdRaw.trim() : ""

      if (!currentUserId || !pendingUserId || !completedUserId) return
      if (completedUserId !== currentUserId) return
      if (pendingUserId !== currentUserId || pendingUserId !== completedUserId) return
      if (!trackedSessionId || !completedSessionId || completedSessionId !== trackedSessionId) return

      finishFinalizationTracking()
    }

    window.addEventListener(SESSION_FINALIZATION_COMPLETE_EVENT, handleFinalizationComplete)
    return () => {
      window.removeEventListener(SESSION_FINALIZATION_COMPLETE_EVENT, handleFinalizationComplete)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Sidebar ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    const syncSidebarState = () => {
      const collapsed = window.localStorage.getItem(LEFT_SIDEBAR_COLLAPSED_KEY) === "1"
      setIsLeftSidebarCollapsed(collapsed)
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
    const handleSidebarVisibility = (event: Event) => {
      const custom = event as CustomEvent<{ hidden?: boolean }>
      setIsLeftSidebarForceHidden(Boolean(custom.detail?.hidden))
    }

    window.addEventListener(LEFT_SIDEBAR_VISIBILITY_EVENT, handleSidebarVisibility as EventListener)
    return () => {
      window.removeEventListener(
        LEFT_SIDEBAR_VISIBILITY_EVENT,
        handleSidebarVisibility as EventListener,
      )
    }
  }, [])

  useEffect(() => {
    if (pathname !== "/questoes") {
      setIsLeftSidebarForceHidden(false)
    }
  }, [pathname])

  useEffect(() => {
    if (isAuthThemeRoute) {
      applyTheme("light")
      return
    }
    applyTheme(resolveTheme())
  }, [isAuthThemeRoute])

  const shouldBlockForFirstAccess = hasValidSession && isFirstAccess && !isSuperAdmin
  const shouldHideChrome =
    pathname === "/login" ||
    isRenewal ||
    isOnboarding ||
    shouldBlockForFirstAccess ||
    isHydratingAuth ||
    isPaymentStatus ||
    isPasswordReset ||
    isPasswordSetup
  const shouldBlockContent = shouldBlockForFirstAccess && !isOnboarding

  if (shouldBlockContent) {
    return (
      <div className="min-h-screen flex flex-col bg-[color:var(--ds-bg)]">
        <SessionManager />
        <SupportWidget />
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="inline-flex items-center gap-3 rounded-xl border border-border bg-[color:var(--ds-surface)] px-4 py-3 text-sm text-muted shadow-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
            Validando acesso...
          </div>
        </div>
      </div>
    )
  }

  const showHomeRightPanel = !shouldHideChrome && isHome
  const shouldHideLeftSidebar = isLeftSidebarForceHidden || pathname.startsWith("/simulados/")
  const shouldHideResolutionHelpers = shouldHideLeftSidebar
  const shouldReserveMobileBottomNavSpace = !shouldHideChrome && !shouldHideLeftSidebar

  return (
    <div
      className={[
        "min-h-screen flex flex-col",
        shouldReserveMobileBottomNavSpace
          ? "pb-[calc(72px+env(safe-area-inset-bottom))] md:pb-0"
          : "",
      ].join(" ")}
    >
      <SessionManager />
      <AlertsRealtimeBridge />
      <OnboardingTour />
      {shouldHideResolutionHelpers ? null : <SupportWidget />}
      {shouldHideChrome ? null : <LeftSidebar hideLeftSidebar={shouldHideLeftSidebar} />}
      {showHomeRightPanel ? <HomeRightPanel /> : null}
      <div
        className={[
          "flex-1 bg-[color:var(--ds-bg)] transition-[padding-left] duration-150 ease-out motion-reduce:transition-none",
          shouldHideChrome ? "" : "pt-[var(--app-header-height)]",
          shouldHideChrome
            ? ""
            : shouldHideLeftSidebar
              ? "md:pl-0"
              : isLeftSidebarCollapsed
                ? "md:pl-[var(--app-sidebar-width-collapsed)]"
                : "md:pl-[var(--app-sidebar-width-expanded)]",
          showHomeRightPanel ? "xl:pr-[360px]" : "",
        ].join(" ")}
      >
        <div key={pathname} className="page-transition">
          {children}
        </div>
      </div>
    </div>
  )
}
