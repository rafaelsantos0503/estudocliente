import { LoginAlert } from "./LoginAlert"
import { LoginForm } from "./LoginForm"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

export function LoginDesktopPanel({
  alert,
  isSubmitting,
  loginErrors,
  onLoginSubmit,
  dropdownRef,
}: LoginPanelProps) {
  return (
    <div id="loginDropdown" aria-label="Login" ref={dropdownRef} className={styles.desktopPanel}>
      <div className={styles.desktopPanelInner}>
        <div className={styles.panelHeader}>
          <h2 className={styles.desktopPanelTitle}>Entrar</h2>
          <p className={styles.desktopPanelDescription}>
            Bem-vindo de volta. Continue sua jornada.
          </p>
        </div>

        <LoginAlert alert={alert} variant="page" />

        <div className={styles.desktopFormSlot}>
          <LoginForm
            onSubmit={onLoginSubmit}
            isSubmitting={isSubmitting}
            errors={loginErrors}
            variant="page"
          />
        </div>
      </div>
    </div>
  )
}
