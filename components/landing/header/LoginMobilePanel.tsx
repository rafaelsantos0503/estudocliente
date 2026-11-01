import Image from "next/image"
import { LoginAlert } from "./LoginAlert"
import { LoginForm } from "./LoginForm"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

export function LoginMobilePanel({
  alert,
  isSubmitting,
  loginErrors,
  onLoginSubmit,
  dropdownRef,
}: LoginPanelProps) {
  return (
    <div id="loginDropdown" aria-label="Login" ref={dropdownRef} className={styles.mobilePanel}>
      <div className={styles.mobilePanelHeader}>
        <div className={styles.mobileLogoSlot}>
          <Image
            src="/images/apple-touch-icon.png"
            alt="Estudo"
            width={132}
            height={132}
            priority
            className={styles.mobileLogo}
          />
        </div>
        <h2 className={styles.mobileTitle}>Entrar</h2>
        <p className={styles.mobileDescription}>Acesse sua conta para continuar</p>
      </div>

      <LoginAlert alert={alert} variant="mobile" />

      <div className={styles.mobileFormSlot}>
        <LoginForm
          onSubmit={onLoginSubmit}
          isSubmitting={isSubmitting}
          errors={loginErrors}
          variant="mobile"
        />
      </div>
    </div>
  )
}
