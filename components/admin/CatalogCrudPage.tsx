"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { z } from "zod"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { resolveImageUrl } from "@/lib/images"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { uploadAdminImage } from "@/lib/uploads"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { AlertTriangle, CheckCircle2, Copy, Lock, Pencil, Search, Trash2, UploadCloud, X } from "lucide-react"

type CatalogItem = {
  id: string
  name: string
  external_id: string
  image_url?: string | null
}

type CatalogResponse = {
  items: CatalogItem[]
}

type CatalogCrudPageProps = {
  title: string
  description: string
  endpoint: string
  entityLabel: string
  entityPlural: string
  enableImageUpload?: boolean
  imageFolder?: string
  enableJsonImport?: boolean
  deleteWarning?: {
    title: string
    message: string
    risks: string[]
    confirmLabel?: string
    cancelLabel?: string
  }
}

const PAGE_SIZE = 5

const SUBJECT_JSON_EXAMPLE = `{
  "meta": {
    "name": "lote-materias",
    "version": "1.0",
    "updatedAt": "2026-02-01"
  },
  "subjects": [
    {
      "name": "Direito Constitucional",
      "career_id": "00000000-0000-0000-0000-000000000000"
    },
    {
      "name": "Raciocinio Logico"
    }
  ]
}`

type SubjectImportItem = {
  name: string
  career_id?: string
}

type SubjectImportResult = {
  imported: number
  skipped: number
  errors: Array<{ line: number; external_id: string; reason: string }>
}

const requiredNameSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().min(1, "name obrigatorio."),
)

const optionalCareerIdSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value
    const trimmed = value.trim()
    return trimmed.length ? trimmed : undefined
  },
  z.string().uuid("career_id invalido.").optional(),
)

const subjectImportItemSchema = z.object({
  name: requiredNameSchema,
  career_id: optionalCareerIdSchema,
})

const subjectImportPayloadSchema = z.union([
  z.object({
    meta: z
      .object({
        name: z.string().min(1).optional(),
        version: z.string().min(1).optional(),
        updatedAt: z.string().min(1).optional(),
      })
      .optional(),
    subjects: z.array(subjectImportItemSchema).min(1),
  }),
  z.object({
    items: z.array(subjectImportItemSchema).min(1),
  }),
  z.array(subjectImportItemSchema).min(1),
  subjectImportItemSchema,
])

const toSubjectImportItems = (payload: z.infer<typeof subjectImportPayloadSchema>): SubjectImportItem[] => {
  if (Array.isArray(payload)) return payload
  if ("subjects" in payload) return payload.subjects
  if ("items" in payload) return payload.items
  return [payload]
}

const normalizeIssuePath = (path: Array<string | number>) => {
  if (!path.length) return "payload"
  return path.map((segment) => (typeof segment === "number" ? `[${segment}]` : segment)).join(".").replace(/\.\[/g, "[")
}

const resolveErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    return error.message || fallback
  }
  if (error instanceof Error) {
    return error.message || fallback
  }
  return fallback
}

export function CatalogCrudPage({
  title,
  description,
  endpoint,
  entityLabel,
  entityPlural,
  enableImageUpload = false,
  imageFolder = "uploads",
  enableJsonImport = false,
  deleteWarning,
}: CatalogCrudPageProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const searchParam = searchParams.get("q") ?? ""

  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  const [items, setItems] = useState<CatalogItem[]>([])
  const [search, setSearch] = useState(searchParam)
  const [page, setPage] = useState(1)
  const [name, setName] = useState("")
  const [editing, setEditing] = useState<CatalogItem | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [imageUrl, setImageUrl] = useState("")
  const [imageTouched, setImageTouched] = useState(false)
  const [imageUploading, setImageUploading] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const [activeTab, setActiveTab] = useState<"manual" | "json">("manual")
  const [rawJson, setRawJson] = useState("")
  const [isCopyingExample, setIsCopyingExample] = useState(false)
  const [copiedExample, setCopiedExample] = useState(false)
  const [jsonSubmitError, setJsonSubmitError] = useState<string | null>(null)
  const [jsonSubmitResult, setJsonSubmitResult] = useState<SubjectImportResult | null>(null)
  const [jsonSubmitting, setJsonSubmitting] = useState(false)
  const [deleteCandidate, setDeleteCandidate] = useState<CatalogItem | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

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
  const canUseJsonImport = enableJsonImport && endpoint === "/admin/subjects"
  const hasJson = rawJson.trim().length > 0

  useEffect(() => {
    if (!canUseJsonImport && activeTab !== "manual") {
      setActiveTab("manual")
    }
  }, [canUseJsonImport, activeTab])

  const resetImageState = () => {
    setImageUrl("")
    setImageTouched(false)
    setImageUploading(false)
    setImageError(null)
    if (imageInputRef.current) {
      imageInputRef.current.value = ""
    }
  }

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setImageError(null)
    setImageUploading(true)
    try {
      const result = await uploadAdminImage(file, imageFolder)
      setImageUrl(result.full.url)
      setImageTouched(true)
    } catch (error) {
      setImageError(resolveErrorMessage(error, "Falha ao enviar imagem."))
    } finally {
      setImageUploading(false)
      if (event.target) {
        event.target.value = ""
      }
    }
  }

  const handleClearImage = () => {
    setImageUrl("")
    setImageTouched(true)
    setImageError(null)
    if (imageInputRef.current) {
      imageInputRef.current.value = ""
    }
  }

  const copyExample = async () => {
    if (!canUseJsonImport) return
    setIsCopyingExample(true)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(SUBJECT_JSON_EXAMPLE)
      } else {
        const textarea = document.createElement("textarea")
        textarea.value = SUBJECT_JSON_EXAMPLE
        textarea.style.position = "fixed"
        textarea.style.left = "-9999px"
        textarea.style.top = "0"
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        document.execCommand("copy")
        document.body.removeChild(textarea)
      }
      setCopiedExample(true)
      window.setTimeout(() => setCopiedExample(false), 1200)
    } finally {
      setIsCopyingExample(false)
    }
  }

  const jsonValidation = useMemo(() => {
    if (!canUseJsonImport) {
      return { ok: false as const, message: "Importacao JSON indisponivel.", itemsCount: 0, items: [] as SubjectImportItem[] }
    }
    if (!rawJson.trim()) {
      return { ok: false as const, message: "Cole o JSON para validar.", itemsCount: 0, items: [] as SubjectImportItem[] }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawJson)
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : "JSON invalido.",
        itemsCount: 0,
        items: [] as SubjectImportItem[],
      }
    }

    const result = subjectImportPayloadSchema.safeParse(parsed)
    if (!result.success) {
      const first = result.error.issues[0]
      const path = first ? normalizeIssuePath(first.path) : "payload"
      return {
        ok: false as const,
        message: `${path}: ${first?.message ?? "JSON invalido."}`,
        itemsCount: 0,
        items: [] as SubjectImportItem[],
      }
    }

    const items = toSubjectImportItems(result.data)
    return { ok: true as const, message: null, itemsCount: items.length, items }
  }, [canUseJsonImport, rawJson])

  const loadItems = async (query?: string) => {
    setIsLoading(true)
    setListError(null)
    try {
      const trimmed = query?.trim()
      const path = trimmed ? `${endpoint}?q=${encodeURIComponent(trimmed)}` : endpoint
      const data = await apiFetch<CatalogResponse>(path)
      setItems(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      setListError(resolveErrorMessage(error, "Falha ao carregar registros."))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!canUse) return
    setPage(1)
    void loadItems(searchParam)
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

  const handleSave = async () => {
    setFormError(null)
    if (imageUploading) {
      setFormError("Aguarde o upload da imagem.")
      return
    }
    const trimmed = name.trim()
    if (!trimmed) {
      setFormError("Informe um nome.")
      return
    }
    setIsSaving(true)
    const payload: { name: string; image_url?: string | null } = { name: trimmed }
    if (enableImageUpload) {
      if (imageTouched || imageUrl) {
        const resolvedImageUrl = resolveImageUrl(imageUrl)
        payload.image_url = resolvedImageUrl ? resolvedImageUrl : null
      }
    }
    try {
      if (editing) {
        await apiFetch<{ item: CatalogItem }>(`${endpoint}/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch<{ item: CatalogItem }>(endpoint, {
          method: "POST",
          body: JSON.stringify(payload),
        })
      }
      setName("")
      setEditing(null)
      resetImageState()
      await loadItems(searchParam)
    } catch (error) {
      setFormError(resolveErrorMessage(error, "Falha ao salvar."))
    } finally {
      setIsSaving(false)
    }
  }

  const handleJsonSubmit = async () => {
    setJsonSubmitError(null)
    setJsonSubmitResult(null)

    if (!canUseJsonImport) {
      setJsonSubmitError("Importacao JSON indisponivel para este cadastro.")
      return
    }
    if (!token) {
      setJsonSubmitError("Faca login antes de cadastrar.")
      return
    }
    if (roleId !== 5) {
      setJsonSubmitError("Acesso restrito ao SUPERADM (role_id=5).")
      return
    }
    if (!jsonValidation.ok) {
      setJsonSubmitError("JSON invalido. Corrija antes de cadastrar.")
      return
    }

    setJsonSubmitting(true)
    const result: SubjectImportResult = {
      imported: 0,
      skipped: 0,
      errors: [],
    }

    try {
      for (let index = 0; index < jsonValidation.items.length; index += 1) {
        const item = jsonValidation.items[index]
        const payload: { name: string; career_id?: string } = {
          name: item.name.trim(),
        }

        if (item.career_id) {
          payload.career_id = item.career_id
        }

        try {
          await apiFetch<{ item: CatalogItem }>(endpoint, {
            method: "POST",
            body: JSON.stringify(payload),
          })
          result.imported += 1
        } catch (error) {
          result.skipped += 1
          result.errors.push({
            line: index + 1,
            external_id: item.name || `linha-${index + 1}`,
            reason: resolveErrorMessage(error, "Falha ao importar item."),
          })
        }
      }

      setJsonSubmitResult(result)
      if (result.imported > 0) {
        await loadItems(searchParam)
      }
    } catch (error) {
      setJsonSubmitError(resolveErrorMessage(error, "Falha ao importar JSON."))
    } finally {
      setJsonSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSave()
  }

  const handleEdit = (item: CatalogItem) => {
    setActiveTab("manual")
    setEditing(item)
    setName(item.name)
    setFormError(null)
    if (enableImageUpload) {
      setImageUrl(item.image_url ?? "")
      setImageTouched(false)
      setImageError(null)
    }
  }

  const handleCancelEdit = () => {
    setEditing(null)
    setName("")
    setFormError(null)
    if (enableImageUpload) {
      resetImageState()
    }
  }

  const performDelete = async (item: CatalogItem) => {
    setFormError(null)
    setDeletingId(item.id)
    try {
      await apiFetch(`${endpoint}/${item.id}`, { method: "DELETE" })
      if (editing?.id === item.id) {
        handleCancelEdit()
      }
      await loadItems(searchParam)
      return true
    } catch (error) {
      setFormError(resolveErrorMessage(error, "Falha ao excluir."))
      return false
    } finally {
      setDeletingId(null)
    }
  }

  const handleDelete = async (item: CatalogItem) => {
    if (deleteWarning) {
      setDeleteCandidate(item)
      return
    }
    if (!window.confirm(`Excluir ${item.name}?`)) return
    await performDelete(item)
  }

  const handleCancelDeleteWarning = () => {
    if (deletingId) return
    setDeleteCandidate(null)
  }

  const handleConfirmDeleteWarning = async () => {
    if (!deleteCandidate || deletingId) return
    const shouldClose = await performDelete(deleteCandidate)
    if (shouldClose) {
      setDeleteCandidate(null)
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

  const previewImageUrl = resolveImageUrl(imageUrl)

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
                    <p className="text-small text-muted">
                      Adicione e edite {entityPlural}. Use a busca para filtrar.
                    </p>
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
                        placeholder={`Buscar ${entityLabel}`}
                        className="h-11 pl-9"
                      />
                    </div>
                  </div>

                  {canUseJsonImport ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={activeTab === "manual" ? "default" : "outline"}
                        onClick={() => setActiveTab("manual")}
                        disabled={isSaving || jsonSubmitting}
                      >
                        Cadastro manual
                      </Button>
                      <Button
                        type="button"
                        variant={activeTab === "json" ? "default" : "outline"}
                        onClick={() => setActiveTab("json")}
                        disabled={isSaving || jsonSubmitting}
                      >
                        Importar JSON
                      </Button>
                    </div>
                  ) : null}

                  {activeTab === "manual" ? (
                    <>
                      <div className="space-y-2">
                        <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                          Nome da {entityLabel}
                        </Label>
                        <form className="flex flex-wrap items-center gap-2" onSubmit={handleSubmit}>
                          <Input
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder={`Digite o nome da ${entityLabel}`}
                            className="h-11 flex-1 min-w-[220px]"
                          />
                          <Button type="submit" disabled={isSaving || imageUploading} className="h-11">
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

                      {enableImageUpload ? (
                        <div className="space-y-2">
                          <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                            Imagem (opcional)
                          </Label>
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              ref={imageInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleImageChange}
                              disabled={isSaving || imageUploading}
                              className="h-11 flex-1 min-w-[220px] cursor-pointer"
                            />
                            {imageUrl ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleClearImage}
                                disabled={isSaving || imageUploading}
                              >
                                Remover imagem
                              </Button>
                            ) : null}
                          </div>
                          {imageUploading ? <p className="text-xs text-muted">Enviando imagem...</p> : null}
                          {imageError ? <p className="text-xs text-red-600">{imageError}</p> : null}
                          {imageUrl ? (
                            <img
                              src={previewImageUrl}
                              alt={`Imagem da ${entityLabel}`}
                              className="h-16 w-16 rounded-md border border-border object-cover"
                            />
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  ) : canUseJsonImport ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-ui text-text">Importar JSON</h3>
                          <p className="text-small text-muted">
                            Aceita objeto unico, array de objetos ou {"{ subjects: [...] }"}.
                          </p>
                        </div>
                        {!hasJson ? (
                          <Badge variant="outline" className="text-muted bg-transparent">
                            Cole o JSON para validar
                          </Badge>
                        ) : jsonValidation.ok ? (
                          <Badge
                            variant="outline"
                            className="border-[rgba(34,197,94,0.35)] text-[rgba(22,163,74,1)] bg-[rgba(34,197,94,0.06)]"
                          >
                            JSON valido - {jsonValidation.itemsCount} materia(s)
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-[rgba(239,68,68,0.35)] text-[rgba(185,28,28,1)] bg-[rgba(239,68,68,0.06)]"
                          >
                            JSON invalido
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <Label htmlFor="jsonPayload" className="text-label font-semibold text-muted uppercase tracking-wide">
                            JSON
                          </Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-muted hover:text-text"
                            onClick={copyExample}
                            disabled={jsonSubmitting || isCopyingExample}
                          >
                            <Copy className="h-4 w-4" />
                            {copiedExample ? "Copiado!" : "Copiar exemplo"}
                          </Button>
                        </div>
                        <Textarea
                          id="jsonPayload"
                          value={rawJson}
                          onChange={(event) => setRawJson(event.target.value)}
                          className="min-h-[260px] font-mono text-[13px] leading-[1.6]"
                          placeholder={SUBJECT_JSON_EXAMPLE}
                        />
                        <div className="text-small text-muted">
                          {jsonValidation.ok ? (
                            <>
                              Pronto para importar. Materias detectadas:{" "}
                              <strong className="text-text">{jsonValidation.itemsCount}</strong>.
                            </>
                          ) : (
                            <>Validacao: {jsonValidation.message}</>
                          )}
                          <div>Obrigatorio: name.</div>
                          <div>Opcional: career_id (UUID).</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <Button onClick={handleJsonSubmit} disabled={jsonSubmitting || !jsonValidation.ok}>
                          <UploadCloud className="h-4 w-4" />
                          {jsonSubmitting ? "Importando..." : "Importar materias"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="text-muted hover:text-text"
                          onClick={() => {
                            setRawJson("")
                            setJsonSubmitError(null)
                            setJsonSubmitResult(null)
                          }}
                          disabled={jsonSubmitting}
                        >
                          <Trash2 className="h-4 w-4" />
                          Limpar
                        </Button>
                      </div>

                      {jsonSubmitError ? (
                        <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                          Erro: {jsonSubmitError}
                        </div>
                      ) : null}

                      {jsonSubmitResult ? (
                        <div className="space-y-3">
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">imported: {jsonSubmitResult.imported}</Badge>
                            <Badge variant="secondary">skipped: {jsonSubmitResult.skipped}</Badge>
                            <Badge variant="secondary">errors: {jsonSubmitResult.errors.length}</Badge>
                          </div>
                          {jsonSubmitResult.errors.length ? (
                            <div className="rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
                              <div className="text-ui font-semibold text-text">Erros (ate 20)</div>
                              <ul className="mt-2 max-h-56 overflow-auto space-y-1 text-small text-muted">
                                {jsonSubmitResult.errors.slice(0, 20).map((err) => (
                                  <li key={`${err.line}-${err.external_id}`}>
                                    linha {err.line} ({err.external_id || "sem-id"}): {err.reason}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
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
                            disabled={Boolean(deletingId)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deletingId === item.id ? "Excluindo..." : "Excluir"}
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-border bg-[color:var(--ds-surface-2)] px-4 py-8 text-center text-small text-muted">
                      Nenhum registro encontrado.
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
      {deleteWarning && deleteCandidate ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Fechar confirmacao de exclusao"
            onClick={handleCancelDeleteWarning}
          />
          <div className="relative z-[121] w-full max-w-xl rounded-2xl border border-border bg-surface p-6 shadow-2xl">
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-h5 text-text">{deleteWarning.title}</h3>
                <p className="mt-2 text-small text-muted">{deleteWarning.message}</p>
              </div>

              <div className="rounded-lg border border-[rgba(239,68,68,0.25)] bg-[rgba(239,68,68,0.06)] p-4">
                <div className="text-small font-semibold text-[rgba(185,28,28,1)]">
                  Item selecionado: {deleteCandidate.name}
                </div>
                {deleteWarning.risks.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-[rgba(153,27,27,1)]">
                    {deleteWarning.risks.map((risk, index) => (
                      <li key={`${risk}-${index}`}>- {risk}</li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={handleCancelDeleteWarning} disabled={Boolean(deletingId)}>
                  {deleteWarning.cancelLabel ?? "Cancelar"}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  className="bg-[rgba(185,28,28,1)] text-white hover:brightness-110"
                  onClick={() => void handleConfirmDeleteWarning()}
                  disabled={Boolean(deletingId)}
                >
                  {deletingId === deleteCandidate.id
                    ? "Excluindo..."
                    : (deleteWarning.confirmLabel ?? "Confirmar exclusao em cascata")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

