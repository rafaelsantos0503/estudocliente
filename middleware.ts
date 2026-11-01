import { NextResponse, type NextRequest } from "next/server"

const REDIRECT_COOKIE = "qs_auth_redirect"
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

export function middleware(request: NextRequest) {
  const response = NextResponse.next()
  response.headers.set("x-app-name", "estudocliente")

  const { pathname } = request.nextUrl
  if (
    pathname === "/login" ||
    pathname === "/renovar" ||
    pathname === "/resetar-senha" ||
    pathname === "/completar-cadastro" ||
    pathname.startsWith("/pagamento")
  ) {
    return response
  }

  const authCookie = request.cookies.get("qs_auth")?.value
  if (!authCookie) {
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.pathname = "/login"

    const targetPath = `${request.nextUrl.pathname}${request.nextUrl.search}`
    const nextResponse = NextResponse.redirect(redirectUrl)
    // NextResponse cookies are already encoded when serialized; avoid double-encoding.
    nextResponse.cookies.set(REDIRECT_COOKIE, targetPath, {
      path: "/",
      maxAge: 60,
      sameSite: "lax",
    })
    return nextResponse
  }

  if (pathname.startsWith("/admin")) {
    const rawAccessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value ?? null
    let accessToken: string | null = null
    if (rawAccessToken) {
      try {
        accessToken = decodeURIComponent(rawAccessToken)
      } catch {
        accessToken = null
      }
    }
    const roleId = decodeJwtRoleId(accessToken)
    if (roleId !== 5) {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = "/"
      redirectUrl.search = ""
      return NextResponse.redirect(redirectUrl)
    }
  }

  return response
}

export const config = {
  matcher: ["/((?!_next|api|.*\\..*).*)"],
}
