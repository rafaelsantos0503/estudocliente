import { LoginDesktopPage } from "./LoginDesktopPage"
import { LoginMobilePage } from "./LoginMobilePage"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

type LoginPageLayoutProps = LoginPanelProps & {
  signupUrl: string
}

export function LoginPageLayout({ signupUrl, ...loginPanelProps }: LoginPageLayoutProps) {
  return (
    <div className={styles.pageShell}>
      <div aria-hidden="true" className={styles.pageGlowLeft} />
      <div aria-hidden="true" className={styles.pageGlowRight} />

      <LoginMobilePage signupUrl={signupUrl} loginPanelProps={loginPanelProps} />
      <LoginDesktopPage signupUrl={signupUrl} loginPanelProps={loginPanelProps} />
    </div>
  )
}
