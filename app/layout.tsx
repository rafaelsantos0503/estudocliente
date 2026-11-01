import "./globals.css"
import "../styles/tokens.css"
import "../styles/questoes.css"
import "../styles/progresso.css"
import "../styles/header.css"
import "../styles/footer.css"
import "@fortawesome/fontawesome-free/css/all.min.css"
import type { ReactNode } from "react"
import type { Metadata } from "next"
import Script from "next/script"
import { Inter } from "next/font/google"
import { cookies } from "next/headers"
import { SonnerProvider } from "@/components/ui/SonnerProvider"
import { AppChrome } from "@/components/layout/AppChrome"
import { getHeadHydrationGuardScript, getThemeInitScript } from "@/lib/theme"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700"],
})

export const metadata: Metadata = {
  title: "Estudo",
  description: "Projeto base para concursos",
  icons: {
    icon: [{ url: "/images/login-img-hero.png", type: "image/png" }],
    shortcut: ["/images/login-img-hero.png"],
    apple: ["/images/login-img-hero.png"],
  },
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode
}) {
  const cookieStore = await cookies()
  const hasAuthCookie = Boolean(cookieStore.get("qs_auth")?.value)
  const trialAdsEnabled = ["1", "true", "yes", "on"].includes(
    (process.env.NEXT_PUBLIC_TRIAL_ADS_ENABLED ?? "").trim().toLowerCase(),
  )
  const adsenseClientId = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID?.trim() ?? ""
  const useNonPersonalizedAds =
    (process.env.NEXT_PUBLIC_TRIAL_ADS_NON_PERSONALIZED ?? "").trim() === "1"

  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <Script id="qs-theme-init" strategy="beforeInteractive">
          {getThemeInitScript()}
        </Script>
        {process.env.NODE_ENV !== "production" ? (
          <Script id="qs-head-hydration-guard" strategy="beforeInteractive">
            {getHeadHydrationGuardScript()}
          </Script>
        ) : null}
        {trialAdsEnabled && adsenseClientId ? (
          <Script
            id="qs-adsense-loader"
            strategy="afterInteractive"
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adsenseClientId)}`}
            crossOrigin="anonymous"
          />
        ) : null}
        {trialAdsEnabled && adsenseClientId && useNonPersonalizedAds ? (
          <Script id="qs-adsense-non-personalized" strategy="afterInteractive">
            {`(adsbygoogle = window.adsbygoogle || []).requestNonPersonalizedAds = 1;`}
          </Script>
        ) : null}
      </head>
      <body
        className={inter.variable}
        suppressHydrationWarning
      >
        <SonnerProvider />
        <AppChrome hasAuthCookie={hasAuthCookie}>{children}</AppChrome>
      </body>
    </html>
  )
}
