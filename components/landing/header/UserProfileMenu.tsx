"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import dynamic from "next/dynamic"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/hooks/use-theme"
import { cn } from "@/lib/cn"
import { PAYMENTS_ENABLED } from "@/lib/features"
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LogOut,
  Moon,
  Settings,
  Sun,
  X,
} from "lucide-react"

type UserProfileMenuProps = {
  user: {
    name: string
    email?: string
    planoAtual?: {
      codigo?: string
      nome?: string
      periodicidade?: string
      status?: string
    }
  }
  onLogout: () => void | Promise<void>
  variant?: "desktop" | "mobile" | "sidebar" | "header"
  isActive?: boolean
}

const normalizeDisplayText = (value?: string) => value?.trim().replace(/\s+/g, " ") ?? ""

const getDisplayName = (rawName?: string, planName?: string) => {
  const normalizedName = normalizeDisplayText(rawName)
  if (!normalizedName) return "Usuário"

  const normalizedPlanName = normalizeDisplayText(planName)
  if (!normalizedPlanName) return normalizedName

  const lowerName = normalizedName.toLowerCase()
  const lowerPlanName = normalizedPlanName.toLowerCase()
  const lowerPlanLabel = `plano ${lowerPlanName}`

  if (lowerName.endsWith(` ${lowerPlanLabel}`)) {
    return normalizedName.slice(0, normalizedName.length - lowerPlanLabel.length - 1).trim() || normalizedName
  }

  if (lowerName.endsWith(` ${lowerPlanName}`)) {
    return normalizedName.slice(0, normalizedName.length - lowerPlanName.length - 1).trim() || normalizedName
  }

  return normalizedName
}

const getInitials = (name: string) => {
  const parts = normalizeDisplayText(name).split(/\s+/).filter(Boolean)
  if (!parts.length) return "US"
  if (parts.length === 1) {
    const token = parts[0] ?? ""
    if (token.length <= 2) return token.toUpperCase()
    return token[0]?.toUpperCase() ?? "US"
  }
  const first = parts[0][0] ?? ""
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : ""
  return `${first}${last}`.toUpperCase()
}

const getPlanRingClass = (planCode?: string) => {
  const ringOffset = "ring-offset-2 ring-offset-[color:var(--ds-surface)]"
  if (!planCode) return ""
  const normalized = planCode.trim().toUpperCase()
  if (normalized.startsWith("PRO")) {
    return `ring-2 ring-emerald-400 ${ringOffset}`
  }
  if (normalized.startsWith("PREMIUM")) {
    return `ring-2 ring-amber-400 ${ringOffset}`
  }
  if (normalized.startsWith("ESSENTIAL")) {
    return `ring-2 ring-sky-400 ${ringOffset}`
  }
  return `ring-2 ring-slate-300 ${ringOffset}`
}

const EmbeddedPlanosPage = dynamic(() => import("@/components/account/PlanosPage"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center p-6" role="status" aria-live="polite">
      <span
        aria-hidden
        className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[rgba(30,42,79,0.18)] border-t-brand-blue"
      />
    </div>
  ),
})

export function UserProfileMenu({
  user,
  onLogout,
  variant = "desktop",
  isActive = false,
}: UserProfileMenuProps) {
  const name = getDisplayName(user.name, user.planoAtual?.nome)
  const initials = getInitials(name)
  const planRingClass = PAYMENTS_ENABLED ? getPlanRingClass(user.planoAtual?.codigo) : ""
  const isMobileVariant = variant === "mobile"
  const isSidebarVariant = variant === "sidebar"
  const isHeaderVariant = variant === "header"
  const { theme, toggleTheme } = useTheme()
  const isDarkTheme = theme === "dark"
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isModalMounted, setIsModalMounted] = useState(false)
  const [isSettingsModalVisible, setIsSettingsModalVisible] = useState(false)
  const [mobileSettingsView, setMobileSettingsView] = useState<"menu" | "subscription">("menu")
  const [settingsTab, setSettingsTab] = useState<"plan" | "invoices">("plan")
  const [isManagingPlan, setIsManagingPlan] = useState(false)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const shouldUseExpandedMobileSheet =
    mobileSettingsView === "subscription" && (isManagingPlan || settingsTab === "invoices")
  const mobileAvatarActive = isActive || isDropdownOpen
  const planSummary =
    PAYMENTS_ENABLED && user.planoAtual?.nome ? `Plano ${user.planoAtual.nome}` : user.email || "Conta Estudo"
  const mobileMenuSurfaceClass = isDarkTheme
    ? "z-[1400] w-[240px] overflow-hidden rounded-[14px] border border-border/90 bg-[color:var(--ds-surface-modal)] p-0 text-[14px] leading-5 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.48),0_2px_8px_rgba(0,0,0,0.22)] backdrop-blur-none"
    : "z-[1400] w-[240px] overflow-hidden rounded-[14px] border border-black/5 bg-[rgba(245,245,247,0.86)] p-0 text-[14px] leading-5 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.1)] backdrop-blur-[28px]"
  const mobileMenuBorderClass = isDarkTheme ? "border-border/80" : "border-[rgba(60,60,67,0.18)]"
  const mobileMenuHoverClass = isDarkTheme
    ? "hover:bg-[rgba(139,76,255,0.12)]"
    : "hover:bg-[rgba(120,120,128,0.08)]"
  const mobileLogoutHoverClass = isDarkTheme
    ? "hover:bg-[rgba(255,59,48,0.12)]"
    : "hover:bg-[rgba(255,59,48,0.08)]"
  useEffect(() => {
    setIsModalMounted(true)
  }, [])

  useEffect(() => {
    if (!isSettingsOpen) {
      setIsSettingsModalVisible(false)
      setMobileSettingsView("menu")
      setSettingsTab("plan")
      setIsManagingPlan(false)
      return
    }

    const frameId = window.requestAnimationFrame(() => {
      setIsSettingsModalVisible(true)
    })

    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [isSettingsOpen])

  useEffect(() => {
    if (!isSettingsOpen) return

    const previousOverflow = document.body.style.overflow
    const handleEscClose = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsSettingsOpen(false)
      }
    }

    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", handleEscClose)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", handleEscClose)
    }
  }, [isSettingsOpen])

  return (
    <>
      <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
        <DropdownMenuTrigger asChild>
          {isMobileVariant ? (
            <button
              type="button"
              aria-label="Abrir perfil"
              className={cn(
                "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-[2px] transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
                mobileAvatarActive
                  ? "shadow-[0_0_0_2px_rgba(91,92,255,0.95),0_0_0_4px_rgba(91,92,255,0.18)]"
                  : "hover:shadow-[0_0_0_2px_rgba(91,92,255,0.24)]",
              )}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-brand-gradient text-[12px] font-semibold text-white"
                title={user.planoAtual?.nome ? `Plano: ${user.planoAtual.nome}` : undefined}
              >
                {initials}
              </span>
            </button>
          ) : isSidebarVariant ? (
            <Button
              type="button"
              variant="ghost"
              className={[
                "relative flex h-11 w-[197px] items-center gap-2 rounded-[4px] px-[14px] py-[10px]",
                "text-[14px] font-semibold leading-[14px] tracking-[0.01em] transition-colors",
                isActive
                  ? "bg-[color:var(--ds-surface-2)] text-[color:var(--ds-primary)]"
                  : "text-muted hover:bg-[color:var(--ds-surface-2)] hover:text-[color:var(--ds-primary)]",
              ].join(" ")}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-[10px] font-semibold text-white ${planRingClass}`}
                title={user.planoAtual?.nome ? `Plano: ${user.planoAtual.nome}` : undefined}
              >
                {initials}
              </span>
              <span className="truncate">{name}</span>
              <ChevronDown className="ml-auto h-4 w-4" />
            </Button>
          ) : isHeaderVariant ? (
            <button
              type="button"
              aria-label="Abrir perfil"
              className={[
                "inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/80 bg-[color:var(--ds-surface-2)] p-0 transition-colors duration-150 ease-out",
                "hover:border-brand-purple/40 hover:bg-[color:var(--ds-surface-2)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/35",
              ].join(" ")}
            >
              <span
                className={`flex h-[30px] w-[30px] items-center justify-center rounded-full bg-brand-gradient text-[11px] font-semibold text-white ${planRingClass}`}
                title={user.planoAtual?.nome ? `Plano: ${user.planoAtual.nome}` : undefined}
              >
                {initials}
              </span>
            </button>
          ) : (
            <Button
              variant="ghost"
              className="flex items-center gap-3 rounded-full border border-border bg-[color:var(--ds-surface)] py-1 pl-1 pr-3 hover:bg-[color:var(--ds-surface-2)]"
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-sm font-semibold text-white shadow-md ${planRingClass}`}
                title={user.planoAtual?.nome ? `Plano: ${user.planoAtual.nome}` : undefined}
              >
                {initials}
              </div>
              <span className="hidden max-w-[160px] truncate text-[14px] font-semibold leading-5 text-text lg:block">
                {name.toUpperCase()}
              </span>
              <ChevronDown className="h-4 w-4 text-muted" />
            </Button>
          )}
        </DropdownMenuTrigger>

        {isMobileVariant && isDropdownOpen
          ? createPortal(
              <button
                type="button"
                aria-label="Fechar menu de perfil"
                onClick={() => setIsDropdownOpen(false)}
                className="fixed inset-0 z-[1390] bg-black/10 md:hidden"
              />,
              document.body,
            )
          : null}

        <DropdownMenuContent
          side={isMobileVariant ? "bottom" : isSidebarVariant ? "right" : "bottom"}
          align={isSidebarVariant ? "start" : "end"}
          sideOffset={isMobileVariant ? 12 : 10}
          className={cn(
            isMobileVariant ? mobileMenuSurfaceClass : "w-56 text-[14px] leading-5",
          )}
        >
          {isMobileVariant ? (
            <div className={cn("border-b px-[14px] py-[12px]", mobileMenuBorderClass)}>
              <div className="flex items-center gap-[10px]">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-brand-gradient text-[11px] font-semibold text-white shadow-[0_0_0_2px_rgba(91,92,255,0.16)]">
                  {initials}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold tracking-[-0.02em] text-text">
                    {name}
                  </div>
                  <div className="truncate text-[12px] text-muted">{planSummary}</div>
                </div>
              </div>
            </div>
          ) : null}
          {/*
            <DropdownMenuItem onSelect={() => window.location.assign("/conta/planos")}>
              <User className="h-4 w-4" />
              Meu perfil
            </DropdownMenuItem>
          */}
          {PAYMENTS_ENABLED ? (
            <DropdownMenuItem
              onSelect={() => {
                setMobileSettingsView("menu")
                setIsSettingsOpen(true)
              }}
              className={cn(
                isMobileVariant
                  ? `gap-3 rounded-none px-[14px] py-[11px] ${mobileMenuHoverClass}`
                  : "",
              )}
            >
              <Settings className={cn("h-4 w-4", isDarkTheme && isMobileVariant ? "text-muted" : "")} />
              <span className={cn(isDarkTheme && isMobileVariant ? "text-text" : "")}>Configurações</span>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            onSelect={toggleTheme}
            closeOnSelect={false}
            className={cn(
              "gap-3",
              isMobileVariant
                ? `rounded-none px-[14px] py-[11px] ${mobileMenuHoverClass}`
                : "",
            )}
          >
            {isDarkTheme ? (
              <Moon className={cn("h-4 w-4", isMobileVariant ? "text-muted" : "")} />
            ) : (
              <Sun className="h-4 w-4" />
            )}
            <span className={cn("flex-1", isDarkTheme && isMobileVariant ? "text-text" : "")}>Tema</span>
            <span
              className={cn(
                "pointer-events-none relative inline-flex items-center transition-colors duration-150 ease-out",
                isMobileVariant
                  ? isDarkTheme
                    ? "h-[23px] w-[38px] rounded-full bg-[#34C759] px-[2px]"
                    : "h-[23px] w-[38px] rounded-full bg-[rgba(120,120,128,0.24)] px-[2px]"
                  : cn(
                      "h-5 w-10 rounded-full border border-border bg-[color:var(--ds-surface-2)] px-1",
                      isDarkTheme ? "border-brand-purple/45" : "",
                    ),
              )}
              aria-hidden="true"
            >
              {isMobileVariant ? null : <Sun className="absolute left-1 h-2.5 w-2.5 text-muted" />}
              {isMobileVariant ? null : <Moon className="absolute right-1 h-2.5 w-2.5 text-muted" />}
              <span
                className={cn(
                  "inline-block rounded-full shadow-sm transition-transform duration-150 ease-out",
                  isMobileVariant
                    ? cn("h-[19px] w-[19px] bg-white", isDarkTheme ? "translate-x-[15px]" : "translate-x-0")
                    : cn(
                        "h-3.5 w-3.5 bg-[color:var(--ds-surface)]",
                        isDarkTheme ? "translate-x-5" : "translate-x-0",
                      ),
                )}
              />
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void onLogout()}
            className={cn(
              isMobileVariant
                ? `gap-3 rounded-none px-[14px] py-[11px] ${mobileLogoutHoverClass}`
                : "",
            )}
          >
            <LogOut className="h-4 w-4 text-[color:var(--danger-color)]" />
            <span className="text-[color:var(--danger-color)]">Sair</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {isModalMounted && isSettingsOpen
        ? createPortal(
            isMobileVariant ? (
              <div className="fixed inset-0 z-[1600]">
                <button
                  type="button"
                  aria-label="Fechar configurações"
                  onClick={() => setIsSettingsOpen(false)}
                  className={[
                    "absolute inset-0 bg-black/35 backdrop-blur-[1px] transition-opacity duration-200 ease-out",
                    isSettingsModalVisible ? "opacity-100" : "opacity-0",
                  ].join(" ")}
                />
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={mobileSettingsView === "menu" ? "Configurações" : "Assinatura"}
                  className={[
                    "absolute inset-x-0 bottom-0 rounded-t-[20px] border border-b-0 border-border bg-[color:var(--ds-surface)] shadow-[0_-12px_34px_rgba(15,23,42,0.26)] transition duration-200 ease-out",
                    shouldUseExpandedMobileSheet
                      ? "h-[92dvh] max-h-[92dvh] overflow-hidden"
                      : "max-h-[92dvh] overflow-y-auto",
                    isSettingsModalVisible
                      ? "translate-y-0 opacity-100"
                      : "translate-y-4 opacity-0",
                  ].join(" ")}
                >
                  <section
                    className={cn(
                      "flex min-h-0 flex-col bg-[color:var(--ds-bg)] text-[13px] leading-[1.35]",
                      shouldUseExpandedMobileSheet ? "h-full overflow-hidden" : "overflow-visible",
                    )}
                  >
                    {mobileSettingsView === "menu" ? (
                      <>
                        <header className="flex items-center justify-between border-b border-border px-4 py-3">
                          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-text">
                            Configurações
                          </h2>
                          <button
                            type="button"
                            onClick={() => setIsSettingsOpen(false)}
                            aria-label="Fechar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-[color:var(--ds-control-hover-bg)] hover:text-text"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </header>

                        <div className="px-4 pb-4 pt-3">
                          <p className="mb-2 text-[12px] text-muted">Conta e preferências</p>
                          <button
                            type="button"
                            onClick={() => setMobileSettingsView("subscription")}
                            className="flex w-full items-center gap-2 rounded-xl border border-border bg-[color:var(--ds-surface)] px-3 py-2.5 transition-colors hover:bg-[color:var(--ds-control-hover-bg)]"
                          >
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[color:var(--ds-control-bg)]">
                              <CreditCard className="h-3.5 w-3.5 text-muted" />
                            </span>
                            <span className="flex-1 text-left text-[15px] font-medium text-text">
                              Assinatura
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setMobileSettingsView("menu")}
                            aria-label="Voltar"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-[color:var(--ds-control-hover-bg)] hover:text-text"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-text">
                            Assinatura
                          </h2>
                        </header>

                        <div className="border-b border-border/80 px-4 pt-2">
                          <div className="flex items-center gap-5">
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab("plan")
                                setIsManagingPlan(false)
                              }}
                              className={[
                                "pb-2 text-[15px] leading-none transition-colors",
                                settingsTab === "plan"
                                  ? "border-b-2 border-text font-semibold text-text"
                                  : "text-muted hover:text-text",
                              ].join(" ")}
                            >
                              Plano
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab("invoices")
                                setIsManagingPlan(false)
                              }}
                              className={[
                                "pb-2 text-[15px] leading-none transition-colors",
                                settingsTab === "invoices"
                                  ? "border-b-2 border-text font-semibold text-text"
                                  : "text-muted hover:text-text",
                              ].join(" ")}
                            >
                              Faturas
                            </button>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-2 [&_.text-h4]:text-[15px] [&_.text-h5]:text-[15px] [&_.text-label]:text-[13px] [&_.text-small]:text-[12px]",
                            shouldUseExpandedMobileSheet
                              ? "min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]"
                              : "overflow-visible",
                          )}
                        >
                          {settingsTab === "plan" ? (
                            isManagingPlan ? (
                              <EmbeddedPlanosPage
                                embedded
                                mode="upgrade-only"
                                onBackToSummary={() => setIsManagingPlan(false)}
                              />
                            ) : (
                              <EmbeddedPlanosPage
                                embedded
                                mode="subscription-only"
                                onManagePlan={() => setIsManagingPlan(true)}
                              />
                            )
                          ) : (
                            <EmbeddedPlanosPage embedded mode="payments-only" />
                          )}
                        </div>
                      </>
                    )}
                  </section>
                </div>
              </div>
            ) : (
              <div className="fixed inset-0 z-[1600]">
                <button
                  type="button"
                  aria-label="Fechar configurações"
                  onClick={() => setIsSettingsOpen(false)}
                  className={[
                    "absolute inset-0 bg-black/35 backdrop-blur-[2px] transition-opacity duration-150 ease-out",
                    isSettingsModalVisible ? "opacity-100" : "opacity-0",
                  ].join(" ")}
                />
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Configurações"
                  className={[
                    "absolute left-1/2 top-1/2 h-[min(90vh,920px)] w-[min(1280px,96vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-border bg-[color:var(--ds-surface)] shadow-[0_24px_70px_rgba(15,23,42,0.28)] transition duration-150 ease-out",
                    isSettingsModalVisible
                      ? "opacity-100 scale-100"
                      : "opacity-0 scale-[0.985]",
                  ].join(" ")}
                >
                  <div className="grid h-full min-h-0 grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]">
                    <aside className="min-h-0 border-b border-border bg-[color:var(--ds-control-bg)] p-4 md:border-b-0 md:border-r">
                      <div className="mb-4 -ml-1 flex justify-start">
                        <button
                          type="button"
                          onClick={() => setIsSettingsOpen(false)}
                          aria-label="Fechar modal"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text transition-colors duration-150 ease-out hover:bg-[color:var(--ds-control-hover-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-border)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-xl bg-[color:var(--ds-menu-item-active-bg)] px-3 py-2 text-left text-[15px] font-medium text-[color:var(--ds-menu-item-active-text)]"
                      >
                        <CreditCard className="h-4 w-4 text-muted" />
                        Assinatura
                      </button>
                    </aside>

                    <section className="h-full min-h-0 border-t border-border bg-[color:var(--ds-bg)] md:border-t-0">
                      <div className="h-full min-h-0 overflow-y-auto p-4 md:p-6">
                        <div className="border-b border-border/80">
                          <div className="flex items-center gap-5">
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab("plan")
                                setIsManagingPlan(false)
                              }}
                              className={[
                                "pb-2 text-sm transition-colors",
                                settingsTab === "plan"
                                  ? "border-b-2 border-text font-semibold text-text"
                                  : "text-muted hover:text-text",
                              ].join(" ")}
                            >
                              Plano
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsTab("invoices")
                                setIsManagingPlan(false)
                              }}
                              className={[
                                "pb-2 text-sm transition-colors",
                                settingsTab === "invoices"
                                  ? "border-b-2 border-text font-semibold text-text"
                                  : "text-muted hover:text-text",
                              ].join(" ")}
                            >
                              Faturas
                            </button>
                          </div>
                        </div>

                        {settingsTab === "plan" ? (
                          isManagingPlan ? (
                            <div className="mt-4">
                              <EmbeddedPlanosPage
                                embedded
                                mode="upgrade-only"
                                onBackToSummary={() => setIsManagingPlan(false)}
                              />
                            </div>
                          ) : (
                            <div className="mt-4">
                              <EmbeddedPlanosPage
                                embedded
                                mode="subscription-only"
                                onManagePlan={() => setIsManagingPlan(true)}
                              />
                            </div>
                          )
                        ) : (
                          <div className="mt-4">
                            <EmbeddedPlanosPage embedded mode="payments-only" />
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            ),
            document.body,
          )
        : null}
    </>
  )
}

