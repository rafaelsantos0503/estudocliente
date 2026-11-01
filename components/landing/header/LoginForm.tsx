import type { FormEventHandler } from "react"
import { useRef, useState } from "react"
import { Eye, EyeOff, Loader2, LockKeyhole, Mail, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/cn"
import styles from "./Login.module.css"
import type { LoginErrors } from "./LoginTypes"

export type LoginFormVariant = "dropdown" | "page" | "mobile"

type LoginFormProps = {
  variant: LoginFormVariant
  onSubmit: FormEventHandler<HTMLFormElement>
  isSubmitting: boolean
  errors: LoginErrors
}

const getInputClass = (variant: LoginFormVariant, hasError?: boolean) => {
  return cn(
    styles.input,
    variant === "mobile" ? styles.mobileInput : null,
    hasError ? styles.inputError : null,
  )
}

export function LoginForm({ variant, onSubmit, isSubmitting, errors }: LoginFormProps) {
  const [emailValue, setEmailValue] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const emailRef = useRef<HTMLInputElement | null>(null)
  const isMobile = variant === "mobile"

  const clearEmail = () => {
    if (emailRef.current) {
      emailRef.current.value = ""
      emailRef.current.focus()
    }
    setEmailValue("")
  }

  return (
    <form className={cn(styles.form, isMobile ? styles.formMobile : null)} onSubmit={onSubmit}>
      <div className={styles.field}>
        <Label htmlFor="loginEmail" className={styles.srOnly}>
          Email
        </Label>
        <div className={styles.inputShell}>
          {isMobile ? (
            <Mail className={styles.mobileInputIcon} />
          ) : null}
          <Input
            ref={emailRef}
            id="loginEmail"
            type="email"
            name="loginEmail"
            placeholder={isMobile ? "E-mail" : "Seu email"}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "loginEmail-error" : undefined}
            className={cn(
              getInputClass(variant, Boolean(errors.email)),
              !isMobile ? styles.inputWithAction : null,
            )}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            onChange={(event) => setEmailValue(event.target.value)}
          />
          {!isMobile && emailValue ? (
            <button
              type="button"
              aria-label="Limpar email"
              className={styles.iconButton}
              onClick={clearEmail}
            >
              <X className={styles.formIcon} />
            </button>
          ) : null}
        </div>
        {errors.email ? (
          <p id="loginEmail-error" className={styles.fieldError}>
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <Label htmlFor="loginPassword" className={styles.srOnly}>
          Senha
        </Label>
        <div className={styles.inputShell}>
          {isMobile ? (
            <LockKeyhole className={styles.mobileInputIcon} />
          ) : null}
          <Input
            id="loginPassword"
            type={showPassword ? "text" : "password"}
            name="loginPassword"
            placeholder={isMobile ? "Senha" : "Sua senha"}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "loginPassword-error" : undefined}
            className={cn(getInputClass(variant, Boolean(errors.password)), styles.inputWithAction)}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            type="button"
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            className={cn(
              styles.iconButton,
              isMobile ? styles.mobileIconButton : null,
            )}
            onClick={() => setShowPassword((prev) => !prev)}
          >
            {showPassword ? (
              <EyeOff className={styles.formIcon} />
            ) : (
              <Eye className={styles.formIcon} />
            )}
          </button>
        </div>
        {errors.password ? (
          <p id="loginPassword-error" className={styles.fieldError}>
            {errors.password}
          </p>
        ) : null}
      </div>

      <div className={cn(styles.forgotPassword, isMobile ? styles.forgotPasswordMobile : null)}>
        <a
          href="/resetar-senha"
          className={cn(
            styles.forgotPasswordLink,
            isMobile ? styles.forgotPasswordLinkMobile : null,
          )}
        >
          Esqueci minha senha
        </a>
      </div>

      <div className={cn(styles.formActions, isMobile ? styles.formActionsMobile : null)}>
        <Button
          type="submit"
          variant="default"
          disabled={isSubmitting}
          className={cn(
            styles.submitButton,
            variant === "page" ? styles.submitButtonPage : null,
            isMobile ? styles.submitButtonMobile : null,
          )}
        >
          {isSubmitting ? (
            <Loader2 className={styles.spinner} />
          ) : null}
          {isSubmitting ? "Entrando..." : "Entrar"}
        </Button>
      </div>
    </form>
  )
}
