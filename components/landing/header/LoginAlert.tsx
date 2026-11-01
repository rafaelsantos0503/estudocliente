import { AlertCircle, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/cn"
import styles from "./Login.module.css"
import type { LoginAlertState } from "./LoginTypes"

type LoginAlertVariant = "dropdown" | "page" | "mobile"

type LoginAlertProps = {
  alert: LoginAlertState
  variant: LoginAlertVariant
}

export const hasLoginAlertMessage = (alert: LoginAlertState) =>
  typeof alert.message === "string" ? alert.message.trim().length > 0 : Boolean(alert.message)

export function LoginAlert({ alert, variant }: LoginAlertProps) {
  if (!hasLoginAlertMessage(alert)) return null

  const isMobile = variant === "mobile"

  return (
    <div
      role="alert"
      className={cn(
        styles.alert,
        variant === "dropdown" ? styles.alertDropdown : null,
        variant === "page" ? styles.alertPage : null,
        isMobile ? styles.alertMobile : null,
        alert.type === "error"
          ? styles.alertError
          : alert.type === "success"
            ? styles.alertSuccess
            : styles.alertNeutral,
      )}
    >
      {alert.type === "error" ? (
        <AlertCircle className={styles.alertIcon} />
      ) : alert.type === "success" ? (
        <CheckCircle2 className={styles.alertIcon} />
      ) : null}
      <div className={styles.alertMessage}>{alert.message}</div>
    </div>
  )
}
