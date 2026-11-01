import { LoginMobilePanel } from "./LoginMobilePanel"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

type LoginMobilePageProps = {
  signupUrl: string
  loginPanelProps: LoginPanelProps
}

export function LoginMobilePage({ signupUrl, loginPanelProps }: LoginMobilePageProps) {
  return (
    <div className={styles.mobilePage}>
      <div className={styles.mobilePageInner}>
        <LoginMobilePanel {...loginPanelProps} />

        <p className={styles.mobileSignup}>
          Não poussuí uma conta?{" "}
          <a href={signupUrl} className={styles.mobileSignupLink}>
            Criar conta
          </a>
        </p>
      </div>
    </div>
  )
}
