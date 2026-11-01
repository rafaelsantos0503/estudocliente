"use client"

import { useEffect, useMemo, useState } from "react"
import { apiFetch } from "@/lib/http"
import { UserProfileMenu } from "./UserProfileMenu"

const AUTH_EVENT = "qs-auth-change"
const USER_KEY = "qs_user_profile_v1"
const SESSION_KEY = "qs_user_session"

type StoredUser = {
  id?: string
  nomeCompleto?: string
  email?: string
  areaInteresse?: string
  estadoUf?: string
  planoAtual?: {
    codigo?: string
    nome?: string
    periodicidade?: string
    status?: string
  }
}

type StoredSession = {
  accessToken?: string
  expiresAt?: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const getStoredProfile = () => {
  const raw = window.localStorage.getItem(USER_KEY)
  return parseJson<StoredUser>(raw)
}

const getStoredSession = () => {
  const raw = window.localStorage.getItem(SESSION_KEY)
  const parsed = parseJson<StoredSession | boolean>(raw)
  if (typeof parsed === "object" && parsed) {
    return parsed
  }
  if (raw === "true" || parsed === true) {
    return { accessToken: "legacy" } as StoredSession
  }
  return null
}

const isSessionValid = (session: StoredSession | null) => {
  if (!session || !session.accessToken) return false
  if (session.accessToken === "legacy") return false
  if (!session.expiresAt) return true
  const expiresAt = Date.parse(session.expiresAt)
  return Number.isFinite(expiresAt) ? expiresAt > Date.now() : true
}

export function UserArea() {
  const [user, setUser] = useState<StoredUser | null>(null)
  const [isAuthed, setIsAuthed] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)

  useEffect(() => {
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    const syncAuthState = () => {
      const session = getStoredSession()
      const validSession = isSessionValid(session)
      setIsAuthed(validSession)
      setUser(validSession ? getStoredProfile() : null)
      setIsCheckingAuth(false)
    }

    syncAuthState()

    const handleAuthChange = () => syncAuthState()
    window.addEventListener(AUTH_EVENT, handleAuthChange as EventListener)
    window.addEventListener("storage", handleAuthChange)
    return () => {
      window.removeEventListener(AUTH_EVENT, handleAuthChange as EventListener)
      window.removeEventListener("storage", handleAuthChange)
    }
  }, [])

  const profile = useMemo(() => {
    if (user?.nomeCompleto || user?.email) {
      return {
        name: user.nomeCompleto ?? user.email ?? "Usuario",
        email: user.email ?? "",
        planoAtual: user.planoAtual,
      }
    }
    return null
  }, [user])

  const handleLogout = async () => {
    try {
      await apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" })
    } catch (error) {
      console.error("Logout error", error)
    } finally {
      window.localStorage.removeItem(USER_KEY)
      window.localStorage.removeItem(SESSION_KEY)
      document.cookie = "qs_auth=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax"
      document.cookie = "qs_access=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax"
      window.dispatchEvent(new CustomEvent(AUTH_EVENT))
      window.location.assign("/login")
    }
  }

  if (!isHydrated || isCheckingAuth) {
    return (
      <div className="flex items-center" aria-hidden="true">
        <div className="flex items-center gap-3 rounded-full pl-1 pr-3 py-1 border border-border bg-[rgba(255,255,255,0.60)]">
          <div className="w-9 h-9 rounded-full bg-[rgba(30,42,79,0.10)]" />
          <div className="hidden lg:block w-40">
            <div className="h-3 w-32 rounded bg-[rgba(30,42,79,0.10)]" />
          </div>
          <div className="w-4 h-4 rounded bg-[rgba(30,42,79,0.10)]" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center">
      {isAuthed && profile ? <UserProfileMenu user={profile} onLogout={handleLogout} /> : null}
    </div>
  )
}
