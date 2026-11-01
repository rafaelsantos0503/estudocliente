"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { z } from "zod"
import { toast } from "sonner"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { ApiError, apiFetch } from "@/lib/http"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const AUTH_KEY = "qs_user_registered"
const USER_KEY = "qs_user_profile_v1"
const SESSION_KEY = "qs_user_session"
const AUTH_EVENT = "qs-auth-change"
const ACCESS_TOKEN_COOKIE = "qs_access"

const passwordSchema = z
  .string()
  .min(8, "A senha deve ter no minimo 8 caracteres.")
  .refine((value) => /[A-Z]/.test(value), { message: "A senha deve ter ao menos 1 letra maiuscula." })
  .refine((value) => /[a-z]/.test(value), { message: "A senha deve ter ao menos 1 letra minuscula." })
  .refine((value) => /\d/.test(value), { message: "A senha deve ter ao menos 1 numero." })

const setupSchema = z
  .object({
    nomeCompleto: z.string().trim().min(3, "Informe seu nome completo."),
    senha: passwordSchema,
    confirm: z.string().min(1, "Confirme sua senha."),
  })
  .refine((data) => data.senha === data.confirm, {
    path: ["confirm"],
    message: "As senhas nao conferem.",
  })

type SetupErrors = {
  nomeCompleto?: string
  senha?: string
  confirm?: string
  token?: string
}

type ApiAluno = {
  id: string
  nomeCompleto: string | null
  email: string
  areaInteresse?: string | null
  estadoUf?: string | null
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

const mapZodErrors = (issues: z.ZodIssue[]) => {
  const errors: SetupErrors = {}
  for (const issue of issues) {
    const field = issue.path[0]
    if (typeof field === "string" && !errors[field as keyof SetupErrors]) {
      errors[field as keyof SetupErrors] = issue.message
    }
  }
  return errors
}

const persistSession = (payload: AuthResponse) => {
  const expiresAt = new Date(Date.now() + payload.expiresIn * 1000).toISOString()
  window.localStorage.setItem(AUTH_KEY, "true")
  window.localStorage.setItem(USER_KEY, JSON.stringify(payload.aluno))
  window.localStorage.setItem(SESSION_KEY, JSON.stringify({ accessToken: payload.accessToken, expiresAt }))
  const cookieExpires = new Date(expiresAt).toUTCString()
  document.cookie = `qs_auth=1; Path=/; Expires=${cookieExpires}; SameSite=Lax`
  document.cookie = `${ACCESS_TOKEN_COOKIE}=${encodeURIComponent(payload.accessToken)}; Path=/; Expires=${cookieExpires}; SameSite=Lax`
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "INVALID_TOKEN":
        return "Link invalido ou expirado. Solicite um novo email."
      case "VALIDATION_ERROR":
        return "Confira os campos e tente novamente."
      case "DATABASE_UNAVAILABLE":
        return "Banco indisponivel no momento. Tente novamente."
      default:
        return error.message || fallback
    }
  }
  if (error instanceof Error) {
    if (error.message.toLowerCase().includes("failed to fetch")) {
      return "Nao foi possivel conectar ao servidor. Verifique o backend."
    }
    return error.message || fallback
  }
  return fallback
}

export default function CompletarCadastroPage() {
  const searchParams = useSearchParams()
  const token = useMemo(() => searchParams.get("token")?.trim() ?? "", [searchParams])
  const [nomeCompleto, setNomeCompleto] = useState("")
  const [senha, setSenha] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasSuccess, setHasSuccess] = useState(false)
  const [errors, setErrors] = useState<SetupErrors>({})

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || hasSuccess) return
    setErrors({})

    if (!token) {
      setErrors({ token: "Link invalido ou expirado." })
      toast.error("Link invalido ou expirado. Solicite um novo email.")
      return
    }

    const validation = setupSchema.safeParse({ nomeCompleto, senha, confirm })
    if (!validation.success) {
      setErrors(mapZodErrors(validation.error.issues))
      return
    }

    setIsSubmitting(true)
    try {
      const response = await apiFetch<AuthResponse>("/auth/password-setup/confirm", {
        method: "POST",
        body: JSON.stringify({
          token,
          nomeCompleto: nomeCompleto.trim(),
          senha,
        }),
      })
      persistSession(response)
      window.dispatchEvent(new CustomEvent(AUTH_EVENT))
      setHasSuccess(true)
      toast.success("Cadastro concluido! Vamos te levar para o onboarding.")
      window.setTimeout(() => {
        window.location.assign("/onboarding/contests")
      }, 800)
    } catch (error) {
      toast.error(getErrorMessage(error, "Nao foi possivel concluir o cadastro."))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main
      className="min-h-screen px-5 py-10 flex items-center"
      style={{
        background: "#F5F3FF",
      }}
    >
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
            bem-vindo
          </div>
          <Link href="/login" className="text-xs font-semibold text-muted underline">
            Voltar para o login
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.1fr] lg:items-center">
          <section className="flex flex-col overflow-hidden rounded-[32px] border border-white/70 bg-white/80 shadow-[0_30px_90px_rgba(15,23,42,0.12)] min-h-[560px]">
            <div className="flex flex-1 flex-col">
              <div className="flex flex-1 items-center justify-center px-6 pt-8">
                <div className="relative h-56 w-full max-w-[320px] sm:h-64">
                  <Image
                    src="/images/hero-image-mackbook.png"
                    alt="Ilustracao do onboarding"
                    fill
                    sizes="(min-width: 1024px) 420px, 90vw"
                    className="object-contain opacity-95"
                    priority
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/40 via-white/20 to-white/80"
                  />
                </div>
              </div>

              <div className="mt-auto px-6 pb-6 pt-2">
                <div className="text-xs font-semibold uppercase tracking-[0.3em] text-muted">
                  complete seu cadastro
                </div>
                <h1 className="mt-3 font-display text-title text-text">
                  Sua jornada comeca agora
                </h1>
                <p className="mt-2 text-sm text-muted">
                  Crie seu nome e senha para liberar a experiencia completa e seguir para o onboarding.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_22px_60px_rgba(15,23,42,0.12)]">
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-[0.25em] text-muted">
                  criar acesso
                </div>
                <h2 className="font-display text-2xl text-text">Complete seu cadastro</h2>
                <p className="text-sm text-muted">
                  Use os dados abaixo para finalizar sua conta e entrar automaticamente.
                </p>
              </div>

              {!token ? (
                <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
                  Link invalido ou expirado. Solicite um novo acesso no site.
                </div>
              ) : null}

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                <div className="space-y-2">
                  <Label htmlFor="setupName">
                    Nome completo <span className="text-red-600">*</span>
                  </Label>
                  <Input
                    id="setupName"
                    type="text"
                    value={nomeCompleto}
                    onChange={(event) => setNomeCompleto(event.target.value)}
                    placeholder="Seu nome completo"
                    aria-invalid={Boolean(errors.nomeCompleto)}
                    className={cn(
                      "rounded-full bg-white px-4",
                      errors.nomeCompleto ? "border-red-500 focus:border-red-500 focus:ring-red-500" : null,
                    )}
                    autoComplete="name"
                  />
                  {errors.nomeCompleto ? (
                    <p className="text-xs font-semibold text-red-600">{errors.nomeCompleto}</p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="setupPassword">
                    Senha <span className="text-red-600">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="setupPassword"
                      type={showPassword ? "text" : "password"}
                      value={senha}
                      onChange={(event) => setSenha(event.target.value)}
                      placeholder="Crie sua senha"
                      aria-invalid={Boolean(errors.senha)}
                      className={cn(
                        "rounded-full bg-white px-4 pr-12",
                        errors.senha ? "border-red-500 focus:border-red-500 focus:ring-red-500" : null,
                      )}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted"
                      aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.senha ? (
                    <p className="text-xs font-semibold text-red-600">{errors.senha}</p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="setupPasswordConfirm">
                    Confirmar senha <span className="text-red-600">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="setupPasswordConfirm"
                      type={showConfirm ? "text" : "password"}
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      placeholder="Repita sua senha"
                      aria-invalid={Boolean(errors.confirm)}
                      className={cn(
                        "rounded-full bg-white px-4 pr-12",
                        errors.confirm ? "border-red-500 focus:border-red-500 focus:ring-red-500" : null,
                      )}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((value) => !value)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted"
                      aria-label={showConfirm ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.confirm ? (
                    <p className="text-xs font-semibold text-red-600">{errors.confirm}</p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting || hasSuccess || !token}
                  className={cn(
                    "w-full bg-[#F4F4FE] text-text hover:bg-[#F4F4FE] hover:brightness-100 active:brightness-100",
                    hasSuccess ? "bg-neutral-300 text-neutral-600 hover:bg-neutral-300" : null,
                  )}
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4" style={{ animation: "spin 1s linear infinite" }} />
                  ) : null}
                  {isSubmitting ? "Salvando..." : hasSuccess ? "Cadastro concluido" : "Finalizar cadastro"}
                </Button>
              </form>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
