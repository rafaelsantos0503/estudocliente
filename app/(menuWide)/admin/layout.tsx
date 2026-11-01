import type { ReactNode } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

const ACCESS_TOKEN_COOKIE = "qs_access"

const toNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const decodeJwtRoleId = (token: string | null) => {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length < 2) return null

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>
    return (
      toNumber(payload.roleId) ??
      toNumber(payload.role_id) ??
      toNumber(payload.role) ??
      toNumber(payload.perfilId) ??
      null
    )
  } catch {
    return null
  }
}

export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const cookieStore = await cookies()
  const hasAuthCookie = Boolean(cookieStore.get("qs_auth")?.value)
  const rawAccessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value ?? null
  let accessToken: string | null = null
  if (rawAccessToken) {
    try {
      accessToken = decodeURIComponent(rawAccessToken)
    } catch {
      accessToken = null
    }
  }
  const roleId = decodeJwtRoleId(accessToken)

  if (!hasAuthCookie) {
    redirect("/login")
  }

  if (roleId !== 5) {
    redirect("/")
  }

  return <>{children}</>
}
