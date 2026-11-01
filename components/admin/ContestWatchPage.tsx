"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import type { FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCheck, ClipboardPlus, ExternalLink, Loader2, Lock, Plus, RefreshCw, Trash2 } from "lucide-react"
import { ContestDraftDialog } from "@/components/admin/ContestDraftDialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/cn"
import {
  CONTEST_WATCH_UPDATED_EVENT,
  formatDateTime,
  formatIsoDate,
  getContestWatchStatus,
  type ContestWatchCheckResult,
  type ContestWatchFilter,
  type ContestWatchItem,
  type ContestWatchSource,
  type ContestWatchStatus,
  type PublishContestDraftResponse,
} from "@/lib/contest-watch"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"

const AUTH_EVENT = "qs-auth-change"
const ITEMS_LIMIT = 300

const FILTER_TABS: Array<{ id: ContestWatchFilter; label: string }> = [
  { id: "new", label: "Novos" },
  { id: "open", label: "Inscrições abertas" },
  { id: "all", label: "Todos" },
]

const STATUS_LABEL: Record<ContestWatchStatus, string> = {
  open: "Inscrições abertas",
  suspended: "Suspenso",
  closed: "Encerrado",
}

const STATUS_CLASS: Record<ContestWatchStatus, string> = {
  open: "border-emerald-300/70 bg-emerald-100/70 text-emerald-800",
  suspended: "border-amber-300/70 bg-amber-100/70 text-amber-800",
  closed: "border-border bg-[color:var(--ds-surface-2)] text-muted",
}

const EMPTY_MESSAGE: Record<ContestWatchFilter, string> = {
  new: "Nenhum concurso novo desde a última verificação.",
  open: "Nenhum concurso com inscrições abertas nas páginas monitoradas.",
  all: "Nenhum concurso encontrado ainda.",
}

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError || error instanceof Error ? error.message || fallback : fallback

const describeCheck = (label: string, result: ContestWatchCheckResult) =>
  result.ok
    ? `${label}: ${result.total} concursos lidos, ${result.new_count} novo(s), ${result.updated_count} atualizado(s).`
    : `${label}: falha na verificação (${result.error ?? "erro desconhecido"}).`

function StatTile({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
      <div className="text-label font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className={cn("font-display text-h4 text-text", highlight && value > 0 && "text-brand-blue")}>{value}</div>
    </div>
  )
}

function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-[color:var(--ds-surface-2)] px-2.5 py-0.5 text-tiny font-medium text-text",
        className,
      )}
    >
      {children}
    </span>
  )
}

export function ContestWatchPage() {
  const router = useRouter()
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)
  const [sources, setSources] = useState<ContestWatchSource[]>([])
  const [items, setItems] = useState<ContestWatchItem[]>([])
  const [filter, setFilter] = useState<ContestWatchFilter>("all")
  const [sourceFilter, setSourceFilter] = useState("")
  const [urlInput, setUrlInput] = useState("")
  const [labelInput, setLabelInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isAdding, setIsAdding] = useState(false)
  const [isCheckingAll, setIsCheckingAll] = useState(false)
  const [busySourceIds, setBusySourceIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [draftItem, setDraftItem] = useState<ContestWatchItem | null>(null)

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

  const loadSources = useCallback(async () => {
    const response = await apiFetch<{ sources: ContestWatchSource[] }>("/admin/contest-watch/sources", {
      cache: "no-store",
    })
    setSources(Array.isArray(response?.sources) ? response.sources : [])
  }, [])

  const loadItems = useCallback(async () => {
    const params = new URLSearchParams({ filter, limit: String(ITEMS_LIMIT) })
    if (sourceFilter) params.set("source_id", sourceFilter)
    const response = await apiFetch<{ items: ContestWatchItem[] }>(`/admin/contest-watch/items?${params.toString()}`, {
      cache: "no-store",
    })
    setItems(Array.isArray(response?.items) ? response.items : [])
  }, [filter, sourceFilter])

  const refresh = useCallback(async () => {
    if (!canUse) return
    setIsLoading(true)
    try {
      await Promise.all([loadSources(), loadItems()])
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Não foi possível carregar o monitoramento."))
    } finally {
      setIsLoading(false)
    }
  }, [canUse, loadItems, loadSources])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const notifyBadge = () => window.dispatchEvent(new CustomEvent(CONTEST_WATCH_UPDATED_EVENT))

  const totals = useMemo(
    () => ({
      newCount: sources.reduce((total, source) => total + source.items_new, 0),
      openCount: sources.reduce((total, source) => total + source.items_open, 0),
    }),
    [sources],
  )

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!urlInput.trim()) return
    setIsAdding(true)
    setError(null)
    setSuccess(null)
    try {
      const response = await apiFetch<{ source: ContestWatchSource; result: ContestWatchCheckResult }>(
        "/admin/contest-watch/sources",
        {
          method: "POST",
          body: JSON.stringify({ url: urlInput.trim(), label: labelInput.trim() || undefined }),
        },
      )
      setUrlInput("")
      setLabelInput("")
      setSuccess(
        response.result.ok
          ? `${response.source.label} adicionada: ${response.result.total} concursos registrados como histórico. A partir de agora, novos concursos geram aviso.`
          : describeCheck(response.source.label, response.result),
      )
      await refresh()
    } catch (addError) {
      setError(getErrorMessage(addError, "Não foi possível adicionar a página."))
    } finally {
      setIsAdding(false)
    }
  }

  const handleCheck = async (source: ContestWatchSource) => {
    setBusySourceIds((current) => [...current, source.id])
    setError(null)
    setSuccess(null)
    try {
      const response = await apiFetch<{ source: ContestWatchSource; result: ContestWatchCheckResult }>(
        `/admin/contest-watch/sources/${source.id}/check`,
        { method: "POST" },
      )
      const message = describeCheck(response.source.label, response.result)
      if (response.result.ok) setSuccess(message)
      else setError(message)
      await refresh()
      notifyBadge()
    } catch (checkError) {
      setError(getErrorMessage(checkError, "Não foi possível verificar a página."))
    } finally {
      setBusySourceIds((current) => current.filter((id) => id !== source.id))
    }
  }

  const handleCheckAll = async () => {
    setIsCheckingAll(true)
    setError(null)
    setSuccess(null)
    try {
      const response = await apiFetch<{ results: ContestWatchCheckResult[] }>("/admin/contest-watch/check", {
        method: "POST",
      })
      const results = Array.isArray(response?.results) ? response.results : []
      const failed = results.filter((result) => !result.ok).length
      const newCount = results.reduce((total, result) => total + result.new_count, 0)
      const summary = `${results.length} página(s) verificada(s): ${newCount} concurso(s) novo(s)${failed ? `, ${failed} com falha` : ""}.`
      if (failed) setError(summary)
      else setSuccess(summary)
      await refresh()
      notifyBadge()
    } catch (checkError) {
      setError(getErrorMessage(checkError, "Não foi possível verificar as páginas."))
    } finally {
      setIsCheckingAll(false)
    }
  }

  const handleRemove = async (source: ContestWatchSource) => {
    if (!window.confirm(`Parar de monitorar ${source.label}? O histórico dessa página será apagado.`)) return
    setBusySourceIds((current) => [...current, source.id])
    setError(null)
    setSuccess(null)
    try {
      await apiFetch(`/admin/contest-watch/sources/${source.id}`, { method: "DELETE" })
      if (sourceFilter === source.id) setSourceFilter("")
      setSuccess(`${source.label} removida do monitoramento.`)
      await refresh()
      notifyBadge()
    } catch (removeError) {
      setError(getErrorMessage(removeError, "Não foi possível remover a página."))
    } finally {
      setBusySourceIds((current) => current.filter((id) => id !== source.id))
    }
  }

  const handleMarkSeen = async (ids: string[] | "all") => {
    setError(null)
    try {
      await apiFetch("/admin/contest-watch/items/seen", {
        method: "POST",
        body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
      })
      await refresh()
      notifyBadge()
    } catch (seenError) {
      setError(getErrorMessage(seenError, "Não foi possível marcar como visto."))
    }
  }

  const handleDraftItemChange = (updated: ContestWatchItem) => {
    setDraftItem(updated)
    setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)))
  }

  const handlePublished = async (result: PublishContestDraftResponse) => {
    setDraftItem(null)
    setError(null)
    const title = result.item.contests.find((contest) => contest.id === result.contest_id)?.title ?? "Concurso"
    setSuccess(
      result.created
        ? `${title} cadastrado. Ele já aparece em Concursos e os alunos podem montar o cronograma com ele.`
        : `${title} já existia no sistema e foi vinculado a este item.`,
    )
    await refresh()
    notifyBadge()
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
            Acompanhe páginas de cidades do PCI Concursos, receba aviso no sino quando surgir um concurso novo e cadastre-o no
            sistema com os dados lidos pela IA.
          </p>
        </div>

        {!isHydrated ? (
          renderGate("Carregando...")
        ) : !token ? (
          renderGate("Faça login como superadmin para acessar esta tela.", true)
        ) : roleId !== 5 ? (
          renderGate("Acesso restrito ao SUPERADM (role_id=5).")
        ) : (
          <div className="space-y-6">
            {error ? (
              <div className="rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-small text-[color:var(--danger-color)]">
                {error}
              </div>
            ) : null}
            {success ? (
              <div className="rounded-xl border border-emerald-300/60 bg-emerald-100/60 px-3 py-2 text-small text-emerald-800">
                {success}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Páginas monitoradas" value={sources.length} />
              <StatTile label="Concursos novos" value={totals.newCount} highlight />
              <StatTile label="Inscrições abertas" value={totals.openCount} />
            </div>

            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="space-y-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-h5 text-text">Páginas monitoradas</h2>
                    <p className="text-small text-muted">
                      Verificação automática a cada 6 horas. A primeira leitura de cada página guarda o histórico sem
                      gerar avisos.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCheckAll()}
                    disabled={isCheckingAll || sources.length === 0}
                  >
                    {isCheckingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Verificar todas
                  </Button>
                </div>

                <form className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end" onSubmit={handleAdd}>
                  <div className="space-y-2">
                    <Label htmlFor="contest-watch-url" className="text-label font-semibold uppercase tracking-wide text-muted">
                      Link da página no PCI
                    </Label>
                    <Input
                      id="contest-watch-url"
                      value={urlInput}
                      onChange={(event) => setUrlInput(event.target.value)}
                      placeholder="https://www.pciconcursos.com.br/concursos/rj/cabo-frio"
                      className="h-11"
                      inputMode="url"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contest-watch-label" className="text-label font-semibold uppercase tracking-wide text-muted">
                      Nome (opcional)
                    </Label>
                    <Input
                      id="contest-watch-label"
                      value={labelInput}
                      onChange={(event) => setLabelInput(event.target.value)}
                      placeholder="Usa o nome da cidade"
                      className="h-11"
                    />
                  </div>
                  <Button type="submit" disabled={isAdding || !urlInput.trim()} className="h-11">
                    {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Adicionar
                  </Button>
                </form>

                {sources.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-small text-muted">
                    {isLoading ? "Carregando páginas..." : "Nenhuma página monitorada ainda."}
                  </div>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {sources.map((source) => {
                      const isBusy = busySourceIds.includes(source.id) || isCheckingAll
                      const checkedAt = formatDateTime(source.last_checked_at)
                      return (
                        <li key={source.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-ui font-semibold text-text">{source.label}</span>
                              {source.items_new > 0 ? (
                                <Chip className="border-transparent bg-brand-gradient text-white">
                                  {source.items_new} novo(s)
                                </Chip>
                              ) : null}
                              <Chip>{source.items_total} concursos</Chip>
                              {source.items_open > 0 ? (
                                <Chip className={STATUS_CLASS.open}>{source.items_open} aberto(s)</Chip>
                              ) : null}
                            </div>
                            <a
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block truncate text-tiny text-muted hover:text-brand-blue"
                            >
                              {source.url}
                            </a>
                            <div className="text-tiny text-muted">
                              {checkedAt ? `Última verificação: ${checkedAt}` : "Ainda não verificada"}
                            </div>
                            {source.last_error ? (
                              <div className="text-tiny text-[color:var(--danger-color)]">Erro: {source.last_error}</div>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSourceFilter(source.id)
                                setFilter("all")
                              }}
                            >
                              Ver concursos
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => void handleCheck(source)} disabled={isBusy}>
                              {busySourceIds.includes(source.id) ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <RefreshCw className="h-4 w-4" />
                              )}
                              Verificar
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleRemove(source)}
                              disabled={isBusy}
                              aria-label={`Remover ${source.label}`}
                              title="Remover"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-display text-h5 text-text">Concursos detectados</h2>
                  {filter === "new" && items.length > 0 ? (
                    <Button variant="outline" size="sm" onClick={() => void handleMarkSeen("all")}>
                      <CheckCheck className="h-4 w-4" />
                      Marcar todos como vistos
                    </Button>
                  ) : null}
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1" role="tablist">
                    {FILTER_TABS.map((tab) => {
                      const count = tab.id === "new" ? totals.newCount : tab.id === "open" ? totals.openCount : null
                      const isActive = filter === tab.id
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setFilter(tab.id)}
                          className={cn(
                            "whitespace-nowrap rounded-lg px-3 py-1.5 text-ui transition-colors",
                            isActive
                              ? "bg-[color:var(--ds-menu-item-active-bg)] font-semibold text-text"
                              : "text-muted hover:bg-[color:var(--ds-control-hover-bg)]",
                          )}
                        >
                          {tab.label}
                          {count !== null ? ` (${count})` : ""}
                        </button>
                      )
                    })}
                  </div>
                  <select
                    value={sourceFilter}
                    onChange={(event) => setSourceFilter(event.target.value)}
                    aria-label="Filtrar por página"
                    className="h-10 w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text shadow-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue sm:w-64"
                  >
                    <option value="">Todas as páginas</option>
                    {sources.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.label}
                      </option>
                    ))}
                  </select>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-small text-muted">
                    {isLoading ? "Carregando concursos..." : EMPTY_MESSAGE[filter]}
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {items.map((item) => {
                      const status = getContestWatchStatus(item)
                      const registrationDate = formatIsoDate(item.registration_end)
                      return (
                        <li
                          key={item.id}
                          className={cn(
                            "rounded-xl border bg-surface p-3 shadow-sm sm:p-4",
                            item.is_new ? "border-brand-blue" : "border-border",
                          )}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                {item.is_new ? (
                                  <Chip className="border-transparent bg-brand-gradient text-white">Novo</Chip>
                                ) : null}
                                <Chip className={STATUS_CLASS[status]}>{STATUS_LABEL[status]}</Chip>
                                {item.contests.length > 0 ? (
                                  <Chip className="border-emerald-300/70 bg-emerald-100/70 text-emerald-800">
                                    Cadastrado no sistema
                                  </Chip>
                                ) : item.draft ? (
                                  <Chip className="border-brand-blue text-brand-blue">Rascunho pronto</Chip>
                                ) : null}
                                <span className="text-tiny text-muted">{item.source_label}</span>
                              </div>
                              <div className="text-ui font-semibold text-text">{item.org_name}</div>
                              {item.headline ? <p className="text-small text-muted">{item.headline}</p> : null}
                              <div className="flex flex-wrap gap-1.5">
                                {item.vacancies_text ? <Chip>{item.vacancies_text}</Chip> : null}
                                {item.roles_text ? <Chip>{item.roles_text}</Chip> : null}
                                {item.education_text ? <Chip>{item.education_text}</Chip> : null}
                              </div>
                              <div className="text-tiny text-muted">
                                {registrationDate
                                  ? `Inscrições até ${registrationDate}`
                                  : (item.registration_text ?? "Sem data de inscrição")}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-2">
                              <Button size="sm" variant={item.contests.length > 0 ? "outline" : "default"} onClick={() => setDraftItem(item)}>
                                <ClipboardPlus className="h-4 w-4" />
                                {item.contests.length > 0 ? "Cadastrar outro cargo" : item.draft ? "Revisar cadastro" : "Cadastrar no sistema"}
                              </Button>
                              <Button variant="outline" size="sm" asChild>
                                <a href={item.external_url} target="_blank" rel="noopener noreferrer">
                                  <ExternalLink className="h-4 w-4" />
                                  Abrir no PCI
                                </a>
                              </Button>
                              {item.is_new ? (
                                <Button variant="ghost" size="sm" onClick={() => void handleMarkSeen([item.id])}>
                                  <CheckCheck className="h-4 w-4" />
                                  Marcar como visto
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
            <ContestDraftDialog
              item={draftItem}
              onClose={() => setDraftItem(null)}
              onItemChange={handleDraftItemChange}
              onPublished={(result) => void handlePublished(result)}
            />
          </div>
        )}
      </main>
    </div>
  )
}
