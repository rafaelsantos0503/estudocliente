"use client"

import type { MouseEvent } from "react"
import { usePathname } from "next/navigation"
import { NavItem } from "./NavItem"
import { getJwtRoleId } from "@/lib/jwt"

const SESSION_KEY = "qs_user_session"
const REDIRECT_KEY = "qs_auth_redirect"
const OPEN_LOGIN_EVENT = "qs-auth-open-login"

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

const isAuthed = () => {
  const session = getStoredSession()
  return isSessionValid(session)
}

const isSuperAdmin = () => {
  const session = getStoredSession()
  if (!session?.accessToken) return false
  return getJwtRoleId(session.accessToken) === 5
}

export function MainNav() {
  const pathname = usePathname()
  const showAdmin = typeof window !== "undefined" ? isSuperAdmin() : false

  const handleProtectedNav = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (isAuthed()) return
    event.preventDefault()
    window.localStorage.setItem(REDIRECT_KEY, href)
    window.dispatchEvent(new CustomEvent(OPEN_LOGIN_EVENT))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <nav className="main-nav">
      <ul className="nav-list">
        <NavItem href="/" iconClass="fas fa-home" label="Início" isActive={pathname === "/"} />
        <NavItem
          href="/questoes"
          iconClass="fas fa-question-circle"
          label="Questões"
          isActive={pathname === "/questoes"}
          onClick={handleProtectedNav("/questoes")}
        />
        <NavItem
          href="/cronograma"
          iconClass="fas fa-calendar-alt"
          label="Cronograma"
          isActive={pathname === "/cronograma"}
          onClick={handleProtectedNav("/cronograma")}
        />
        <NavItem
          href="/progresso"
          iconClass="fas fa-chart-bar"
          label="Estatísticas"
          isActive={pathname === "/progresso"}
          onClick={handleProtectedNav("/progresso")}
        />
        <NavItem
          href="/concursos"
          iconClass="fas fa-info-circle"
          label="Concursos"
          isActive={pathname === "/concursos"}
          onClick={handleProtectedNav("/concursos")}
        />
        {showAdmin ? (
          <>
            <NavItem
              href="/admin/questoes"
              iconClass="fas fa-user-shield"
              label="Quest?es"
              isActive={pathname.startsWith("/admin/questoes")}
            />
            <NavItem
              href="/admin/assistente"
              iconClass="fas fa-robot"
              label="Assistente"
              isActive={pathname.startsWith("/admin/assistente")}
            />
            <NavItem
              href="/admin/edicao-questoes"
              iconClass="fas fa-pen"
              label="Edicao Questoes"
              isActive={pathname.startsWith("/admin/edicao-questoes")}
            />
            <NavItem
              href="/admin/profissoes"
              iconClass="fas fa-briefcase"
              label="Profissao"
              isActive={pathname.startsWith("/admin/profissoes")}
            />
            <NavItem
              href="/admin/bancas"
              iconClass="fas fa-university"
              label="Banca"
              isActive={pathname.startsWith("/admin/bancas")}
            />
            <NavItem
              href="/admin/materias"
              iconClass="fas fa-book"
              label="Materia"
              isActive={pathname.startsWith("/admin/materias")}
            />
            <NavItem
              href="/admin/monitoramento"
              iconClass="fas fa-satellite-dish"
              label="Monitoramento"
              isActive={pathname.startsWith("/admin/monitoramento")}
            />
            <NavItem
              href="/admin/usuarios"
              iconClass="fas fa-users-cog"
              label="Usuários"
              isActive={pathname.startsWith("/admin/usuarios")}
            />
          </>
        ) : null}
      </ul>
    </nav>
  )
}
