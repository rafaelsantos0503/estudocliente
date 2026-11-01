"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { z } from "zod"
import { ApiError, apiFetch } from "@/lib/http"
import { blackSubmitButtonClass, Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/cn"
import { Eye, EyeOff, Loader2 } from "lucide-react"

const emailSchema = z.string().trim().min(1, "Informe seu email.").email("Informe um email valido.")
const passwordSchema = z
  .string()
  .min(8, "A senha deve ter no minimo 8 caracteres.")
  .refine((value) => /[A-Z]/.test(value), { message: "A senha deve ter ao menos 1 letra maiuscula." })
  .refine((value) => /[a-z]/.test(value), { message: "A senha deve ter ao menos 1 letra minuscula." })
  .refine((value) => /\d/.test(value), { message: "A senha deve ter ao menos 1 numero." })

type AlertState = {
  message: string | null
  type: "error" | "success" | null
}

type EmailCheckResponse = {
  exists: boolean
}

const resolveErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    return error.message || fallback
  }
  if (error instanceof Error) {
    return error.message || fallback
  }
  return fallback
}

export default function ResetarSenhaPage() {
  const searchParams = useSearchParams()
  const token = useMemo(() => searchParams.get("token")?.trim() ?? "", [searchParams])
  const initialEmail = useMemo(
    () => searchParams.get("email")?.trim().toLowerCase() ?? "",
    [searchParams],
  )

  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasRequested, setHasRequested] = useState(false)
  const [hasResetSuccess, setHasResetSuccess] = useState(false)
  const [alert, setAlert] = useState<AlertState>({ message: null, type: null })
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string }>({})

  const clearAlert = () => setAlert({ message: null, type: null })

  const handleRequestReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || hasRequested) return
    clearAlert()
    setErrors({})

    const normalizedEmail = email.trim().toLowerCase()
    const validation = emailSchema.safeParse(normalizedEmail)
    if (!validation.success) {
      setErrors({ email: validation.error.issues[0]?.message ?? "Email invalido." })
      return
    }

    setIsSubmitting(true)
    try {
      const check = await apiFetch<EmailCheckResponse>("/auth/check-email", {
        method: "POST",
        body: JSON.stringify({ email: normalizedEmail }),
      })
      if (!check.exists) {
        setErrors({ email: "Email nao cadastrado." })
        return
      }
      await apiFetch<{ ok: boolean }>("/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email: normalizedEmail }),
      })
      setAlert({
        message: "Enviamos o link de redefinição para o seu e-mail.",
        type: "success",
      })
      setHasRequested(true)
    } catch (error) {
      setAlert({
        message: resolveErrorMessage(error, "Nao foi possivel enviar o email."),
        type: "error",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRetryRequest = () => {
    setHasRequested(false)
    clearAlert()
  }

  const handleConfirmReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return
    clearAlert()
    setErrors({})

    const passwordValidation = passwordSchema.safeParse(password)
    if (!passwordValidation.success) {
      setErrors({ password: passwordValidation.error.issues[0]?.message ?? "Senha invalida." })
      return
    }
    if (password !== confirm) {
      setErrors({ confirm: "As senhas nao conferem." })
      return
    }

    setIsSubmitting(true)
    try {
      await apiFetch<{ ok: boolean }>("/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token, novaSenha: password }),
      })
      setAlert({ message: "Senha atualizada com sucesso. Voce ja pode entrar.", type: "success" })
      setHasResetSuccess(true)
      window.setTimeout(() => {
        window.location.assign("/login")
      }, 1200)
    } catch (error) {
      setAlert({
        message: resolveErrorMessage(error, "Token invalido ou expirado."),
        type: "error",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main
      className="min-h-screen grid place-items-center px-5 py-7"
      style={{
        background:
          "radial-gradient(900px 520px at 20% 0%, rgba(59, 130, 246, 0.10), transparent 70%), radial-gradient(900px 520px at 90% 10%, rgba(168, 85, 247, 0.08), transparent 68%), radial-gradient(700px 420px at 50% 100%, rgba(14, 165, 233, 0.06), transparent 70%), var(--bg)",
      }}
    >
      <Card className="w-full max-w-lg border-[rgba(37,99,235,0.18)] shadow-lg">
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-title text-text">Redefinir senha</h1>
            {!token ? (
              <p className="text-small text-muted">
                Enviaremos um link de redefinição de sua senha para o seu e-mail.
              </p>
            ) : null}
          </div>

          {alert.message ? (
            <div
              role="alert"
              className={cn(
                "rounded-lg border px-4 py-3 text-small font-semibold",
                alert.type === "error"
                  ? "border-red-500/40 bg-red-500/10 text-red-700"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-800",
              )}
            >
              {alert.message}
            </div>
          ) : null}

          {token ? (
            <form className="space-y-4" onSubmit={handleConfirmReset}>
              <div className="space-y-2">
                <Label htmlFor="resetPassword">
                  Nova senha <span className="text-red-600">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="resetPassword"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Crie sua nova senha"
                    aria-invalid={Boolean(errors.password)}
                    className={cn(
                      "rounded-full bg-white px-4 pr-12 !text-body sm:!text-ui",
                      errors.password ? "border-red-500 focus:border-red-500 focus:ring-red-500" : null,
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
                {errors.password ? (
                  <p className="text-xs font-semibold text-red-600">{errors.password}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="resetPasswordConfirm">
                  Confirmar senha <span className="text-red-600">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="resetPasswordConfirm"
                    type={showConfirm ? "text" : "password"}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Repita a senha"
                    aria-invalid={Boolean(errors.confirm)}
                    className={cn(
                      "rounded-full bg-white px-4 pr-12 !text-body sm:!text-ui",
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
                disabled={isSubmitting || hasResetSuccess}
                className={cn(
                  "text-ui h-12 w-full rounded-full",
                  !hasResetSuccess && blackSubmitButtonClass,
                  hasResetSuccess ? "bg-neutral-300 text-neutral-600 hover:bg-neutral-300" : null,
                )}
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4" style={{ animation: "spin 1s linear infinite" }} />
                ) : null}
                {isSubmitting ? "Salvando..." : "Salvar"}
              </Button>
            </form>
          ) : (
            <form className="space-y-4" onSubmit={handleRequestReset}>
              <div className="space-y-2">
                <Label htmlFor="resetEmail">
                  Email <span className="text-red-600">*</span>
                </Label>
                <Input
                  id="resetEmail"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="voce@email.com"
                  aria-invalid={Boolean(errors.email)}
                  className={cn(
                    "rounded-full bg-white px-4 !text-body sm:!text-ui",
                    errors.email ? "border-red-500 focus:border-red-500 focus:ring-red-500" : null,
                  )}
                  autoComplete="email"
                />
                {errors.email ? (
                  <p className="text-xs font-semibold text-red-600">{errors.email}</p>
                ) : null}
              </div>

              <Button
                type="submit"
                disabled={isSubmitting || hasRequested}
                className={cn(
                  "text-ui h-12 w-full rounded-full",
                  !hasRequested && blackSubmitButtonClass,
                  hasRequested ? "bg-neutral-300 text-neutral-600 hover:bg-neutral-300" : null,
                )}
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4" style={{ animation: "spin 1s linear infinite" }} />
                ) : null}
                {isSubmitting ? "Enviando..." : "Enviar "}
              </Button>
              {hasRequested ? (
                <div className="text-center text-xs text-muted">
                  Nao recebeu nenhum email?{" "}
                  <button type="button" className="underline" onClick={handleRetryRequest}>
                    Tentar novamente
                  </button>
                </div>
              ) : null}
            </form>
          )}

          <div className="text-center text-xs text-muted">
            <Link href="/login" className="underline">
              Voltar para o login
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

