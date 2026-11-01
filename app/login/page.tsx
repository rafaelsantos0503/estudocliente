import type { Viewport } from "next"
import { LoginMenu } from "@/components/landing/header/LoginMenu"

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
}

export default function LoginPage() {
  return (
    <main className="min-h-[100dvh] bg-transparent">
      <LoginMenu mode="page" defaultRedirect="/" />
    </main>
  )
}
