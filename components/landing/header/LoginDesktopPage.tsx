import Image from "next/image"
import { LoginDesktopPanel } from "./LoginDesktopPanel"
import styles from "./Login.module.css"
import type { LoginPanelProps } from "./LoginTypes"

type LoginDesktopPageProps = {
  signupUrl: string
  loginPanelProps: LoginPanelProps
}

export function LoginDesktopPage({ signupUrl, loginPanelProps }: LoginDesktopPageProps) {
  return (
    <div className={styles.desktopPage}>
      <div className={styles.desktopFrame}>
        <div className={styles.desktopFrameInner}>
          <DesktopLoginHeader />

          <div className={styles.desktopGrid}>
            <DesktopWelcome signupUrl={signupUrl} />
            <DesktopHeroImage />

            <div className={styles.loginColumn}>
              <LoginDesktopPanel {...loginPanelProps} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function DesktopLoginHeader() {
  return (
    <header className={styles.desktopHeader}>
      <div className={styles.brand}>
        <div className={styles.brandMark}>
          <Image
            src="/images/login-img-hero.png"
            alt="Estudo"
            fill
            sizes="100px"
            className={styles.brandImage}
          />
        </div>
        <span className={styles.brandName}>Estudo</span>
      </div>
    </header>
  )
}

function DesktopWelcome({ signupUrl }: { signupUrl: string }) {
  return (
    <div className={styles.desktopWelcome}>
      <div className={styles.desktopWelcomeText}>
        <h1 className={styles.desktopHeadline}>
          E um prazer <span className={styles.desktopHeadlineBreak}>Ter você aqui!</span>
        </h1>
        <p className={styles.desktopLead}>
          Acompanhe seu progresso, organize seus simulados e avance com foco.
        </p>
      </div>

      <p className={styles.desktopSignup}>
        Ainda não possui uma conta?,{" "}
        <a href={signupUrl} className={styles.desktopSignupLink}>
          Assine já.
        </a>
      </p>

      <div className={styles.notebookImageSlot}>
        <Image
          src="/images/hero-image-mackbook.png"
          alt="Ilustracao do aplicativo"
          fill
          sizes="(min-width: 640px) 280px, 240px"
          unoptimized
          className={styles.containImage}
        />
      </div>
    </div>
  )
}

function DesktopHeroImage() {
  return (
    <div className={styles.desktopHero}>
      <div className={styles.desktopHeroImageSlot}>
        <Image
          src="/images/login-hero-new.png"
          alt="Ilustracao de acesso"
          fill
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 340px, 86vw"
          priority
          unoptimized
          className={styles.containImage}
        />
      </div>
    </div>
  )
}
