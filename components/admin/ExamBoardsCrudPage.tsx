"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { AlertTriangle, CheckCircle2, Lock, Pencil, Search, Trash2, X } from "lucide-react"

type ExamBoardItem = {
  id: string
  name: string
  external_id: string
  subject_ids?: string[]
}

type SubjectItem = {
  id: string
  name: string
  external_id: string
}

type BoardsResponse = {
  items: ExamBoardItem[]
}

type SubjectsResponse = {
  items: SubjectItem[]
}

type ExamBoardsCrudPageProps = {
  title: string
  description: string
}

const PAGE_SIZE = 5

const resolveErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    return error.message || fallback
  }
  if (error instanceof Error) {
    return error.message || fallback
  }
  return fallback
}

const normalizeSearch = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

export function ExamBoardsCrudPage({ title, description }: ExamBoardsCrudPageProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const searchParam = searchParams.get("q") ?? ""

  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  const [items, setItems] = useState<ExamBoardItem[]>([])
  const [subjects, setSubjects] = useState<SubjectItem[]>([])
  const [search, setSearch] = useState(searchParam)
  const [subjectSearch, setSubjectSearch] = useState("")
  const [page, setPage] = useState(1)
  const [name, setName] = useState("")
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([])
  const [editing, setEditing] = useState<ExamBoardItem | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSubjectsLoading, setIsSubjectsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setIsHydrated(true)
    const session = getStoredSession()
    const sessionToken = isSessionValid(session) ? session?.accessToken ?? null : null
    setToken(sessionToken)
    setRoleId(sessionToken ? getJwtRoleId(sessionToken) : null)
  }, [])

  useEffect(() => {
    setSearch(searchParam)
  }, [searchParam])

  const canUse = isHydrated && token && roleId === 5

  const loadBoards = async (query?: string) => {
    setIsLoading(true)
    setListError(null)
    try {
      const trimmed = query?.trim()
      const path = trimmed ? `/admin/exam-boards?q=${encodeURIComponent(trimmed)}` : "/admin/exam-boards"
      const data = await apiFetch<BoardsResponse>(path)
      setItems(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      setListError(resolveErrorMessage(error, "Falha ao carregar registros."))
    } finally {
      setIsLoading(false)
    }
  }

  const loadSubjects = async () => {
    setIsSubjectsLoading(true)
    setSubjectsError(null)
    try {
      const data = await apiFetch<SubjectsResponse>("/admin/subjects")
      setSubjects(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      setSubjectsError(resolveErrorMessage(error, "Falha ao carregar materias."))
    } finally {
      setIsSubjectsLoading(false)
    }
  }

  useEffect(() => {
    if (!canUse) return
    setPage(1)
    void loadBoards(searchParam)
    void loadSubjects()
  }, [canUse, searchParam])

  useEffect(() => {
    if (!isHydrated) return
    const handle = window.setTimeout(() => {
      const trimmed = search.trim()
      if (trimmed === searchParam) return
      const params = new URLSearchParams(searchParams.toString())
      if (trimmed) {
        params.set("q", trimmed)
      } else {
        params.delete("q")
      }
      const nextQuery = params.toString()
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false })
    }, 400)
    return () => window.clearTimeout(handle)
  }, [search, searchParam, searchParams, router, pathname, isHydrated])

  const subjectNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const subject of subjects) {
      map.set(subject.id, subject.name)
    }
    return map
  }, [subjects])

  const filteredSubjects = useMemo(() => {
    if (!subjectSearch.trim()) return subjects
    const query = normalizeSearch(subjectSearch)
    return subjects.filter((subject) => {
      const name = normalizeSearch(subject.name)
      const externalId = normalizeSearch(subject.external_id)
      return name.includes(query) || externalId.includes(query)
    })
  }, [subjects, subjectSearch])

  const selectedSubjectSet = useMemo(() => new Set(selectedSubjectIds), [selectedSubjectIds])

  const handleToggleSubject = (subjectId: string) => {
    setSelectedSubjectIds((prev) => {
      if (prev.includes(subjectId)) {
        return prev.filter((id) => id !== subjectId)
      }
      return [...prev, subjectId]
    })
  }

  const handleSave = async () => {
    setFormError(null)
    const trimmed = name.trim()
    const subjectIds = Array.from(new Set(selectedSubjectIds))
    if (!trimmed) {
      setFormError("Informe um nome.")
      return
    }
    setIsSaving(true)
    try {
      const payload = JSON.stringify({ name: trimmed, subject_ids: subjectIds })
      if (editing) {
        await apiFetch<{ item: ExamBoardItem }>(`/admin/exam-boards/${editing.id}`, {
          method: "PUT",
          body: payload,
        })
      } else {
        await apiFetch<{ item: ExamBoardItem }>("/admin/exam-boards", {
          method: "POST",
          body: payload,
        })
      }
      setName("")
      setEditing(null)
      setSelectedSubjectIds([])
      await loadBoards(searchParam)
    } catch (error) {
      setFormError(resolveErrorMessage(error, "Falha ao salvar."))
    } finally {
      setIsSaving(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSave()
  }

  const handleEdit = (item: ExamBoardItem) => {
    setEditing(item)
    setName(item.name)
    setSelectedSubjectIds(item.subject_ids ?? [])
    setFormError(null)
  }

  const handleCancelEdit = () => {
    setEditing(null)
    setName("")
    setSelectedSubjectIds([])
    setFormError(null)
  }

  const handleDelete = async (item: ExamBoardItem) => {
    if (!window.confirm(`Excluir ${item.name}?`)) return
    setFormError(null)
    try {
      await apiFetch(`/admin/exam-boards/${item.id}`, { method: "DELETE" })
      if (editing?.id === item.id) {
        handleCancelEdit()
      }
      await loadBoards(searchParam)
    } catch (error) {
      setFormError(resolveErrorMessage(error, "Falha ao excluir."))
    }
  }

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  }, [items.length])

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const listBadge = useMemo(() => {
    if (isLoading) return null
    return (
      <Badge variant="secondary" className="rounded-full">
        {items.length} registro(s)
      </Badge>
    )
  }, [isLoading, items.length])

  const renderSubjectsPreview = (item: ExamBoardItem) => {
    const subjectIds = item.subject_ids ?? []
    if (subjectIds.length === 0) return "Sem materias"
    const names = subjectIds.map((id) => subjectNameMap.get(id)).filter(Boolean) as string[]
    if (names.length === 0) return `${subjectIds.length} materia(s)`
    const preview = names.slice(0, 3).join(", ")
    return names.length > 3 ? `${preview} +${names.length - 3}` : preview
  }

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="text-small text-muted">{description}</p>
        </div>

        <div className="space-y-6">
          {!isHydrated ? (
            <Card className="border-0 shadow-md bg-surface overflow-hidden">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6">
                <div className="text-ui font-semibold text-text">Carregando...</div>
              </CardContent>
            </Card>
          ) : !token ? (
            <Card className="border-0 shadow-md bg-surface overflow-hidden">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-ui font-semibold text-text">
                  <Lock className="h-4 w-4 text-brand-blue" />
                  Faca login como superadmin para acessar esta tela.
                </div>
                <div className="mt-3">
                  <Button asChild>
                    <Link href="/login">Ir para login</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : roleId !== 5 ? (
            <Card className="border-0 shadow-md bg-surface overflow-hidden">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-ui font-semibold text-text">
                  <Lock className="h-4 w-4 text-brand-blue" />
                  Acesso restrito ao SUPERADM (role_id=5).
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-0 shadow-md bg-surface overflow-hidden">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-h5 text-text">Cadastro rapido</h2>
                    <p className="text-small text-muted">Adicione e edite bancas. Use a busca para filtrar.</p>
                  </div>
                  {listBadge}
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-label font-semibold text-muted uppercase tracking-wide">Pesquisar</Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar banca"
                        className="h-11 pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-label font-semibold text-muted uppercase tracking-wide">Nome da banca</Label>
                    <form className="flex flex-wrap items-center gap-2" onSubmit={handleSubmit}>
                      <Input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Digite o nome da banca"
                        className="h-11 flex-1 min-w-[220px]"
                      />
                      <Button type="submit" disabled={isSaving} className="h-11">
                        <CheckCircle2 className="h-4 w-4" />
                        {editing ? "Salvar" : "Adicionar"}
                      </Button>
                    </form>
                    {editing ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                        <span>
                          Editando: <span className="text-text font-semibold">{editing.name}</span>
                        </span>
                        <Button variant="outline" size="sm" onClick={handleCancelEdit} disabled={isSaving}>
                          <X className="h-3.5 w-3.5" />
                          Cancelar
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                        Materias da banca (opcional)
                      </Label>
                      <span className="text-xs text-muted">Selecionadas: {selectedSubjectIds.length}</span>
                    </div>
                    <p className="text-xs text-muted">Opcional: deixe vazio para cadastrar sem materias.</p>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      <Input
                        value={subjectSearch}
                        onChange={(event) => setSubjectSearch(event.target.value)}
                        placeholder="Filtrar materias"
                        className="h-11 pl-9"
                      />
                    </div>
                    {subjectsError ? (
                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                        Erro: {subjectsError}
                      </div>
                    ) : null}
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-3">
                      {isSubjectsLoading ? (
                        <div className="text-small text-muted">Carregando materias...</div>
                      ) : filteredSubjects.length ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {filteredSubjects.map((subject) => (
                            <label key={subject.id} className="flex items-center gap-2 text-small text-text">
                              <Checkbox
                                checked={selectedSubjectSet.has(subject.id)}
                                onChange={() => handleToggleSubject(subject.id)}
                              />
                              <span className="truncate">{subject.name}</span>
                              <span className="text-xs text-muted">({subject.external_id})</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <div className="text-small text-muted">Nenhuma materia encontrada.</div>
                      )}
                    </div>
                  </div>
                </div>

                {formError ? (
                  <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                    Erro: {formError}
                  </div>
                ) : null}

                <Separator />

                <div className="space-y-3">
                  {listError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                      <AlertTriangle className="h-4 w-4" />
                      {listError}
                    </div>
                  ) : null}

                  {isLoading ? (
                    <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-small text-muted">
                      Carregando registros...
                    </div>
                  ) : items.length ? (
                    paginatedItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-[color:var(--ds-surface-2)] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="text-ui font-semibold text-text">{item.name}</div>
                          <div className="text-xs text-muted">
                            external-id: <span className="font-mono text-text">{item.external_id}</span>
                          </div>
                          <div className="text-xs text-muted">Materias: {renderSubjectsPreview(item)}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-muted hover:text-text"
                            onClick={() => handleEdit(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-600 hover:text-red-700"
                            onClick={() => handleDelete(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] px-4 py-8 text-center text-small text-muted">
                      Nenhuma banca encontrada.
                    </div>
                  )}
                  {items.length > PAGE_SIZE ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="text-xs text-muted">
                        Pagina {page} de {totalPages}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={page <= 1}
                          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                        >
                          Anterior
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={page >= totalPages}
                          onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                        >
                          Proxima
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  )
}

