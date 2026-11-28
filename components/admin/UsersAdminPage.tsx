"use client"

import { useCallback, useEffect, useState } from "react"
import type { FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, Copy, KeyRound, Loader2, Lock, Pencil, Search, Trash2, UserPlus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/cn"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"

const AUTH_EVENT = "qs-auth-change"
const PAGE_SIZE = 100

type UserRole = "aluno" | "admin"

type AdminUser = {
  id: string
  email: string
  nome_completo: string | null
  role_id: number
  role: UserRole | "outro"
  first_access: boolean
  created_at: string
  last_access_at: string | null
}

type UsersResponse = {
  users: AdminUser[]
  pagination: { total: number }
}

type PasswordResponse = { user: AdminUser; temporary_password: string }

type Credential = { email: string; password: string; isNew: boolean }

const ROLE_LABEL: Record<AdminUser["role"], string> = {
  aluno: "Aluno",
  admin: "Administrador",
  outro: "Outro",
}

const LABEL_CLASS = "text-label font-semibold uppercase tracking-wide text-muted"
const SELECT_CLASS =
  "h-10 w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text shadow-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError || error instanceof Error ? error.message || fallback : fallback

const formatDate = (value: string) => {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("pt-BR") : ""
}

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

// O backend grava o acesso no máximo a cada 10 minutos, então "agora há pouco" cobre esse intervalo.
const formatLastAccess = (value: string | null) => {
  if (!value) return "Nunca acessou"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "Nunca acessou"
  const elapsed = Date.now() - date.getTime()
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  if (elapsed < 10 * MINUTE_MS) return "Último acesso: agora há pouco"
  if (elapsed < HOUR_MS) return `Último acesso: há ${Math.floor(elapsed / MINUTE_MS)} min`
  if (elapsed < DAY_MS) return `Último acesso: há ${Math.floor(elapsed / HOUR_MS)} h (${time})`
  return `Último acesso: ${date.toLocaleDateString("pt-BR")} às ${time}`
}

function CredentialBox({ credential, onClose }: { credential: Credential; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `Acesso ao Estudo\nE-mail: ${credential.email}\nSenha: ${credential.password}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-emerald-300/60 bg-emerald-100/60 p-3 text-small text-emerald-900">
      <div className="flex items-start justify-between gap-3">
        <div className="font-semibold">
          {credential.isNew ? "Usuário criado. Envie estes dados para a pessoa:" : "Nova senha gerada. Envie para a pessoa:"}
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar" className="text-emerald-900/70 hover:text-emerald-900">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="rounded-lg bg-white/70 px-3 py-2 font-mono text-ui text-text">
        <div>E-mail: {credential.email}</div>
        <div>Senha: {credential.password}</div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
        <span className="text-tiny">A senha não aparece de novo. Se perder, gere outra.</span>
      </div>
    </div>
  )
}

export function UsersAdminPage() {
  const router = useRouter()
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credential, setCredential] = useState<Credential | null>(null)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newRole, setNewRole] = useState<UserRole>("aluno")
  const [isCreating, setIsCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [editRole, setEditRole] = useState<UserRole>("aluno")
  const [busyIds, setBusyIds] = useState<string[]>([])

  const canUse = isHydrated && Boolean(token) && roleId === 5

  const syncAuth = useCallback(() => {
    const session = getStoredSession()
    const nextToken = isSessionValid(session) ? (session?.accessToken ?? null) : null
    setToken(nextToken)
    setRoleId(nextToken ? getJwtRoleId(nextToken) : null)
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    syncAuth()
    window.addEventListener(AUTH_EVENT, syncAuth as EventListener)
    window.addEventListener("storage", syncAuth)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncAuth as EventListener)
      window.removeEventListener("storage", syncAuth)
    }
  }, [syncAuth])

  useEffect(() => {
    if (!isHydrated || !token || roleId === 5) return
    router.replace("/")
  }, [isHydrated, roleId, router, token])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [search])

  const loadUsers = useCallback(async () => {
    if (!canUse) return
    setIsLoading(true)
    try {
      const params = new URLSearchParams({ page_size: String(PAGE_SIZE) })
      if (debouncedSearch) params.set("q", debouncedSearch)
      const response = await apiFetch<UsersResponse>(`/admin/users?${params.toString()}`, { cache: "no-store" })
      setUsers(Array.isArray(response?.users) ? response.users : [])
      setTotal(response?.pagination?.total ?? 0)
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Não foi possível carregar os usuários."))
    } finally {
      setIsLoading(false)
    }
  }, [canUse, debouncedSearch])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const withBusy = async (id: string, action: () => Promise<void>) => {
    setBusyIds((current) => [...current, id])
    setError(null)
    try {
      await action()
    } finally {
      setBusyIds((current) => current.filter((busyId) => busyId !== id))
    }
  }

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsCreating(true)
    setError(null)
    try {
      const response = await apiFetch<PasswordResponse>("/admin/users", {
        method: "POST",
        body: JSON.stringify({ nome_completo: newName.trim(), email: newEmail.trim(), role: newRole }),
      })
      setCredential({ email: response.user.email, password: response.temporary_password, isNew: true })
      setNewName("")
      setNewEmail("")
      setNewRole("aluno")
      await loadUsers()
    } catch (createError) {
      setError(getErrorMessage(createError, "Não foi possível criar o usuário."))
    } finally {
      setIsCreating(false)
    }
  }

  const startEdit = (user: AdminUser) => {
    setEditingId(user.id)
    setEditName(user.nome_completo ?? "")
    setEditRole(user.role === "admin" ? "admin" : "aluno")
  }

  const saveEdit = (user: AdminUser) =>
    withBusy(user.id, async () => {
      try {
        const response = await apiFetch<{ user: AdminUser }>(`/admin/users/${user.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nome_completo: editName.trim(), role: editRole }),
        })
        setUsers((current) => current.map((item) => (item.id === user.id ? response.user : item)))
        setEditingId(null)
      } catch (saveError) {
        setError(getErrorMessage(saveError, "Não foi possível salvar."))
      }
    })

  const resetPassword = (user: AdminUser) => {
    if (!window.confirm(`Gerar uma nova senha para ${user.email}? A senha atual deixa de funcionar.`)) return
    void withBusy(user.id, async () => {
      try {
        const response = await apiFetch<PasswordResponse>(`/admin/users/${user.id}/password`, {
          method: "POST",
          body: JSON.stringify({}),
        })
        setCredential({ email: response.user.email, password: response.temporary_password, isNew: false })
      } catch (resetError) {
        setError(getErrorMessage(resetError, "Não foi possível gerar a nova senha."))
      }
    })
  }

  const removeUser = (user: AdminUser) => {
    if (!window.confirm(`Remover ${user.email}? Essa ação não pode ser desfeita.`)) return
    void withBusy(user.id, async () => {
      try {
        await apiFetch(`/admin/users/${user.id}`, { method: "DELETE" })
        setUsers((current) => current.filter((item) => item.id !== user.id))
        setTotal((current) => Math.max(0, current - 1))
      } catch (removeError) {
        setError(getErrorMessage(removeError, "Não foi possível remover o usuário."))
      }
    })
  }

  const renderGate = (message: string, showLogin = false) => (
    <Card className="overflow-hidden border-0 bg-surface shadow-md">
      <div className="h-1 bg-brand-gradient" />
      <CardContent className="p-6">
        <div className="flex items-center gap-2 text-ui font-semibold text-text">
          <Lock className="h-4 w-4 text-brand-blue" />
          {message}
        </div>
        {showLogin ? (
          <div className="mt-3">
            <Button asChild>
              <Link href="/login">Ir para login</Link>
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <p className="text-small text-muted">
            Cadastre as pessoas que vão usar o app. Todas têm acesso completo; o perfil Administrador também vê este menu
            de administração.
          </p>
        </div>

        {!isHydrated ? (
          renderGate("Carregando...")
        ) : !token ? (
          renderGate("Faça login como administrador para acessar esta tela.", true)
        ) : roleId !== 5 ? (
          renderGate("Acesso restrito a administradores.")
        ) : (
          <div className="space-y-6">
            {error ? (
              <div className="rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-small text-[color:var(--danger-color)]">
                {error}
              </div>
            ) : null}
            {credential ? <CredentialBox credential={credential} onClose={() => setCredential(null)} /> : null}

            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div>
                  <h2 className="font-display text-h5 text-text">Novo usuário</h2>
                  <p className="text-small text-muted">
                    A senha é gerada automaticamente. No primeiro acesso, o aluno escolhe os concursos que quer estudar.
                  </p>
                </div>
                <form className="grid grid-cols-1 gap-3 sm:grid-cols-[1.2fr_1.2fr_0.8fr_auto] sm:items-end" onSubmit={handleCreate}>
                  <div className="space-y-2">
                    <Label htmlFor="new-user-name" className={LABEL_CLASS}>
                      Nome
                    </Label>
                    <Input id="new-user-name" value={newName} onChange={(event) => setNewName(event.target.value)} className="h-10" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-user-email" className={LABEL_CLASS}>
                      E-mail
                    </Label>
                    <Input
                      id="new-user-email"
                      type="email"
                      inputMode="email"
                      value={newEmail}
                      onChange={(event) => setNewEmail(event.target.value)}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-user-role" className={LABEL_CLASS}>
                      Perfil
                    </Label>
                    <select
                      id="new-user-role"
                      value={newRole}
                      onChange={(event) => setNewRole(event.target.value as UserRole)}
                      className={SELECT_CLASS}
                    >
                      <option value="aluno">Aluno</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <Button type="submit" disabled={isCreating || newName.trim().length < 2 || !newEmail.trim()} className="h-10">
                    {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                    Criar usuário
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="font-display text-h5 text-text">Usuários ({total})</h2>
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <Input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Buscar por nome ou e-mail"
                      aria-label="Buscar usuários"
                      className="h-10 pl-9"
                    />
                  </div>
                </div>

                {users.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-small text-muted">
                    {isLoading ? "Carregando usuários..." : "Nenhum usuário encontrado."}
                  </div>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {users.map((user) => {
                      const isBusy = busyIds.includes(user.id)
                      const isEditing = editingId === user.id
                      return (
                        <li key={user.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                          {isEditing ? (
                            <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-[1fr_12rem]">
                              <Input
                                value={editName}
                                onChange={(event) => setEditName(event.target.value)}
                                aria-label="Nome"
                                className="h-10"
                              />
                              <select
                                value={editRole}
                                onChange={(event) => setEditRole(event.target.value as UserRole)}
                                aria-label="Perfil"
                                className={SELECT_CLASS}
                              >
                                <option value="aluno">Aluno</option>
                                <option value="admin">Administrador</option>
                              </select>
                            </div>
                          ) : (
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-ui font-semibold text-text">{user.nome_completo || "Sem nome"}</span>
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-tiny font-medium",
                                    user.role === "admin"
                                      ? "border-brand-blue text-brand-blue"
                                      : "border-border bg-[color:var(--ds-surface-2)] text-text",
                                  )}
                                >
                                  {ROLE_LABEL[user.role]}
                                </span>
                              </div>
                              <div className="truncate text-small text-muted">{user.email}</div>
                              <div className="text-tiny text-muted">
                                <span className={cn(!user.last_access_at && "font-semibold text-text")}>
                                  {formatLastAccess(user.last_access_at)}
                                </span>
                                {" · "}Criado em {formatDate(user.created_at)}
                              </div>
                            </div>
                          )}
                          <div className="flex shrink-0 flex-wrap gap-2">
                            {isEditing ? (
                              <>
                                <Button size="sm" onClick={() => void saveEdit(user)} disabled={isBusy || editName.trim().length < 2}>
                                  {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                                  Salvar
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setEditingId(null)} disabled={isBusy}>
                                  Cancelar
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button size="sm" variant="ghost" onClick={() => startEdit(user)} disabled={isBusy}>
                                  <Pencil className="h-4 w-4" />
                                  Editar
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => resetPassword(user)} disabled={isBusy}>
                                  {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                                  Nova senha
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => removeUser(user)}
                                  disabled={isBusy}
                                  aria-label={`Remover ${user.email}`}
                                  title="Remover"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}
