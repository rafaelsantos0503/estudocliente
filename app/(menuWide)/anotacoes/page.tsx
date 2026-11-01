"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { NoteItem, NoteListItem, NoteListResponse } from "@/components/anotacoes/types"
import { ApiError, apiFetch } from "@/lib/http"
import { useTheme } from "@/hooks/use-theme"
import {
  CheckSquare,
  GripVertical,
  Image as ImageIcon,
  NotebookPen,
  Palette,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react"

const PAGE_SIZE = 100
const NOTE_COLORS_STORAGE_KEY = "qs-notes-colors-v2"
const NOTES_TRASH_STORAGE_KEY = "qs-notes-trash-v1"
const TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

type NoteSection = "pinned" | "others"
type NoteColorKey = "default" | "sand" | "mint" | "sky" | "rose" | "peach"

type NoteFormState = {
  title: string
  content: string
  is_pinned: boolean
  color: NoteColorKey
}

type NoteEditState = NoteFormState & {
  id: string
}

type TrashNoteItem = {
  trash_id: string
  original_id: string
  title: string
  content: string
  is_pinned: boolean
  color: NoteColorKey
  deleted_at: string
}

type DragState = {
  id: string
  section: NoteSection
} | null

type NoteColorOption = {
  key: NoteColorKey
  label: string
  cardClassName: string
  cardStyle?: CSSProperties
  cardStyleDark?: CSSProperties
  dotClassName: string
  dotStyle?: CSSProperties
  dotStyleDark?: CSSProperties
}

const NOTE_COLORS: NoteColorOption[] = [
  {
    key: "default",
    label: "Padrão",
    cardClassName: "bg-surface border-border",
    dotClassName: "bg-slate-200",
  },
  {
    key: "sand",
    label: "Areia",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFF8D8", borderColor: "#E8DA9E" },
    cardStyleDark: { backgroundColor: "#5A3A12", borderColor: "#B77A2E" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#E8DA9E" },
    dotStyleDark: { backgroundColor: "#E6B96D" },
  },
  {
    key: "mint",
    label: "Menta",
    cardClassName: "",
    cardStyle: { backgroundColor: "#E7F8E8", borderColor: "#AFDBB3" },
    cardStyleDark: { backgroundColor: "#0F4A3A", borderColor: "#3AA785" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#AFDBB3" },
    dotStyleDark: { backgroundColor: "#55D2AA" },
  },
  {
    key: "sky",
    label: "Céu",
    cardClassName: "",
    cardStyle: { backgroundColor: "#E6F2FF", borderColor: "#A9C9EF" },
    cardStyleDark: { backgroundColor: "#0E3F66", borderColor: "#4F9DD8" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#A9C9EF" },
    dotStyleDark: { backgroundColor: "#79B6E9" },
  },
  {
    key: "rose",
    label: "Rosa",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFECEC", borderColor: "#EAB7B7" },
    cardStyleDark: { backgroundColor: "#5A1F34", borderColor: "#D17C95" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#EAB7B7" },
    dotStyleDark: { backgroundColor: "#E7A3B8" },
  },
  {
    key: "peach",
    label: "Pêssego",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFF1E5", borderColor: "#EFC9A4" },
    cardStyleDark: { backgroundColor: "#5A2F1A", borderColor: "#D38A5B" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#EFC9A4" },
    dotStyleDark: { backgroundColor: "#EEB58A" },
  },
]

const resolveCardStyle = (option: NoteColorOption, isDarkTheme: boolean) =>
  isDarkTheme ? option.cardStyleDark ?? option.cardStyle : option.cardStyle

const resolveDotStyle = (option: NoteColorOption, isDarkTheme: boolean) =>
  isDarkTheme ? option.dotStyleDark ?? option.dotStyle : option.dotStyle

const EMPTY_FORM: NoteFormState = {
  title: "",
  content: "",
  is_pinned: false,
  color: "default",
}

const normalizeText = (value: string) => value.trim()

const buildPreview = (value: string) => {
  const normalized = normalizeText(value)
  if (!normalized) return ""
  if (normalized.length <= 260) return normalized
  return `${normalized.slice(0, 257).trimEnd()}...`
}

const formatUpdatedAt = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "Atualizada recentemente"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const sortByUpdatedAt = (items: NoteListItem[]) =>
  [...items].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())

const sortPinnedFirst = (items: NoteListItem[]) => {
  const pinned = sortByUpdatedAt(items.filter((item) => item.is_pinned))
  const others = sortByUpdatedAt(items.filter((item) => !item.is_pinned))
  return [...pinned, ...others]
}

const moveItem = <T,>(items: T[], from: number, to: number) => {
  const copy = [...items]
  const [removed] = copy.splice(from, 1)
  copy.splice(to, 0, removed)
  return copy
}

const reorderInsideSection = (
  notes: NoteListItem[],
  section: NoteSection,
  sourceId: string,
  targetId: string,
) => {
  const sectionPinned = section === "pinned"
  const sectionItems = notes.filter((item) => item.is_pinned === sectionPinned)
  const sourceIndex = sectionItems.findIndex((item) => item.id === sourceId)
  const targetIndex = sectionItems.findIndex((item) => item.id === targetId)
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return notes

  const reorderedSection = moveItem(sectionItems, sourceIndex, targetIndex)
  const pinned = sectionPinned ? reorderedSection : notes.filter((item) => item.is_pinned)
  const others = sectionPinned ? notes.filter((item) => !item.is_pinned) : reorderedSection
  return [...pinned, ...others]
}

const isColorKey = (value: string): value is NoteColorKey =>
  NOTE_COLORS.some((option) => option.key === value)

const parseColorMap = (value: string | null): Record<string, NoteColorKey> => {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value) as Record<string, string>
    const next: Record<string, NoteColorKey> = {}
    Object.entries(parsed).forEach(([id, color]) => {
      if (typeof id !== "string" || typeof color !== "string") return
      const parsedColor = parseNoteColorKey(color)
      if (!parsedColor || parsedColor === "default") return
      next[id] = parsedColor
    })
    return next
  } catch {
    return {}
  }
}

const parseNoteColorKey = (value: unknown): NoteColorKey | null => {
  if (typeof value !== "string") return null
  const normalized = value.trim().toLowerCase()
  return isColorKey(normalized) ? normalized : null
}

const mergeColorMapFromNotes = (
  current: Record<string, NoteColorKey>,
  notes: Array<{ id: string; color?: string | null }>,
) => {
  let next = current
  for (const note of notes) {
    const parsedColor = parseNoteColorKey(note.color)
    if (!parsedColor) continue
    next = applyNoteColor(next, note.id, parsedColor)
  }
  return next
}

const shouldRetryWithoutColor = (error: unknown) => {
  if (!(error instanceof ApiError)) return false
  return error.status === 400 || error.status === 422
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

const appendTrashNoteToStorage = (note: TrashNoteItem) => {
  if (typeof window === "undefined") return
  try {
    const current = parseTrashList(window.localStorage.getItem(NOTES_TRASH_STORAGE_KEY))
    const next = [note, ...current]
      .sort((a, b) => new Date(b.deleted_at).getTime() - new Date(a.deleted_at).getTime())
    window.localStorage.setItem(NOTES_TRASH_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage write failure
  }
}

const toListItem = (note: NoteItem): NoteListItem => ({
  id: note.id,
  title: note.title,
  content_preview: buildPreview(note.content),
  is_pinned: note.is_pinned,
  created_at: note.created_at,
  updated_at: note.updated_at,
})

type PrepareNotePayloadResult =
  | { kind: "empty" }
  | { kind: "error"; message: string }
  | {
      kind: "payload"
      payload: {
        title: string
        content: string
      }
    }

const prepareNotePayload = (titleInput: string, contentInput: string): PrepareNotePayloadResult => {
  const normalizedTitle = normalizeText(titleInput)
  const normalizedContent = normalizeText(contentInput)

  if (!normalizedTitle && !normalizedContent) {
    return { kind: "empty" }
  }

  const title = normalizedTitle || "Sem título"
  const content = normalizedContent || "Sem conteúdo"

  if (title.length > 120) {
    return { kind: "error", message: "Título com no máximo 120 caracteres." }
  }
  if (content.length > 20000) {
    return { kind: "error", message: "Conteúdo com no máximo 20000 caracteres." }
  }

  return {
    kind: "payload",
    payload: {
      title,
      content,
    },
  }
}

const applyNoteColor = (
  current: Record<string, NoteColorKey>,
  noteId: string,
  color: NoteColorKey,
) => {
  if (color === "default") {
    const { [noteId]: _removed, ...rest } = current
    return rest
  }
  return {
    ...current,
    [noteId]: color,
  }
}

const removeNoteColor = (current: Record<string, NoteColorKey>, noteId: string) => {
  const { [noteId]: _removed, ...rest } = current
  return rest
}

export default function AnotacoesPage() {
  const { theme } = useTheme()
  const isDarkTheme = theme === "dark"
  const router = useRouter()
  const searchParams = useSearchParams()
  const composeParam = searchParams.get("compose")
  const editParam = searchParams.get("edit")

  const [notes, setNotes] = useState<NoteListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchTerm, setSearchTerm] = useState("")
  const [composerOpen, setComposerOpen] = useState(false)
  const [form, setForm] = useState<NoteFormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const [editForm, setEditForm] = useState<NoteEditState | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [editLoadingId, setEditLoadingId] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [pinningId, setPinningId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [noteColors, setNoteColors] = useState<Record<string, NoteColorKey>>({})

  const [dragState, setDragState] = useState<DragState>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const composerRef = useRef<HTMLElement | null>(null)
  const editRef = useRef<HTMLDivElement | null>(null)
  const notesApiColorSupportRef = useRef<boolean | null>(null)

  const clearQueryKeys = useCallback(
    (keys: string[]) => {
      const params = new URLSearchParams(searchParams.toString())
      let changed = false
      keys.forEach((key) => {
        if (!params.has(key)) return
        params.delete(key)
        changed = true
      })
      if (!changed) return
      const next = params.toString()
      router.replace(next ? `/anotacoes?${next}` : "/anotacoes", { scroll: false })
    },
    [router, searchParams],
  )

  const loadNotes = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const payload = await apiFetch<NoteListResponse>(`/notes?page=1&page_size=${PAGE_SIZE}`, {
        method: "GET",
        cache: "no-store",
      })
      const nextNotes = payload.data ?? []
      if (nextNotes.some((note) => parseNoteColorKey(note.color))) {
        notesApiColorSupportRef.current = true
      }
      setNotes(sortPinnedFirst(nextNotes))
      setNoteColors((current) => mergeColorMapFromNotes(current, nextNotes))
    } catch (currentError) {
      setNotes([])
      setError(currentError instanceof Error ? currentError.message : "Não foi possível carregar anotações.")
    } finally {
      setLoading(false)
    }
  }, [])

  const openEdit = useCallback(
    async (noteId: string) => {
      if (!noteId) return
      setEditLoadingId(noteId)
      setEditError(null)
      try {
        const payload = await apiFetch<NoteItem>(`/notes/${noteId}`, {
          method: "GET",
          cache: "no-store",
        })
        const serverColor = parseNoteColorKey(payload.color)
        if (serverColor) {
          notesApiColorSupportRef.current = true
          setNoteColors((current) => applyNoteColor(current, payload.id, serverColor))
        }
        setEditForm({
          id: payload.id,
          title: payload.title,
          content: payload.content,
          is_pinned: payload.is_pinned,
          color: serverColor ?? noteColors[payload.id] ?? "default",
        })
      } catch (currentError) {
        toast.error(currentError instanceof Error ? currentError.message : "Não foi possível abrir anotação.")
      } finally {
        setEditLoadingId(null)
      }
    },
    [noteColors],
  )

  useEffect(() => {
    void loadNotes()
  }, [loadNotes])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const savedColors = window.localStorage.getItem(NOTE_COLORS_STORAGE_KEY)
      setNoteColors(parseColorMap(savedColors))
    } catch {
      // ignore storage read failure
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      window.localStorage.setItem(NOTE_COLORS_STORAGE_KEY, JSON.stringify(noteColors))
    } catch {
      // ignore storage write failure
    }
  }, [noteColors])

  useEffect(() => {
    const hasLegacyPrefill =
      Boolean(searchParams.get("prefill_contest_id")) ||
      Boolean(searchParams.get("prefill_subject_id")) ||
      Boolean(searchParams.get("prefill_topic_id")) ||
      Boolean(searchParams.get("prefill_question_id"))

    if (composeParam !== "1" && !hasLegacyPrefill) return
    setComposerOpen(true)
    clearQueryKeys([
      "compose",
      "prefill_contest_id",
      "prefill_subject_id",
      "prefill_topic_id",
      "prefill_question_id",
    ])
  }, [clearQueryKeys, composeParam, searchParams])

  useEffect(() => {
    if (!editParam) return
    void openEdit(editParam)
    clearQueryKeys(["edit"])
  }, [clearQueryKeys, editParam, openEdit])

  const normalizedSearch = normalizeText(searchTerm).toLowerCase()
  const dragEnabled = normalizedSearch.length === 0

  const filteredNotes = useMemo(() => {
    if (!normalizedSearch) return notes
    return notes.filter((note) =>
      `${note.title} ${note.content_preview}`.toLowerCase().includes(normalizedSearch),
    )
  }, [normalizedSearch, notes])

  const pinnedNotes = useMemo(
    () => filteredNotes.filter((note) => note.is_pinned),
    [filteredNotes],
  )
  const normalNotes = useMemo(
    () => filteredNotes.filter((note) => !note.is_pinned),
    [filteredNotes],
  )

  const cardsLayoutClass = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"

  const saveComposerDraft = useCallback(
    async (
      draft: NoteFormState,
      options?: { closeOnSuccess?: boolean; closeOnEmpty?: boolean; showEmptyError?: boolean },
    ) => {
      if (creating) return false
      const closeOnSuccess = options?.closeOnSuccess ?? true
      const closeOnEmpty = options?.closeOnEmpty ?? false
      const showEmptyError = options?.showEmptyError ?? true
      setFormError(null)

      const prepared = prepareNotePayload(draft.title, draft.content)
      if (prepared.kind === "empty") {
        if (showEmptyError) {
          setFormError("Digite um título ou conteúdo para salvar.")
        }
        if (closeOnEmpty) {
          setComposerOpen(false)
          setForm(EMPTY_FORM)
        }
        return false
      }
      if (prepared.kind === "error") {
        setFormError(prepared.message)
        return false
      }

      setCreating(true)
      try {
        const basePayload = {
          title: prepared.payload.title,
          content: prepared.payload.content,
          is_pinned: draft.is_pinned,
        }
        let created: NoteItem
        const tryWithColor = notesApiColorSupportRef.current !== false
        if (tryWithColor) {
          try {
            created = await apiFetch<NoteItem>("/notes", {
              method: "POST",
              body: JSON.stringify({
                ...basePayload,
                color: draft.color,
              }),
            })
            notesApiColorSupportRef.current = true
          } catch (errorWithColor) {
            if (!shouldRetryWithoutColor(errorWithColor)) {
              throw errorWithColor
            }
            notesApiColorSupportRef.current = false
            created = await apiFetch<NoteItem>("/notes", {
              method: "POST",
              body: JSON.stringify(basePayload),
            })
          }
        } else {
          created = await apiFetch<NoteItem>("/notes", {
            method: "POST",
            body: JSON.stringify(basePayload),
          })
        }

        setNotes((current) => sortPinnedFirst([toListItem(created), ...current]))
        const persistedColor = parseNoteColorKey(created.color) ?? draft.color
        setNoteColors((current) => applyNoteColor(current, created.id, persistedColor))
        setForm(EMPTY_FORM)
        if (closeOnSuccess) {
          setComposerOpen(false)
        }
        toast.success("Anotação criada.")
        return true
      } catch (currentError) {
        setFormError(currentError instanceof Error ? currentError.message : "Não foi possível criar anotação.")
        return false
      } finally {
        setCreating(false)
      }
    },
    [creating],
  )

  const saveEditDraft = useCallback(
    async (
      draft: NoteEditState,
      options?: { closeOnSuccess?: boolean; showEmptyError?: boolean },
    ) => {
      if (savingEdit) return false
      const closeOnSuccess = options?.closeOnSuccess ?? true
      const showEmptyError = options?.showEmptyError ?? true
      setEditError(null)

      const prepared = prepareNotePayload(draft.title, draft.content)
      if (prepared.kind === "empty") {
        if (showEmptyError) {
          setEditError("Digite um título ou conteúdo para salvar.")
        }
        return false
      }
      if (prepared.kind === "error") {
        setEditError(prepared.message)
        return false
      }

      setSavingEdit(true)
      try {
        const basePayload = {
          title: prepared.payload.title,
          content: prepared.payload.content,
          is_pinned: draft.is_pinned,
        }
        let updated: NoteItem
        const tryWithColor = notesApiColorSupportRef.current !== false
        if (tryWithColor) {
          try {
            updated = await apiFetch<NoteItem>(`/notes/${draft.id}`, {
              method: "PATCH",
              body: JSON.stringify({
                ...basePayload,
                color: draft.color,
              }),
            })
            notesApiColorSupportRef.current = true
          } catch (errorWithColor) {
            if (!shouldRetryWithoutColor(errorWithColor)) {
              throw errorWithColor
            }
            notesApiColorSupportRef.current = false
            updated = await apiFetch<NoteItem>(`/notes/${draft.id}`, {
              method: "PATCH",
              body: JSON.stringify(basePayload),
            })
          }
        } else {
          updated = await apiFetch<NoteItem>(`/notes/${draft.id}`, {
            method: "PATCH",
            body: JSON.stringify(basePayload),
          })
        }

        setNotes((current) =>
          sortPinnedFirst(
            current.map((item) =>
              item.id === updated.id
                ? {
                    ...item,
                    title: updated.title,
                    content_preview: buildPreview(updated.content),
                    is_pinned: updated.is_pinned,
                    updated_at: updated.updated_at,
                  }
                : item,
            ),
          ),
        )

        const persistedColor = parseNoteColorKey(updated.color) ?? draft.color
        setNoteColors((current) => applyNoteColor(current, draft.id, persistedColor))
        if (closeOnSuccess) {
          setEditForm(null)
        }
        toast.success("Anotação atualizada.")
        return true
      } catch (currentError) {
        setEditError(currentError instanceof Error ? currentError.message : "Não foi possível atualizar anotação.")
        return false
      } finally {
        setSavingEdit(false)
      }
    },
    [savingEdit],
  )

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void saveComposerDraft(form, { closeOnSuccess: true, closeOnEmpty: false, showEmptyError: true })
  }

  const handleEditSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editForm) return
    void saveEditDraft(editForm, { closeOnSuccess: true, showEmptyError: true })
  }

  useEffect(() => {
    if (!composerOpen) return

    const handleClickOutsideComposer = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (composerRef.current?.contains(target)) return
      if (editRef.current?.contains(target)) return
      void saveComposerDraft(form, {
        closeOnSuccess: true,
        closeOnEmpty: true,
        showEmptyError: false,
      })
    }

    document.addEventListener("mousedown", handleClickOutsideComposer)
    return () => {
      document.removeEventListener("mousedown", handleClickOutsideComposer)
    }
  }, [composerOpen, form, saveComposerDraft])

  useEffect(() => {
    if (!editForm) return

    const handleClickOutsideEdit = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (editRef.current?.contains(target)) return
      void saveEditDraft(editForm, {
        closeOnSuccess: true,
        showEmptyError: true,
      })
    }

    document.addEventListener("mousedown", handleClickOutsideEdit)
    return () => {
      document.removeEventListener("mousedown", handleClickOutsideEdit)
    }
  }, [editForm, saveEditDraft])

  useEffect(() => {
    if (!editForm) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      void saveEditDraft(editForm, {
        closeOnSuccess: true,
        showEmptyError: false,
      })
    }

    document.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("keydown", handleEscape)
    }
  }, [editForm, saveEditDraft])

  const togglePin = async (note: NoteListItem) => {
    if (pinningId === note.id || deletingId === note.id) return
    const nextPinned = !note.is_pinned
    const snapshot = notes

    setPinningId(note.id)
    setNotes((current) =>
      sortPinnedFirst(
        current.map((item) =>
          item.id === note.id
            ? { ...item, is_pinned: nextPinned, updated_at: new Date().toISOString() }
            : item,
        ),
      ),
    )

    try {
      const updated = await apiFetch<NoteItem>(`/notes/${note.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_pinned: nextPinned }),
      })
      setNotes((current) =>
        sortPinnedFirst(
          current.map((item) =>
            item.id === note.id
              ? { ...item, is_pinned: updated.is_pinned, updated_at: updated.updated_at }
              : item,
          ),
        ),
      )
    } catch (currentError) {
      setNotes(snapshot)
      toast.error(currentError instanceof Error ? currentError.message : "Não foi possível atualizar fixação.")
    } finally {
      setPinningId(null)
    }
  }

  const deleteNote = async (note: NoteListItem) => {
    if (deletingId === note.id || pinningId === note.id) return
    const confirmed = window.confirm(`Mover a anotação "${note.title}" para a lixeira?`)
    if (!confirmed) return

    const snapshot = notes
    const backupColor = noteColors[note.id] ?? "default"
    setDeletingId(note.id)
    setNotes((current) => current.filter((item) => item.id !== note.id))

    try {
      let snapshotTitle = note.title
      let snapshotContent = note.content_preview
      let snapshotPinned = note.is_pinned

      if (editForm?.id === note.id) {
        snapshotTitle = editForm.title
        snapshotContent = editForm.content
        snapshotPinned = editForm.is_pinned
      } else {
        try {
          const detail = await apiFetch<NoteItem>(`/notes/${note.id}`, {
            method: "GET",
            cache: "no-store",
          })
          snapshotTitle = detail.title
          snapshotContent = detail.content
          snapshotPinned = detail.is_pinned
        } catch {
          // keep preview fallback when details are unavailable
        }
      }

      await apiFetch(`/notes/${note.id}`, { method: "DELETE" })
      appendTrashNoteToStorage({
        trash_id: `${note.id}-${Date.now()}`,
        original_id: note.id,
        title: snapshotTitle,
        content: snapshotContent,
        is_pinned: snapshotPinned,
        color: backupColor,
        deleted_at: new Date().toISOString(),
      })
      setNoteColors((current) => removeNoteColor(current, note.id))
      if (editForm?.id === note.id) setEditForm(null)
      toast.success("Anotação movida para a lixeira.")
    } catch (currentError) {
      setNotes(snapshot)
      toast.error(currentError instanceof Error ? currentError.message : "Não foi possível excluir anotação.")
    } finally {
      setDeletingId(null)
    }
  }

  const onDragStart = (noteId: string, section: NoteSection) => {
    if (!dragEnabled) return
    setDragState({ id: noteId, section })
  }

  const onDragEnd = () => {
    setDragState(null)
    setDragOverId(null)
  }

  const onCardDragOver = (event: React.DragEvent<HTMLElement>, noteId: string) => {
    if (!dragEnabled || !dragState) return
    event.preventDefault()
    if (dragOverId === noteId) return
    setDragOverId(noteId)
  }

  const onCardDrop = (
    event: React.DragEvent<HTMLElement>,
    targetId: string,
    section: NoteSection,
  ) => {
    event.preventDefault()
    if (!dragEnabled || !dragState) return

    const sourceId = dragState.id
    const sourceSection = dragState.section
    setDragState(null)
    setDragOverId(null)

    if (sourceId === targetId || sourceSection !== section) return
    setNotes((current) => reorderInsideSection(current, section, sourceId, targetId))
  }

  const onSectionDragOver = (event: React.DragEvent<HTMLElement>, section: NoteSection) => {
    if (!dragEnabled || !dragState) return
    if (dragState.section !== section) return
    event.preventDefault()
  }

  const renderColorPicker = (
    selectedColor: NoteColorKey,
    onSelect: (color: NoteColorKey) => void,
    disabled = false,
  ) => (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1 text-xs text-muted">
        <Palette className="h-3.5 w-3.5" />
        Cor
      </div>
      {NOTE_COLORS.map((option) => {
        const selected = selectedColor === option.key
        return (
          <button
            key={option.key}
            type="button"
            aria-label={`Cor ${option.label}`}
            title={option.label}
            disabled={disabled}
            onClick={() => onSelect(option.key)}
            className={`h-6 w-6 rounded-full border transition ${option.dotClassName} ${
              selected ? "border-text ring-2 ring-text/20" : "border-border"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            style={resolveDotStyle(option, isDarkTheme)}
          />
        )
      })}
    </div>
  )

  const renderCard = (note: NoteListItem, section: NoteSection) => {
    const isEditing = editForm?.id === note.id
    const apiColor = parseNoteColorKey(note.color)
    const colorKey = isEditing ? editForm.color : (noteColors[note.id] ?? apiColor ?? "default")
    const colorOption = NOTE_COLORS.find((option) => option.key === colorKey) ?? NOTE_COLORS[0]
    const isDragOver = dragOverId === note.id && dragState?.id !== note.id
    const isBusy = pinningId === note.id || deletingId === note.id || editLoadingId === note.id

    return (
      <Card
        key={note.id}
        draggable={dragEnabled}
        onDragStart={() => onDragStart(note.id, section)}
        onDragEnd={onDragEnd}
        onDragOver={(event) => onCardDragOver(event, note.id)}
        onDrop={(event) => onCardDrop(event, note.id, section)}
        onClick={() => void openEdit(note.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            void openEdit(note.id)
          }
        }}
        role="button"
        tabIndex={0}
        className={`${colorOption.cardClassName} ${
          isDragOver || isEditing ? "ring-2 ring-[color:var(--brand-blue)]/40" : ""
        } group cursor-pointer transition`}
        style={resolveCardStyle(colorOption, isDarkTheme)}
      >
        <CardContent className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-text">{note.title}</h2>
            {note.is_pinned ? (
              <Badge variant="secondary" className="bg-[rgba(79,107,255,0.14)] text-[color:var(--brand-blue)]">
                <Pin className="h-3.5 w-3.5" />
                <span>Fixada</span>
              </Badge>
            ) : null}
          </div>

          <p className="whitespace-pre-line text-small leading-snug text-text/90">{note.content_preview}</p>

          <div className="flex items-center justify-between border-t border-border/70 pt-2 md:opacity-0 md:transition-opacity md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-focus-within:opacity-100 md:group-focus-within:pointer-events-auto">
            <span className="text-[11px] text-muted">{formatUpdatedAt(note.updated_at)}</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={(event) => {
                  event.stopPropagation()
                  void togglePin(note)
                }}
                className="px-2"
              >
                {note.is_pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={(event) => {
                  event.stopPropagation()
                  void deleteNote(note)
                }}
                className="px-2 text-[color:var(--danger-color)] hover:text-[color:var(--danger-color)]"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 text-[11px] text-muted md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <GripVertical className="h-3.5 w-3.5" />
            {dragEnabled ? "Arraste para organizar" : "Limpe a busca para arrastar"}
          </div>
        </CardContent>
      </Card>
    )
  }

  const renderSection = (title: string, items: NoteListItem[], section: NoteSection) => (
    <section className="space-y-3">
      <h2 className="text-small font-semibold uppercase tracking-[0.08em] text-muted">{title}</h2>

      <div className={cardsLayoutClass} onDragOver={(event) => onSectionDragOver(event, section)}>
        {items.length ? (
          items.map((note) => renderCard(note, section))
        ) : (
          <Card className="border-dashed">
            <CardContent className="p-5 text-small text-muted">
              {section === "pinned"
                ? "Nenhuma anotação fixada."
                : "Nenhuma anotação nesta seção."}
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  )

  const composerColorOption = NOTE_COLORS.find((option) => option.key === form.color) ?? NOTE_COLORS[0]
  const editColorOption =
    NOTE_COLORS.find((option) => option.key === (editForm?.color ?? "default")) ?? NOTE_COLORS[0]

  return (
    <main className="page-transition w-full space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <section className="w-full">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Buscar por título ou conteúdo"
            className="rounded-lg border-border/80 bg-surface pl-9 shadow-sm"
          />
        </div>
      </section>

      <section ref={composerRef} className="mx-auto w-full max-w-[560px]">
        {!composerOpen ? (
          <button
            type="button"
            onClick={() => {
              setComposerOpen(true)
              setFormError(null)
            }}
            className="flex h-11 w-full items-center justify-between gap-3 rounded-lg border border-border/80 bg-surface px-4 text-left shadow-sm transition hover:shadow"
          >
            <span className="text-base text-muted">Criar uma nota...</span>
            <span className="inline-flex items-center gap-3 text-muted">
              <CheckSquare className="h-4 w-4" />
              <Palette className="h-4 w-4" />
              <ImageIcon className="h-4 w-4" />
            </span>
          </button>
        ) : (
          <form
            className={`space-y-2 rounded-lg p-3 shadow-sm ${composerColorOption.cardClassName}`}
            style={resolveCardStyle(composerColorOption, isDarkTheme)}
            onSubmit={handleCreateSubmit}
          >
            <Input
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({ ...current, title: event.target.value }))
              }
              maxLength={120}
              placeholder="Título"
              disabled={creating}
              className="h-10 border-0 bg-transparent px-2 text-[20px] shadow-none focus-visible:ring-0"
            />
            <Textarea
              value={form.content}
              onChange={(event) =>
                setForm((current) => ({ ...current, content: event.target.value }))
              }
              maxLength={20000}
              className="min-h-[150px] resize-none border-0 bg-transparent px-2 shadow-none focus-visible:ring-0"
              placeholder="Criar uma nota..."
              disabled={creating}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  aria-label={form.is_pinned ? "Desfixar nota" : "Fixar nota"}
                  title={form.is_pinned ? "Desfixar nota" : "Fixar nota"}
                  onClick={() =>
                    setForm((current) => ({ ...current, is_pinned: !current.is_pinned }))
                  }
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition ${
                    form.is_pinned
                      ? "border-[color:var(--brand-blue)] bg-[rgba(79,107,255,0.12)] text-[color:var(--brand-blue)]"
                      : "border-border text-muted hover:text-text"
                  }`}
                  disabled={creating}
                >
                  <Pin className="h-4 w-4" />
                </button>
                {renderColorPicker(
                  form.color,
                  (color) => setForm((current) => ({ ...current, color })),
                  creating,
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={creating}
                  onClick={() => {
                    void saveComposerDraft(form, {
                      closeOnSuccess: true,
                      closeOnEmpty: true,
                      showEmptyError: false,
                    })
                  }}
                >
                  Fechar
                </Button>
              </div>
            </div>

            {formError ? (
              <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[rgba(153,27,27,1)]">
                {formError}
              </div>
            ) : null}
          </form>
        )}
      </section>

      {loading ? (
        <div className={cardsLayoutClass}>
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

      {!loading && error ? (
        <Card>
          <CardContent className="space-y-3 p-5">
            <p className="text-small text-[rgba(153,27,27,1)]">{error}</p>
            <Button type="button" variant="outline" onClick={() => void loadNotes()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {!loading && !error && filteredNotes.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 p-8 text-center">
            <NotebookPen className="mx-auto h-8 w-8 text-muted" />
            <h2 className="text-h6 text-text">
              {normalizeText(searchTerm) ? "Nenhuma anotação encontrada." : "Você ainda não criou anotações."}
            </h2>
            <p className="text-small text-muted">
              {normalizeText(searchTerm)
                ? "Ajuste a busca para encontrar outras anotações."
                : "Use o compositor acima para criar sua primeira anotação."}
            </p>
            {!normalizeText(searchTerm) ? (
              <Button
                type="button"
                onClick={() => {
                  setComposerOpen(true)
                  setFormError(null)
                }}
              >
                <Plus className="h-4 w-4" />
                Nova nota
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {!loading && !error && filteredNotes.length > 0 ? (
        <section className="mx-auto w-full max-w-[1180px] space-y-5">
          {renderSection("Fixadas", pinnedNotes, "pinned")}
          {renderSection("Outras", normalNotes, "others")}
        </section>
      ) : null}

      <Link
        href="/anotacoes/lixeira"
        aria-label="Abrir lixeira"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-5 z-[1190] inline-flex h-14 w-14 items-center justify-center rounded-full border border-border/80 bg-surface text-text shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl md:bottom-6 md:right-6"
      >
        <Trash2 className="h-5 w-5" />
      </Link>

      {editForm && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-[12000]"
              role="dialog"
              aria-modal="true"
              aria-label="Editar anotação"
            >
              <div className="absolute inset-0 bg-black/45" />
              <div className="relative flex min-h-full items-center justify-center p-4">
                <div ref={editRef} className="w-full max-w-[760px]">
                  <Card
                    className={`${editColorOption.cardClassName} shadow-2xl`}
                    style={resolveCardStyle(editColorOption, isDarkTheme)}
                  >
                    <CardContent className="space-y-3 p-4 sm:p-5">
                      <form className="space-y-3" onSubmit={handleEditSubmit}>
                        <Input
                          value={editForm.title}
                          onChange={(event) =>
                            setEditForm((current) =>
                              current ? { ...current, title: event.target.value } : current,
                            )
                          }
                          autoFocus
                          maxLength={120}
                          placeholder="Título"
                          disabled={savingEdit}
                          className="border-0 bg-transparent px-3 py-2 text-[30px] font-medium shadow-none focus-visible:ring-0"
                        />
                        <Textarea
                          value={editForm.content}
                          onChange={(event) =>
                            setEditForm((current) =>
                              current ? { ...current, content: event.target.value } : current,
                            )
                          }
                          maxLength={20000}
                          className="min-h-[300px] resize-none border-0 bg-transparent px-3 py-2 shadow-none focus-visible:ring-0"
                          placeholder="Criar uma nota..."
                          disabled={savingEdit}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-2 text-small">
                              <Checkbox
                                checked={editForm.is_pinned}
                                onChange={(event) =>
                                  setEditForm((current) =>
                                    current ? { ...current, is_pinned: event.target.checked } : current,
                                  )
                                }
                                disabled={savingEdit}
                              />
                              Fixar
                            </label>
                            {renderColorPicker(
                              editForm.color,
                              (color) => {
                                setEditForm((current) => (current ? { ...current, color } : current))
                                setNoteColors((current) => applyNoteColor(current, editForm.id, color))
                              },
                              savingEdit,
                            )}
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            disabled={savingEdit}
                            onClick={() => {
                              void saveEditDraft(editForm, {
                                closeOnSuccess: true,
                                showEmptyError: false,
                              })
                            }}
                          >
                            Fechar
                          </Button>
                        </div>

                        {editError ? (
                          <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[rgba(153,27,27,1)]">
                            {editError}
                          </div>
                        ) : null}
                      </form>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </main>
  )
}

