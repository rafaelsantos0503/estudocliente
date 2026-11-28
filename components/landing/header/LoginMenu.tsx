"use client"

import type { FormEventHandler, ReactNode } from "react"
import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { z } from "zod"
import { toast } from "sonner"
import { ApiError, apiFetch } from "@/lib/http"
import {
  buildRenewalUrl,
  clearRenewalContext,
  parseRenewalDetails,
  readRenewalContext,
  saveRenewalContext,
  type RenewalContext,
} from "@/lib/renewal"
import { getJwtRoleId } from "@/lib/jwt"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CircleAlert, LogIn } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { LoginDropdown } from "./LoginDropdown"
import { LoginPageLayout } from "./LoginPageLayout"
import styles from "./Login.module.css"
import { PAYMENTS_ENABLED } from "@/lib/features"
import type { LoginAlertState, LoginErrors } from "./LoginTypes"

const AUTH_KEY = "qs_user_registered"
const USER_KEY = "qs_user_profile_v1"
const ONBOARDING_DONE_KEY = "qs_onboarding_completed"
const REDIRECT_KEY = "qs_auth_redirect"
const SESSION_KEY = "qs_user_session"
const AUTH_EVENT = "qs-auth-change"
const OPEN_LOGIN_EVENT = "qs-auth-open-login"
const REDIRECT_COOKIE = "qs_auth_redirect"
const ACCESS_TOKEN_COOKIE = "qs_access"
const LANDING_URL = "https://estudo.local/"

const markOnboardingCompleted = () => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ONBOARDING_DONE_KEY, "1")
}

const clearOnboardingCompleted = () => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(ONBOARDING_DONE_KEY)
}

const loginSchema = z.object({
  email: z.string().trim().min(1, "Informe seu e-mail.").email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe sua senha."),
})

const renewalReasonCopy: Record<NonNullable<RenewalContext["reason"]>, string> = {
  expired: "A assinatura da sua conta expirou.",
  inactive: "A assinatura da sua conta está inativa.",
  cancelled: "A assinatura da sua conta foi cancelada.",
}

type ApiAluno = {
  id: string
  nomeCompleto: string
  email: string
  areaInteresse: string
  estadoUf: string
  cidade?: string | null
  telefone?: string | null
  firstAccess?: boolean
  criadoEm: string
  planoAtual?: {
    codigo?: string
    nome?: string
    periodicidade?: string
    status?: string
  }
}

type AuthResponse = {
  accessToken: string
  expiresIn: number
  aluno: ApiAluno
  assinaturaAtiva: unknown | null
}

const normalizeRedirectTarget = (raw: string) => {
  let value = raw.trim()
  if (!value) return null

  for (let attempt = 0; attempt < 2; attempt++) {
    if (!/%[0-9A-Fa-f]{2}/.test(value)) break
    try {
      const decoded = decodeURIComponent(value)
      if (decoded === value) break
      value = decoded
    } catch {
      break
    }
  }

  try {
    const url = new URL(value, window.location.origin)
    if (url.origin !== window.location.origin) return null
    return `${url.pathname}${url.search}${url.hash}` || "/"
  } catch {
    return null
  }
}

const redirectAfterAuth = (defaultRedirect?: string) => {
  const cookieMatch = document.cookie.match(new RegExp(`(?:^|; )${REDIRECT_COOKIE}=([^;]*)`))
  const cookieRedirect = cookieMatch?.[1] ? decodeURIComponent(cookieMatch[1]) : null

  const params = new URLSearchParams(window.location.search)
  const rawTarget =
    window.localStorage.getItem(REDIRECT_KEY) ||
    params.get("redirect") ||
    cookieRedirect ||
    defaultRedirect

  const target = rawTarget ? normalizeRedirectTarget(rawTarget) : null
  if (target) {
    window.localStorage.removeItem(REDIRECT_KEY)
    if (cookieRedirect) {
      document.cookie = `${REDIRECT_COOKIE}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`
    }
    params.delete("redirect")
    params.delete("auth")
    const nextSearch = params.toString()
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`
    window.history.replaceState({}, "", cleanUrl)
    window.location.assign(target)
  }
}

const persistSession = (payload: AuthResponse) => {
  const expiresAt = new Date(Date.now() + payload.expiresIn * 1000).toISOString()
  window.localStorage.setItem(AUTH_KEY, "true")
  window.localStorage.setItem(USER_KEY, JSON.stringify(payload.aluno))
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ accessToken: payload.accessToken, expiresAt }),
  )
  const cookieExpires = new Date(expiresAt).toUTCString()
  document.cookie = `qs_auth=1; Path=/; Expires=${cookieExpires}; SameSite=Lax`
  document.cookie = `${ACCESS_TOKEN_COOKIE}=${encodeURIComponent(payload.accessToken)}; Path=/; Expires=${cookieExpires}; SameSite=Lax`
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "INVALID_CREDENTIALS":
        return "Email ou senha incorretos."
      case "VALIDATION_ERROR":
        return "Confira os campos e tente novamente."
      case "INVALID_TOKEN":
        return "Sua sessao expirou. Entre novamente."
      case "DATABASE_UNAVAILABLE":
        return "Banco indisponivel no momento. Tente novamente."
      case "TRIAL_EXPIRED":
        return "Limite do ciclo de teste atingido. Faça upgrade para continuar sem limite."
      case "SUBSCRIPTION_EXPIRED":
        return "Sua assinatura expirou. Renove seu plano para voltar a acessar."
      case "SUBSCRIPTION_RENEWAL_REQUIRED":
        return "Sua assinatura precisa ser renovada para continuar."
      default:
        return error.message || fallback
    }
  }
  if (error instanceof Error) {
    if (error.message.includes("NEXT_PUBLIC_NODE_API_URL")) {
      return "API nao configurada. Verifique NEXT_PUBLIC_NODE_API_URL."
    }
    if (error.message.toLowerCase().includes("failed to fetch")) {
      return "Nao foi possivel conectar ao servidor. Verifique o backend."
    }
    return error.message || fallback
  }
  return fallback
}

const mapZodErrors = <T extends Record<string, string | undefined>>(issues: z.ZodIssue[]) => {
  const errors: Record<string, string> = {}
  for (const issue of issues) {
    const field = issue.path[0]
    if (typeof field === "string" && !errors[field]) {
      errors[field] = issue.message
    }
  }
  return errors as T
}

type LoginMenuProps = {
  mode?: "header" | "page"
  defaultRedirect?: string
}

export function LoginMenu({ mode = "header", defaultRedirect }: LoginMenuProps) {
  const dropdownRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [alert, setAlert] = useState<LoginAlertState>({ message: null, type: null })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loginErrors, setLoginErrors] = useState<LoginErrors>({})
  const [renewalBlock, setRenewalBlock] = useState<RenewalContext | null>(null)

  const clearAlert = () => setAlert({ message: null, type: null })
  const showAlert = (message: ReactNode, type: LoginAlertState["type"] = null) => {
    setAlert({ message, type })
  }

  const closeLogin = () => {
    if (mode === "page") return
    setIsOpen(false)
  }

  const openLogin = () => {
    clearAlert()
    setLoginErrors({})
    if (mode === "header") {
      setIsOpen(true)
    }
  }

  const handleOpenRenewalBlock = (context: RenewalContext) => {
    clearAlert()
    setRenewalBlock(context)
    if (mode === "header") {
      setIsOpen(true)
    }
  }

  const handleRenewalCta = () => {
    if (!renewalBlock) return
    const renewalUrl = buildRenewalUrl({
      renewalPath: renewalBlock.renewalPath,
      email: renewalBlock.email,
      reason: renewalBlock.reason,
    })
    clearRenewalContext()
    setRenewalBlock(null)
    window.location.assign(renewalUrl)
  }

  const handleRenewalDismiss = () => {
    clearRenewalContext()
    setRenewalBlock(null)
  }

  useEffect(() => {
    if (mode !== "header") return
    closeLogin()
    clearAlert()
    setLoginErrors({})
  }, [pathname, mode])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("auth") === "login") {
      openLogin()
    }
  }, [])

  useEffect(() => {
    const context = readRenewalContext()
    if (!context) return
    openLogin()
    setRenewalBlock(context)
  }, [])

  useEffect(() => {
    if (mode !== "header") return
    const handleOpenLogin = () => openLogin()
    window.addEventListener(OPEN_LOGIN_EVENT, handleOpenLogin as EventListener)
    return () => window.removeEventListener(OPEN_LOGIN_EVENT, handleOpenLogin as EventListener)
  }, [mode])

  const handleLoginSubmit: FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    clearAlert()
    setLoginErrors({})
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get("loginEmail") || "")
      .trim()
      .toLowerCase()
    const password = String(formData.get("loginPassword") || "")

    const loginValidation = loginSchema.safeParse({ email, password })
    if (!loginValidation.success) {
      setLoginErrors(mapZodErrors<LoginErrors>(loginValidation.error.issues))
      return
    }

    setIsSubmitting(true)

    let successToastMessage: string | null = null

    try {
      const response = await apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, senha: password }),
      })

      persistSession(response)
      if (PAYMENTS_ENABLED) {
        // Valida status de trial/assinatura antes de liberar a entrada no app.
        await apiFetch<unknown>("/stats/quota", {
          method: "GET",
          cache: "no-store",
        })
      }
      clearRenewalContext()
      setRenewalBlock(null)
      const nomeCompleto = response.aluno?.nomeCompleto?.trim()
      if (nomeCompleto) {
        successToastMessage = `Seja Bem vindo, ${nomeCompleto}`
      } else {
        successToastMessage = "Seja Bem vindo"
      }
      closeLogin()
      window.dispatchEvent(new CustomEvent(AUTH_EVENT))
      const isSuperAdmin = getJwtRoleId(response.accessToken) === 5
      const firstAccess = response.aluno?.firstAccess
      if (firstAccess === true) {
        clearOnboardingCompleted()
      } else if (firstAccess === false) {
        markOnboardingCompleted()
      }
      if (firstAccess && !isSuperAdmin) {
        window.location.assign("/onboarding/contests")
      } else {
        redirectAfterAuth(defaultRedirect)
      }
      setLoginErrors({})
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "SUBSCRIPTION_RENEWAL_REQUIRED" || error.code === "SUBSCRIPTION_EXPIRED")
      ) {
        const renewal = parseRenewalDetails(error.details)
        const context: RenewalContext = {
          renewalPath: renewal.renewalPath,
          email: renewal.email ?? email,
          reason: renewal.reason,
        }
        saveRenewalContext(context)
        handleOpenRenewalBlock(context)
        return
      }
      showAlert(getErrorMessage(error, "Não foi possível entrar."), "error")
    } finally {
      setIsSubmitting(false)
      if (successToastMessage) {
        window.setTimeout(() => {
          toast.success(successToastMessage)
        }, 0)
      }
    }
  }

  const renewalBlockCopy = renewalBlock?.reason ? renewalReasonCopy[renewalBlock.reason] : null
  const renewalModal = renewalBlock ? (
    <div className={styles.renewalBackdrop}>
      <Card className={styles.renewalCard}>
        <CardContent className={styles.renewalContent}>
          <div className={styles.renewalBadge}>
            <CircleAlert className={styles.renewalBadgeIcon} />
            Renovação necessária
          </div>

          <div className={styles.renewalText}>
            <h3 className={styles.renewalTitle}>
              Sua assinatura precisa de renovação para continuar
            </h3>
            <p className={styles.renewalCopy}>
              {renewalBlockCopy ?? "Renove sua assinatura para continuar acessando a plataforma."}
            </p>
            {renewalBlock.email ? (
              <p className={styles.renewalCopy}>
                Conta vinculada:{" "}
                <span className={styles.renewalEmail}>{renewalBlock.email}</span>
              </p>
            ) : null}
          </div>

          <div className={styles.renewalActions}>
            <Button className={styles.renewalAction} onClick={handleRenewalCta}>
              Ir para renovação
            </Button>
            <Button
              variant="outline"
              className={styles.renewalAction}
              onClick={handleRenewalDismiss}
            >
              Tentar outro e-mail
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  ) : null

  if (mode === "header") {
    return (
      <>
        <div className={styles.headerLoginWrapper}>
          <DropdownMenu
            open={isOpen}
            onOpenChange={(open) => {
              if (!open) closeLogin()
              else setIsOpen(true)
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                id="btnHeaderLogin"
                variant="outline"
                className={styles.dropdownTrigger}
                aria-controls="loginDropdown"
                onClick={() => (isOpen ? closeLogin() : openLogin())}
              >
                <LogIn className={styles.triggerIcon} />
                Entrar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={styles.dropdownContent}>
              <LoginDropdown
                alert={alert}
                isSubmitting={isSubmitting}
                loginErrors={loginErrors}
                onLoginSubmit={handleLoginSubmit}
                dropdownRef={dropdownRef}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {renewalModal}
      </>
    )
  }

  return (
    <>
      <LoginPageLayout
        alert={alert}
        isSubmitting={isSubmitting}
        loginErrors={loginErrors}
        onLoginSubmit={handleLoginSubmit}
        dropdownRef={dropdownRef}
        signupUrl={LANDING_URL}
      />
      {renewalModal}
    </>
  )
}
