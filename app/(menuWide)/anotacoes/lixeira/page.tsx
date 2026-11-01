"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { NoteItem } from "@/components/anotacoes/types"
import { ApiError, apiFetch } from "@/lib/http"
import { ArrowLeft, Pin, RotateCcw, Trash2 } from "lucide-react"

const NOTES_TRASH_STORAGE_KEY = "qs-notes-trash-v1"
const NOTE_COLORS_STORAGE_KEY = "qs-notes-colors-v2"
const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

type NoteColorKey = "default" | "sand" | "mint" | "sky" | "rose" | "peach"

type TrashNoteItem = {
  trash_id: string
  original_id: string
  title: string
  content: string
  is_pinned: boolean
  color: NoteColorKey
  deleted_at: string
}

const isColorKey = (value: string): value is NoteColorKey =>
  value === "default" ||
  value === "sand" ||
  value === "mint" ||
  value === "sky" ||
  value === "rose" ||
  value === "peach"

const normalizeText = (value: string) => value.trim()

const buildPreview = (value: string) => {
  const normalized = normalizeText(value)
  if (!normalized) return ""
  if (normalized.length <= 260) return normalized
  return `${normalized.slice(0, 257).trimEnd()}...`
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "data desconhecida"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const parseTrashList = (value: string | null): TrashNoteItem[] => {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return []

    const next: TrashNoteItem[] = []
    parsed.forEach((item) => {
      if (!item || typeof item !== "object") return
      const record = item as Record<string, unknown>
      const trashId = typeof record.trash_id === "string" ? record.trash_id : ""
      const originalId = typeof record.original_id === "string" ? record.original_id : ""
      const title = typeof record.title === "string" ? record.title : ""
      const content = typeof record.content === "string" ? record.content : ""
      const deletedAt = typeof record.deleted_at === "string" ? record.deleted_at : ""
      const isPinned = typeof record.is_pinned === "boolean" ? record.is_pinned : false
      const colorValue = typeof record.color === "string" ? record.color : "default"
      const color = isColorKey(colorValue) ? colorValue : "default"

      if (!trashId || !originalId || !title || !content || !deletedAt) return
      next.push({
        trash_id: trashId,
        original_id: originalId,
        title,
        content,
        is_pinned: isPinned,
        color,
        deleted_at: deletedAt,
      })
    })

    const cutoff = Date.now() - TRASH_RETENTION_MS
    return next
      .filter((item) => {
        const deletedAtTime = new Date(item.deleted_at).getTime()
        return Number.isFinite(deletedAtTime) && deletedAtTime >= cutoff
      })
      .sort((a, b) => new Date(b.deleted_at).getTime() - new Date(a.deleted_at).getTime())
  } catch {
    return []
  }
}

const parseColorMap = (value: string | null): Record<string, NoteColorKey> => {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value) as Record<string, string>
    const next: Record<string, NoteColorKey> = {}
    Object.entries(parsed).forEach(([id, color]) => {
      if (typeof id !== "string" || typeof color !== "string") return
      if (!isColorKey(color)) return
      if (color === "default") return
      next[id] = color
    })
    return next
  } catch {
    return {}
  }
}

const parseNoteColorKey = (value: unknown): NoteColorKey | null => {
  if (typeof value !== "string") return null
  return isColorKey(value) ? value : null
}

const shouldRetryWithoutColor = (error: unknown) => {
  if (!(error instanceof ApiError)) return false
  return error.status === 400 || error.status === 422
}

export default function AnotacoesLixeiraPage() {
  const [trashNotes, setTrashNotes] = useState<TrashNoteItem[]>([])
  const [loading, setLoading] = useState(true)
  const [restoringTrashId, setRestoringTrashId] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const current = parseTrashList(window.localStorage.getItem(NOTES_TRASH_STORAGE_KEY))
    setTrashNotes(current)
    setLoading(false)
    try {
      window.localStorage.setItem(NOTES_TRASH_STORAGE_KEY, JSON.stringify(current))
    } catch {
      // ignore storage write failure
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    if (loading) return
    try {
      window.localStorage.setItem(NOTES_TRASH_STORAGE_KEY, JSON.stringify(trashNotes))
    } catch {
      // ignore storage write failure
    }
  }, [loading, trashNotes])

  const restoreTrashNote = async (item: TrashNoteItem) => {
    if (restoringTrashId === item.trash_id) return

    setRestoringTrashId(item.trash_id)
    try {
      const basePayload = {
        title: normalizeText(item.title),
        content: normalizeText(item.content),
        is_pinned: item.is_pinned,
      }

      let restored: NoteItem
      try {
        restored = await apiFetch<NoteItem>("/notes", {
          method: "POST",
          body: JSON.stringify({
            ...basePayload,
            color: item.color,
          }),
        })
      } catch (errorWithColor) {
        if (!shouldRetryWithoutColor(errorWithColor)) {
          throw errorWithColor
        }
        restored = await apiFetch<NoteItem>("/notes", {
          method: "POST",
          body: JSON.stringify(basePayload),
        })
      }

      if (typeof window !== "undefined") {
        const colorMap = parseColorMap(window.localStorage.getItem(NOTE_COLORS_STORAGE_KEY))
        const persistedColor = parseNoteColorKey(restored.color) ?? item.color
        if (persistedColor !== "default") {
          colorMap[restored.id] = persistedColor
        }
        window.localStorage.setItem(NOTE_COLORS_STORAGE_KEY, JSON.stringify(colorMap))
      }

      setTrashNotes((current) => current.filter((trashItem) => trashItem.trash_id !== item.trash_id))
      toast.success("Anotação restaurada.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível restaurar anotação.")
    } finally {
      setRestoringTrashId(null)
    }
  }

  const clearTrash = () => {
    if (!trashNotes.length) return
    const confirmed = window.confirm("Limpar a lixeira? Isso remove o histórico local de recuperação.")
    if (!confirmed) return
    setTrashNotes([])
    toast.success("Lixeira limpa.")
  }

  return (
    <main className="page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-small text-muted">As notas na lixeira são excluídas após sete dias.</p>
        </div>
        <div className="flex items-center gap-2">
          {trashNotes.length ? (
            <Button type="button" variant="outline" onClick={clearTrash}>
              Limpar lixeira
            </Button>
          ) : null}
          <Button type="button" variant="outline" asChild>
            <Link href="/anotacoes">
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index}>
              <CardContent className="space-y-3 p-4">
                <div className="h-5 w-3/5 animate-pulse rounded bg-[color:var(--ds-surface-2)]" />
                <div className="h-4 w-full animate-pulse rounded bg-[color:var(--ds-surface-2)]" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-[color:var(--ds-surface-2)]" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {!loading && !trashNotes.length ? (
        <Card className="border-dashed">
          <CardContent className="flex min-h-[420px] flex-col items-center justify-center gap-4 p-8 text-center">
            <Trash2 className="h-16 w-16 text-muted/35" />
            <h2 className="text-h6 text-text">Nenhuma nota na lixeira</h2>
          </CardContent>
        </Card>
      ) : null}

      {!loading && trashNotes.length ? (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {trashNotes.map((item) => (
            <Card key={item.trash_id} className="border-dashed">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-[16px] font-semibold text-text">{item.title}</h2>
                  {item.is_pinned ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[rgba(79,107,255,0.14)] px-2 py-1 text-[11px] text-[color:var(--brand-blue)]">
                      <Pin className="h-3.5 w-3.5" />
                      Fixada
                    </span>
                  ) : null}
                </div>
                <p className="whitespace-pre-line text-small text-text/90">{buildPreview(item.content)}</p>
                <div className="flex items-center justify-between border-t border-border/70 pt-2">
                  <span className="text-[11px] text-muted">{`Excluída em ${formatDateTime(item.deleted_at)}`}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={restoringTrashId === item.trash_id}
                    onClick={() => void restoreTrashNote(item)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    {restoringTrashId === item.trash_id ? "Restaurando..." : "Restaurar"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}
    </main>
  )
}

