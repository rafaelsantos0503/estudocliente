"use client"

import { Card, CardContent } from "@/components/ui/card"
import { LoginAlert } from "./LoginAlert"
import { LoginForm } from "./LoginForm"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

export function LoginDropdown({
  alert,
  isSubmitting,
  loginErrors,
  onLoginSubmit,
  dropdownRef,
}: LoginPanelProps) {
  return (
    <Card
      id="loginDropdown"
      role="dialog"
      aria-label="Entrar na plataforma"
      ref={dropdownRef}
      className={styles.dropdownCard}
    >
      <CardContent className={styles.dropdownContentInner}>
        <div className={styles.panelHeader}>
          <h2 className={styles.dropdownTitle}>Entrar na plataforma</h2>
          <p className={styles.dropdownDescription}>
            Acesse sua conta e continue sua jornada.
          </p>
        </div>

        <LoginAlert alert={alert} variant="dropdown" />

        <div className={styles.dropdownFormSlot}>
          <LoginForm
            onSubmit={onLoginSubmit}
            isSubmitting={isSubmitting}
            errors={loginErrors}
            variant="dropdown"
          />
        </div>
      </CardContent>
    </Card>
  )
}
