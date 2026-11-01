"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from "react"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { uploadAdminImage } from "@/lib/uploads"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { CheckCircle2, Loader2, Lock, Pencil, Search, Trash2, UploadCloud } from "lucide-react"

const QUESTION_PAGE_SIZE = 10
const CONTESTS_PAGE_SIZE = 12
const SUBJECT_TABLE_LIMIT = 12

type QuestionType = "MCQ" | "TF"

const MCQ_LABELS_4 = ["A", "B", "C", "D"] as const
const MCQ_LABELS_5 = ["A", "B", "C", "D", "E"] as const
const TF_LABELS = ["V", "F"] as const

type ContestItem = {
  id: string
  title: string
  exam_board?: { id: string; name: string } | null
}

type ContestListResponse = {
  data?: ContestItem[]
}

type CatalogSubject = {
  id: string
  name: string
  slug: string
  career_id: string | null
}

type CatalogsResponse = {
  subjects?: CatalogSubject[]
}

type AdminQuestionListItem = {
  id: string
  external_id: string | null
  type: QuestionType | string
  text: string
  image_url: string | null
  difficulty: "easy" | "medium" | "hard" | string
  status: "draft" | "approved" | "rejected" | "inactive" | string
  is_ai_generated: boolean
  created_at: string
}

type AdminQuestionListResponse = {
  items?: AdminQuestionListItem[]
  page?: number
  page_size?: number
  total?: number
}

type UnlinkQuestionContestResponse = {
  question_id: string
  contest_id: string
  deleted: boolean
}

type AdminQuestionOption = {
  id?: string
  label: string
  text: string | null
  image_url: string | null
  is_correct: boolean
}

type QuestionTags = {
  career_ids?: string[]
  subject_ids?: string[]
  topic_ids?: string[]
  exam_board_ids?: string[]
  org_ids?: string[]
  contest_ids?: string[]
}

type AdminQuestionDetailResponse = {
  id: string
  external_id: string | null
  type: QuestionType | string
  text: string
  image_url: string | null
  explanation: string | null
  explanation_image_url: string | null
  difficulty: "easy" | "medium" | "hard" | string
  status: "draft" | "approved" | "rejected" | "inactive" | string
  is_ai_generated: boolean
  options: AdminQuestionOption[]
  tags?: QuestionTags
}

type EditorOption = {
  id?: string
  label: string
  text: string
  image_url: string
  is_correct: boolean
}

type EditorForm = {
  id: string
  external_id: string
  type: QuestionType
  subject_id: string
  text: string
  image_url: string
  explanation: string
  explanation_image_url: string
  difficulty: "easy" | "medium" | "hard"
  status: "draft" | "approved" | "rejected" | "inactive" | string
  is_ai_generated: boolean
  options: EditorOption[]
}

const statusLabel: Record<string, string> = {
  draft: "Draft",
  approved: "Aprovada",
  rejected: "Rejeitada",
  inactive: "Inativa",
}

const difficultyLabel: Record<string, string> = {
  easy: "Facil",
  medium: "Media",
  hard: "Dificil",
}

const normalizeDifficulty = (value: string): "easy" | "medium" | "hard" => {
  if (value === "easy") return "easy"
  if (value === "hard") return "hard"
  return "medium"
}

const normalizeQuestionType = (value: string): QuestionType => {
  return value.trim().toUpperCase() === "TF" ? "TF" : "MCQ"
}

const normalizeOptionLabel = (value: string): string => value.trim().toUpperCase()

const normalizeSearch = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

const IMAGE_MIME_EXTENSION_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/gif": "gif",
  "image/svg+xml": "svg",
}

const withClipboardFileName = (file: File) => {
  if (file.name?.trim()) return file
  const extension = file.type ? IMAGE_MIME_EXTENSION_MAP[file.type.toLowerCase()] ?? "" : ""
  const suffix = extension ? `.${extension}` : ""
  return new File([file], `clipboard-${Date.now()}${suffix}`, {
    type: file.type || "image/png",
    lastModified: Date.now(),
  })
}

const getClipboardImageFile = (event: ClipboardEvent<HTMLElement>) => {
  const items = event.clipboardData?.items
  if (items?.length) {
    for (const item of Array.from(items)) {
      if (item.kind !== "file" || !item.type.startsWith("image/")) continue
      const file = item.getAsFile()
      if (!file) continue
      return withClipboardFileName(file)
    }
  }

  const files = event.clipboardData?.files
  if (files?.length) {
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue
      return withClipboardFileName(file)
    }
  }
  return null
}

const hasExactLabels = (labels: string[], expected: readonly string[]): boolean => {
  if (labels.length !== expected.length) return false
  const normalized = labels.map(normalizeOptionLabel)
  const uniqueLabels = new Set(normalized)
  if (uniqueLabels.size !== expected.length) return false
  return expected.every((label) => uniqueLabels.has(label))
}

const resolveTargetLabels = (nextType: QuestionType, sourceOptions: EditorOption[]): string[] => {
  if (nextType === "TF") return [...TF_LABELS]
  const sourceLabels = sourceOptions.map((option) => normalizeOptionLabel(option.label))
  return hasExactLabels(sourceLabels, MCQ_LABELS_5) ? [...MCQ_LABELS_5] : [...MCQ_LABELS_4]
}

const remapOptionsToType = (sourceOptions: EditorOption[], nextType: QuestionType): EditorOption[] => {
  const normalizedSourceOptions = sourceOptions.map((option) => ({
    ...option,
    label: normalizeOptionLabel(option.label),
  }))
  const targetLabels = resolveTargetLabels(nextType, normalizedSourceOptions)
  const currentCorrectIndex = normalizedSourceOptions.findIndex((option) => option.is_correct)
  const nextCorrectIndex = currentCorrectIndex >= 0 ? Math.min(currentCorrectIndex, targetLabels.length - 1) : 0

  return targetLabels.map((label, index) => {
    const source = normalizedSourceOptions[index]
    return {
      id: source?.id,
      label,
      text: source?.text ?? "",
      image_url: source?.image_url ?? "",
      is_correct: index === nextCorrectIndex,
    }
  })
}

const useDebouncedValue = (value: string, delayMs = 350) => {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

const resolveErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error) return error.message || fallback
  return fallback
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "-"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const toEditorForm = (detail: AdminQuestionDetailResponse): EditorForm => {
  const options = (Array.isArray(detail.options) ? detail.options : []).map((option) => ({
    id: option.id,
    label: normalizeOptionLabel(option.label),
    text: option.text ?? "",
    image_url: option.image_url ?? "",
    is_correct: Boolean(option.is_correct),
  }))

  if (!options.some((option) => option.is_correct) && options.length) {
    options[0].is_correct = true
  }

  const subjectId = Array.isArray(detail.tags?.subject_ids)
    ? (detail.tags?.subject_ids.find((value) => typeof value === "string" && value.trim().length > 0) ?? "")
    : ""

  return {
    id: detail.id,
    external_id: detail.external_id ?? "",
    type: normalizeQuestionType(detail.type),
    subject_id: subjectId,
    text: detail.text ?? "",
    image_url: detail.image_url ?? "",
    explanation: detail.explanation ?? "",
    explanation_image_url: detail.explanation_image_url ?? "",
    difficulty: normalizeDifficulty(detail.difficulty),
    status: detail.status,
    is_ai_generated: Boolean(detail.is_ai_generated),
    options,
  }
}

export function QuestionsEditorPage() {
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "approved" | "rejected" | "inactive">("all")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<AdminQuestionListItem[]>([])
  const [total, setTotal] = useState(0)
  const [isListLoading, setIsListLoading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [listSuccess, setListSuccess] = useState<string | null>(null)
  const [unlinkingQuestionId, setUnlinkingQuestionId] = useState<string | null>(null)

  const [contestSearch, setContestSearch] = useState("")
  const [contests, setContests] = useState<ContestItem[]>([])
  const [selectedContest, setSelectedContest] = useState<ContestItem | null>(null)
  const [isContestsLoading, setIsContestsLoading] = useState(false)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [catalogSubjects, setCatalogSubjects] = useState<CatalogSubject[]>([])
  const [isCatalogSubjectsLoading, setIsCatalogSubjectsLoading] = useState(false)
  const [catalogSubjectsError, setCatalogSubjectsError] = useState<string | null>(null)

  const listRequestRef = useRef(0)

  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [isEditorLoading, setIsEditorLoading] = useState(false)
  const [isEditorSaving, setIsEditorSaving] = useState(false)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
  const [editorForm, setEditorForm] = useState<EditorForm | null>(null)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [editorSaveError, setEditorSaveError] = useState<string | null>(null)
  const [editorSaveSuccess, setEditorSaveSuccess] = useState<string | null>(null)
  const [editorSubjectSearch, setEditorSubjectSearch] = useState("")
  const [hasEditorSubjectChange, setHasEditorSubjectChange] = useState(false)

  const questionImageInputRef = useRef<HTMLInputElement | null>(null)
  const explanationImageInputRef = useRef<HTMLInputElement | null>(null)
  const optionImageInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const [questionImageUploading, setQuestionImageUploading] = useState(false)
  const [questionImageError, setQuestionImageError] = useState<string | null>(null)
  const [explanationImageUploading, setExplanationImageUploading] = useState(false)
  const [explanationImageError, setExplanationImageError] = useState<string | null>(null)
  const [optionImageUploading, setOptionImageUploading] = useState<Record<string, boolean>>({})
  const [optionImageErrors, setOptionImageErrors] = useState<Record<string, string | null>>({})

  const [refreshToken, setRefreshToken] = useState(0)

  const debouncedQuery = useDebouncedValue(query)
  const debouncedContestSearch = useDebouncedValue(contestSearch)

  const canUse = isHydrated && token && roleId === 5

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(total / QUESTION_PAGE_SIZE))
  }, [total])

  const isAnyOptionImageUploading = useMemo(() => {
    return Object.values(optionImageUploading).some(Boolean)
  }, [optionImageUploading])

  const selectedEditorSubject = useMemo(() => {
    const subjectId = editorForm?.subject_id.trim()
    if (!subjectId) return null
    return catalogSubjects.find((subject) => subject.id === subjectId) ?? null
  }, [catalogSubjects, editorForm?.subject_id])

  const filteredEditorSubjects = useMemo(() => {
    const query = normalizeSearch(editorSubjectSearch)
    if (!query) return []

    return catalogSubjects
      .filter((subject) => {
        if (normalizeSearch(subject.id).includes(query)) return true
        if (normalizeSearch(subject.name).includes(query)) return true
        return normalizeSearch(subject.slug).includes(query)
      })
      .slice(0, SUBJECT_TABLE_LIMIT)
  }, [catalogSubjects, editorSubjectSearch])

  useEffect(() => {
    setIsHydrated(true)
    const session = getStoredSession()
    const sessionToken = isSessionValid(session) ? session?.accessToken ?? null : null
    setToken(sessionToken)
    setRoleId(sessionToken ? getJwtRoleId(sessionToken) : null)
  }, [])

  useEffect(() => {
    setPage(1)
    setListSuccess(null)
  }, [debouncedQuery, selectedContest?.id, statusFilter])

  useEffect(() => {
    if (page <= totalPages) return
    setPage(totalPages)
  }, [page, totalPages])

  const loadCatalogSubjects = useCallback(async () => {
    if (!canUse) return

    setIsCatalogSubjectsLoading(true)
    setCatalogSubjectsError(null)
    try {
      const response = await apiFetch<CatalogsResponse>("/admin/catalogs")
      setCatalogSubjects(Array.isArray(response.subjects) ? response.subjects : [])
    } catch (error) {
      setCatalogSubjectsError(resolveErrorMessage(error, "Falha ao carregar materias."))
      setCatalogSubjects([])
    } finally {
      setIsCatalogSubjectsLoading(false)
    }
  }, [canUse])

  useEffect(() => {
    void loadCatalogSubjects()
  }, [loadCatalogSubjects])

  const loadContests = useCallback(async () => {
    if (!canUse) return

    setIsContestsLoading(true)
    setContestsError(null)
    try {
      const params = new URLSearchParams()
      params.set("page", "1")
      params.set("page_size", String(CONTESTS_PAGE_SIZE))
      if (debouncedContestSearch.trim()) {
        params.set("q", debouncedContestSearch.trim())
      }
      const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
      setContests(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      setContestsError(resolveErrorMessage(error, "Falha ao carregar concursos."))
    } finally {
      setIsContestsLoading(false)
    }
  }, [canUse, debouncedContestSearch])

  useEffect(() => {
    void loadContests()
  }, [loadContests])

  const loadList = useCallback(async () => {
    if (!canUse) return

    const requestId = listRequestRef.current + 1
    listRequestRef.current = requestId

    setIsListLoading(true)
    setListError(null)

    const runIfCurrent = (callback: () => void) => {
      if (listRequestRef.current !== requestId) return
      callback()
    }

    const baseParams = new URLSearchParams()
    if (debouncedQuery.trim()) {
      baseParams.set("q", debouncedQuery.trim())
    }
    if (statusFilter !== "all") {
      baseParams.set("status", statusFilter)
    }
    if (selectedContest?.id) {
      baseParams.set("contest_id", selectedContest.id)
    }

    try {
      const params = new URLSearchParams(baseParams.toString())
      params.set("page", String(page))
      params.set("page_size", String(QUESTION_PAGE_SIZE))
      const response = await apiFetch<AdminQuestionListResponse>(`/admin/questions?${params.toString()}`)
      runIfCurrent(() => {
        setItems(Array.isArray(response.items) ? response.items : [])
        setTotal(Number.isFinite(response.total) ? Number(response.total) : 0)
      })
    } catch (error) {
      runIfCurrent(() => {
        setListError(resolveErrorMessage(error, "Falha ao carregar questoes."))
        setItems([])
        setTotal(0)
      })
    } finally {
      runIfCurrent(() => {
        setIsListLoading(false)
      })
    }
  }, [
    canUse,
    debouncedQuery,
    page,
    selectedContest?.id,
    statusFilter,
  ])

  useEffect(() => {
    void loadList()
  }, [loadList, refreshToken])

  const resetEditorState = useCallback(() => {
    setEditingQuestionId(null)
    setEditorForm(null)
    setEditorError(null)
    setEditorSaveError(null)
    setEditorSubjectSearch("")
    setHasEditorSubjectChange(false)
    setQuestionImageUploading(false)
    setQuestionImageError(null)
    setExplanationImageUploading(false)
    setExplanationImageError(null)
    setOptionImageUploading({})
    setOptionImageErrors({})
    if (questionImageInputRef.current) {
      questionImageInputRef.current.value = ""
    }
    if (explanationImageInputRef.current) {
      explanationImageInputRef.current.value = ""
    }
    Object.values(optionImageInputRefs.current).forEach((input) => {
      if (input) input.value = ""
    })
  }, [])

  const handleOpenEditor = useCallback(async (questionId: string) => {
    setIsEditorOpen(true)
    setIsEditorLoading(true)
    setEditingQuestionId(questionId)
    setEditorError(null)
    setEditorSaveError(null)
    setEditorSaveSuccess(null)
    setQuestionImageUploading(false)
    setExplanationImageUploading(false)
    setQuestionImageError(null)
    setExplanationImageError(null)

    try {
      const detail = await apiFetch<AdminQuestionDetailResponse>(`/admin/questions/${questionId}`)
      const form = toEditorForm(detail)
      setEditorForm(form)
      setEditorSubjectSearch(form.subject_id)
      setHasEditorSubjectChange(false)
      setOptionImageUploading(
        form.options.reduce<Record<string, boolean>>((acc, option) => {
          acc[option.label] = false
          return acc
        }, {}),
      )
      setOptionImageErrors(
        form.options.reduce<Record<string, string | null>>((acc, option) => {
          acc[option.label] = null
          return acc
        }, {}),
      )
    } catch (error) {
      setEditorError(resolveErrorMessage(error, "Falha ao carregar detalhes da questao."))
      setEditorForm(null)
    } finally {
      setIsEditorLoading(false)
    }
  }, [])

  const uploadQuestionImageFile = useCallback(async (file: File) => {
    setQuestionImageError(null)
    setQuestionImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "questions")
      setEditorForm((current) => (current ? { ...current, image_url: result.full.url } : current))
    } catch (error) {
      setQuestionImageError(resolveErrorMessage(error, "Falha ao enviar imagem da questao."))
    } finally {
      setQuestionImageUploading(false)
    }
  }, [])

  const uploadExplanationImageFile = useCallback(async (file: File) => {
    setExplanationImageError(null)
    setExplanationImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "questions/explanations")
      setEditorForm((current) => (current ? { ...current, explanation_image_url: result.full.url } : current))
    } catch (error) {
      setExplanationImageError(resolveErrorMessage(error, "Falha ao enviar imagem da explicacao."))
    } finally {
      setExplanationImageUploading(false)
    }
  }, [])

  const handleQuestionImageChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) return

      await uploadQuestionImageFile(file)
      if (event.target) event.target.value = ""
    },
    [uploadQuestionImageFile],
  )

  const handleExplanationImageChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (!file) return

      await uploadExplanationImageFile(file)
      if (event.target) event.target.value = ""
    },
    [uploadExplanationImageFile],
  )

  const handleExplanationPaste = useCallback(
    async (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (isEditorSaving || explanationImageUploading) return
      const file = getClipboardImageFile(event)
      if (!file) return
      event.preventDefault()
      await uploadExplanationImageFile(file)
    },
    [explanationImageUploading, isEditorSaving, uploadExplanationImageFile],
  )

  const handleClearQuestionImage = useCallback(() => {
    setEditorForm((current) => (current ? { ...current, image_url: "" } : current))
    setQuestionImageError(null)
    if (questionImageInputRef.current) {
      questionImageInputRef.current.value = ""
    }
  }, [])

  const handleClearExplanationImage = useCallback(() => {
    setEditorForm((current) => (current ? { ...current, explanation_image_url: "" } : current))
    setExplanationImageError(null)
    if (explanationImageInputRef.current) {
      explanationImageInputRef.current.value = ""
    }
  }, [])

  const handleOptionImageChange = useCallback(async (label: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setOptionImageErrors((current) => ({ ...current, [label]: null }))
    setOptionImageUploading((current) => ({ ...current, [label]: true }))

    try {
      const result = await uploadAdminImage(file, "questions/options")
      setEditorForm((current) => {
        if (!current) return current
        const nextOptions = current.options.map((option) =>
          option.label === label ? { ...option, image_url: result.full.url } : option,
        )
        return { ...current, options: nextOptions }
      })
    } catch (error) {
      setOptionImageErrors((current) => ({
        ...current,
        [label]: resolveErrorMessage(error, `Falha ao enviar imagem da alternativa ${label}.`),
      }))
    } finally {
      setOptionImageUploading((current) => ({ ...current, [label]: false }))
      if (event.target) event.target.value = ""
    }
  }, [])

  const handleClearOptionImage = useCallback((label: string) => {
    setEditorForm((current) => {
      if (!current) return current
      const nextOptions = current.options.map((option) =>
        option.label === label ? { ...option, image_url: "" } : option,
      )
      return { ...current, options: nextOptions }
    })
    setOptionImageErrors((current) => ({ ...current, [label]: null }))
    const input = optionImageInputRefs.current[label]
    if (input) {
      input.value = ""
    }
  }, [])

  const handleTypeChange = useCallback((value: string) => {
    const nextType = normalizeQuestionType(value)
    setEditorForm((current) => {
      if (!current || current.type === nextType) return current
      return {
        ...current,
        type: nextType,
        options: remapOptionsToType(current.options, nextType),
      }
    })
    setEditorSaveError(null)
    setOptionImageUploading({})
    setOptionImageErrors({})
  }, [])

  const handleSelectEditorSubject = useCallback((subjectId: string) => {
    setEditorForm((current) => (current ? { ...current, subject_id: subjectId } : current))
    setHasEditorSubjectChange(true)
    setEditorSaveError(null)
  }, [])

  const handleClearEditorSubject = useCallback(() => {
    setEditorForm((current) => (current ? { ...current, subject_id: "" } : current))
    setHasEditorSubjectChange(true)
    setEditorSaveError(null)
  }, [])

  const handleSaveEditor = useCallback(async () => {
    if (!editorForm || !editingQuestionId) return

    setEditorSaveError(null)
    setEditorSaveSuccess(null)

    const normalizedText = editorForm.text.trim()
    if (!normalizedText) {
      setEditorSaveError("Informe o enunciado da questao.")
      return
    }

    const optionLabels = editorForm.options.map((option) => normalizeOptionLabel(option.label))
    if (editorForm.type === "MCQ") {
      const isMcq4 = hasExactLabels(optionLabels, MCQ_LABELS_4)
      const isMcq5 = hasExactLabels(optionLabels, MCQ_LABELS_5)
      if (!isMcq4 && !isMcq5) {
        setEditorSaveError("Questoes MCQ devem usar alternativas A-D ou A-E.")
        return
      }
    } else if (!hasExactLabels(optionLabels, TF_LABELS)) {
      setEditorSaveError("Questoes TF devem usar alternativas V/F.")
      return
    }

    for (const option of editorForm.options) {
      if (!option.text.trim() && !option.image_url.trim()) {
        setEditorSaveError(`Informe texto ou imagem na alternativa ${option.label}.`)
        return
      }
    }

    const correctCount = editorForm.options.filter((option) => option.is_correct).length
    if (correctCount !== 1) {
      setEditorSaveError("Defina exatamente uma alternativa correta.")
      return
    }

    if (questionImageUploading || explanationImageUploading || isAnyOptionImageUploading) {
      setEditorSaveError("Aguarde o envio das imagens antes de salvar.")
      return
    }

    const payload: {
      type: QuestionType
      external_id?: string
      text: string
      image_url: string | null
      explanation?: string
      explanation_image_url?: string | null
      difficulty: "easy" | "medium" | "hard"
      is_ai_generated: boolean
      options: Array<{ label: string; text?: string; image_url?: string; is_correct: boolean }>
      tags?: { subject_ids: string[] }
    } = {
      type: editorForm.type,
      text: normalizedText,
      image_url: editorForm.image_url.trim() ? editorForm.image_url.trim() : null,
      difficulty: editorForm.difficulty,
      is_ai_generated: editorForm.is_ai_generated,
      options: editorForm.options.map((option) => {
        const optionText = option.text.trim()
        const optionImageUrl = option.image_url.trim()
        return {
          label: normalizeOptionLabel(option.label),
          ...(optionText ? { text: optionText } : {}),
          ...(optionImageUrl ? { image_url: optionImageUrl } : {}),
          is_correct: option.is_correct,
        }
      }),
    }

    const normalizedExternalId = editorForm.external_id.trim()
    if (normalizedExternalId) {
      payload.external_id = normalizedExternalId
    }

    const normalizedExplanation = editorForm.explanation.trim()
    if (normalizedExplanation) {
      payload.explanation = normalizedExplanation
    }
    payload.explanation_image_url = editorForm.explanation_image_url.trim()
      ? editorForm.explanation_image_url.trim()
      : null

    if (hasEditorSubjectChange) {
      const normalizedSubjectId = editorForm.subject_id.trim()
      payload.tags = { subject_ids: normalizedSubjectId ? [normalizedSubjectId] : [] }
    }

    setIsEditorSaving(true)
    try {
      await apiFetch(`/admin/questions/${editingQuestionId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      })

      setEditorSaveSuccess("Questao atualizada com sucesso.")
      setRefreshToken((current) => current + 1)
      setIsEditorOpen(false)
    } catch (error) {
      setEditorSaveError(resolveErrorMessage(error, "Falha ao salvar questao."))
    } finally {
      setIsEditorSaving(false)
    }
  }, [
    editingQuestionId,
    editorForm,
    hasEditorSubjectChange,
    isAnyOptionImageUploading,
    explanationImageUploading,
    questionImageUploading,
  ])

  const handleRefresh = () => {
    setListError(null)
    setListSuccess(null)
    setRefreshToken((current) => current + 1)
  }

  const handleClearContestFilter = () => {
    setListError(null)
    setListSuccess(null)
    setSelectedContest(null)
  }

  const handleUnlinkFromContest = useCallback(
    async (item: AdminQuestionListItem) => {
      if (!selectedContest) return

      const confirmed = window.confirm(
        `Remover esta questao do concurso \"${selectedContest.title}\"?\n\nA questao continuara no banco e apenas o vinculo com este concurso sera removido.`,
      )
      if (!confirmed) return

      setListError(null)
      setListSuccess(null)
      setUnlinkingQuestionId(item.id)

      try {
        await apiFetch<UnlinkQuestionContestResponse>(
          `/admin/questions/${encodeURIComponent(item.id)}/contests/${encodeURIComponent(selectedContest.id)}`,
          { method: "DELETE" },
        )

        setListSuccess("Questao removida do concurso com sucesso.")
        setItems((current) => current.filter((entry) => entry.id !== item.id))
        setTotal((current) => Math.max(0, current - 1))
        setRefreshToken((current) => current + 1)
      } catch (error) {
        setListError(resolveErrorMessage(error, "Falha ao remover questao do concurso."))
      } finally {
        setUnlinkingQuestionId(null)
      }
    },
    [selectedContest],
  )

  const startItem = total === 0 ? 0 : (page - 1) * QUESTION_PAGE_SIZE + 1
  const endItem = total === 0 ? 0 : Math.min(total, page * QUESTION_PAGE_SIZE)

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="text-small text-muted">
            Edite qualquer questao do sistema com busca, filtro por concurso e paginacao.
          </p>
        </div>

        <div className="space-y-6">
          {!isHydrated ? (
            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6">
                <div className="text-ui font-semibold text-text">Carregando...</div>
              </CardContent>
            </Card>
          ) : !token ? (
            <Card className="overflow-hidden border-0 bg-surface shadow-md">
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
            <Card className="overflow-hidden border-0 bg-surface shadow-md">
              <div className="h-1 bg-brand-gradient" />
              <CardContent className="p-6">
                <div className="flex items-center gap-2 text-ui font-semibold text-text">
                  <Lock className="h-4 w-4 text-brand-blue" />
                  Acesso restrito ao SUPERADM (role_id=5).
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="overflow-hidden border-0 bg-surface shadow-md">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-5 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-h5 text-text">Filtros</h2>
                      <p className="text-small text-muted">Busque por texto e filtre por concurso para listar as questoes.</p>
                    </div>
                    <Button type="button" variant="outline" onClick={handleRefresh} disabled={isListLoading}>
                      {isListLoading ? "Atualizando..." : "Atualizar"}
                    </Button>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label className="text-label font-semibold uppercase tracking-wide text-muted">Buscar questao</Label>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                          <Input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Buscar por enunciado ou external_id"
                            className="h-11 pl-9"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-label font-semibold uppercase tracking-wide text-muted">Status</Label>
                        <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
                          <SelectTrigger className="h-11">
                            <SelectValue placeholder="Todos" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todos</SelectItem>
                            <SelectItem value="draft">Draft</SelectItem>
                            <SelectItem value="approved">Aprovada</SelectItem>
                            <SelectItem value="rejected">Rejeitada</SelectItem>
                            <SelectItem value="inactive">Inativa</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-small">
                        {selectedContest ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-1">
                              <div className="text-micro uppercase tracking-wide text-muted">Concurso selecionado</div>
                              <div className="font-semibold text-text">{selectedContest.title}</div>
                              <div className="text-tiny text-muted">
                                A lixeira da tabela remove apenas o vinculo da questao com este concurso.
                              </div>
                            </div>
                            <Button type="button" variant="outline" size="sm" onClick={handleClearContestFilter}>
                              Limpar filtro
                            </Button>
                          </div>
                        ) : (
                          <span className="text-muted">Nenhum concurso selecionado. A listagem mostra todas as questoes.</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <Label className="text-label font-semibold uppercase tracking-wide text-muted">Filtrar por concurso</Label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                        <Input
                          value={contestSearch}
                          onChange={(event) => setContestSearch(event.target.value)}
                          placeholder="Buscar concurso"
                          className="h-11 pl-9"
                        />
                      </div>

                      <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-[color:var(--ds-surface-2)]">
                        <table className="w-full text-sm">
                          <thead className="text-xs uppercase text-muted">
                            <tr>
                              <th className="px-3 py-2 text-left">Concurso</th>
                              <th className="px-3 py-2 text-left">Banca</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {isContestsLoading ? (
                              <tr>
                                <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                  Carregando concursos...
                                </td>
                              </tr>
                            ) : contests.length ? (
                              contests.map((contest) => {
                                const isSelected = selectedContest?.id === contest.id
                                return (
                                  <tr
                                    key={contest.id}
                                    onClick={() => {
                                      setSelectedContest(contest)
                                    }}
                                    className={`cursor-pointer transition ${
                                      isSelected ? "bg-[rgba(99,102,241,0.10)]" : "hover:bg-[color:var(--ds-surface-3)]"
                                    }`}
                                  >
                                    <td className="px-3 py-2">
                                      <div className="text-ui font-semibold text-text">{contest.title}</div>
                                    </td>
                                    <td className="px-3 py-2 text-small text-muted">{contest.exam_board?.name ?? "Sem banca"}</td>
                                  </tr>
                                )
                              })
                            ) : (
                              <tr>
                                <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                  Nenhum concurso encontrado.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>

                      {contestsError ? (
                        <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-small text-[rgba(185,28,28,1)]">
                          {contestsError}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="overflow-hidden border-0 bg-surface shadow-md">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-4 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-h5 text-text">Lista de questoes</h2>
                      <p className="text-small text-muted">
                        {total > 0
                          ? `Mostrando ${startItem}-${endItem} de ${total} questoes`
                          : "Nenhuma questao encontrada para os filtros selecionados."}
                      </p>
                    </div>
                    <Badge variant="secondary" className="rounded-full">
                      {total} registro(s)
                    </Badge>
                  </div>

                  {listError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-small text-[rgba(185,28,28,1)]">
                      {listError}
                    </div>
                  ) : null}
                  {listSuccess ? (
                    <div className="rounded-md border border-[rgba(34,197,94,0.30)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-small text-[rgba(22,163,74,1)]">
                      {listSuccess}
                    </div>
                  ) : null}

                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full min-w-[860px] text-sm">
                      <thead className="bg-[color:var(--ds-surface-2)] text-xs uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-3 py-2 text-left">Enunciado</th>
                          <th className="px-3 py-2 text-left">Tipo</th>
                          <th className="px-3 py-2 text-left">Dificuldade</th>
                          <th className="px-3 py-2 text-left">Status</th>
                          <th className="px-3 py-2 text-left">Criacao</th>
                          <th className="px-3 py-2 text-right">Acao</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {isListLoading ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-5 text-small text-muted">
                              <div className="inline-flex items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Carregando questoes...
                              </div>
                            </td>
                          </tr>
                        ) : items.length ? (
                          items.map((item) => (
                            <tr key={item.id}>
                              <td className="px-3 py-3">
                                <div className="max-w-[480px] truncate text-ui font-medium text-text" title={item.text}>
                                  {item.text}
                                </div>
                                <div className="mt-1 text-tiny text-muted">ID: {item.id}</div>
                                {item.external_id ? (
                                  <div className="mt-0.5 text-tiny text-muted">External: {item.external_id}</div>
                                ) : null}
                              </td>
                              <td className="px-3 py-3 text-small text-text">{item.type}</td>
                              <td className="px-3 py-3 text-small text-text">
                                {difficultyLabel[item.difficulty] ?? item.difficulty}
                              </td>
                              <td className="px-3 py-3 text-small text-text">{statusLabel[item.status] ?? item.status}</td>
                              <td className="px-3 py-3 text-small text-muted">{formatDateTime(item.created_at)}</td>
                              <td className="px-3 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void handleOpenEditor(item.id)}
                                    disabled={isListLoading || unlinkingQuestionId === item.id}
                                  >
                                    <Pencil className="h-4 w-4" />
                                    Editar
                                  </Button>
                                  {selectedContest ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="text-[rgba(185,28,28,1)] hover:text-[rgba(153,27,27,1)]"
                                      onClick={() => void handleUnlinkFromContest(item)}
                                      disabled={isListLoading || Boolean(unlinkingQuestionId)}
                                      title="Remover questao deste concurso"
                                      aria-label={`Remover questao ${item.id} do concurso ${selectedContest.title}`}
                                    >
                                      {unlinkingQuestionId === item.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-4 w-4" />
                                      )}
                                    </Button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="px-3 py-5 text-small text-muted">
                              Nenhuma questao encontrada.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-small text-muted">Pagina {page} de {totalPages}</div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setPage((current) => Math.max(1, current - 1))}
                        disabled={isListLoading || page <= 1}
                      >
                        Anterior
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                        disabled={isListLoading || page >= totalPages}
                      >
                        Proxima
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {editorSaveSuccess ? (
            <div className="rounded-md border border-[rgba(34,197,94,0.30)] bg-[rgba(34,197,94,0.08)] px-3 py-2 text-small text-[rgba(22,163,74,1)]">
              <div className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {editorSaveSuccess}
              </div>
            </div>
          ) : null}
        </div>
      </main>

      <Sheet
        open={isEditorOpen}
        onOpenChange={(open) => {
          setIsEditorOpen(open)
          if (!open) {
            resetEditorState()
          }
        }}
      >
        <SheetContent side="right" className="w-[min(760px,98vw)] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Editar questao</SheetTitle>
            <SheetDescription>Edite enunciado, materia, imagens, alternativas, resposta correta e justificativa.</SheetDescription>
          </SheetHeader>

          {isEditorLoading ? (
            <div className="px-4 pb-4 text-small text-muted">
              <div className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando questao...
              </div>
            </div>
          ) : editorError ? (
            <div className="px-4 pb-4">
              <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-small text-[rgba(185,28,28,1)]">
                {editorError}
              </div>
            </div>
          ) : editorForm ? (
            <>
              <div className="space-y-3 px-4 pb-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Tipo</Label>
                    <Select
                      value={editorForm.type}
                      onValueChange={handleTypeChange}
                      disabled={isEditorSaving || questionImageUploading || isAnyOptionImageUploading}
                    >
                      <SelectTrigger className="h-10 bg-[color:var(--ds-surface-2)]">
                        <SelectValue placeholder="Tipo da questao" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MCQ">Multipla escolha</SelectItem>
                        <SelectItem value="TF">Verdadeiro/Falso</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Status</Label>
                    <Input value={statusLabel[editorForm.status] ?? editorForm.status} disabled className="bg-[color:var(--ds-surface-2)]" />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>External ID</Label>
                    <Input
                      value={editorForm.external_id}
                      onChange={(event) => setEditorForm((current) => (current ? { ...current, external_id: event.target.value } : current))}
                      placeholder="Opcional"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Dificuldade</Label>
                    <Select
                      value={editorForm.difficulty}
                      onValueChange={(value) =>
                        setEditorForm((current) =>
                          current
                            ? {
                                ...current,
                                difficulty: value === "easy" || value === "hard" ? value : "medium",
                              }
                            : current,
                        )
                      }
                    >
                      <SelectTrigger className="h-10 bg-[color:var(--ds-surface-2)]">
                        <SelectValue placeholder="Dificuldade" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="easy">Facil</SelectItem>
                        <SelectItem value="medium">Media</SelectItem>
                        <SelectItem value="hard">Dificil</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Enunciado</Label>
                  <Textarea
                    rows={6}
                    value={editorForm.text}
                    onChange={(event) => setEditorForm((current) => (current ? { ...current, text: event.target.value } : current))}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Materia</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleClearEditorSubject}
                      disabled={
                        !editorForm.subject_id.trim() ||
                        isEditorSaving ||
                        questionImageUploading ||
                        isAnyOptionImageUploading
                      }
                    >
                      Limpar materia
                    </Button>
                  </div>
                  <Input
                    value={
                      selectedEditorSubject
                        ? `${selectedEditorSubject.name} (${selectedEditorSubject.id})`
                        : editorForm.subject_id.trim()
                    }
                    readOnly
                    placeholder="Nenhuma materia selecionada"
                    className="bg-[color:var(--ds-surface-2)]"
                  />
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <Input
                      value={editorSubjectSearch}
                      onChange={(event) => setEditorSubjectSearch(event.target.value)}
                      placeholder="Buscar materia por ID"
                      className="pl-9"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-[color:var(--ds-surface-2)]">
                    <table className="w-full text-sm">
                      <thead className="text-xs uppercase text-muted">
                        <tr>
                          <th className="px-3 py-2 text-left">ID</th>
                          <th className="px-3 py-2 text-left">Materia</th>
                          <th className="px-3 py-2 text-left">Slug</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {isCatalogSubjectsLoading ? (
                          <tr>
                            <td colSpan={3} className="px-3 py-3 text-small text-muted">
                              Carregando materias...
                            </td>
                          </tr>
                        ) : filteredEditorSubjects.length ? (
                          filteredEditorSubjects.map((subject) => {
                            const isSelected = editorForm.subject_id === subject.id
                            const isDisabled =
                              isEditorSaving ||
                              questionImageUploading ||
                              explanationImageUploading ||
                              isAnyOptionImageUploading
                            return (
                              <tr
                                key={subject.id}
                                onClick={() => {
                                  if (isDisabled) return
                                  handleSelectEditorSubject(subject.id)
                                }}
                                className={`transition ${
                                  isDisabled
                                    ? "cursor-not-allowed opacity-70"
                                    : isSelected
                                      ? "cursor-pointer bg-[rgba(99,102,241,0.10)]"
                                      : "cursor-pointer hover:bg-[color:var(--ds-surface-3)]"
                                }`}
                              >
                                <td className="px-3 py-2 text-xs text-muted">{subject.id}</td>
                                <td className="px-3 py-2 text-small text-text">{subject.name}</td>
                                <td className="px-3 py-2 text-xs text-muted">{subject.slug}</td>
                              </tr>
                            )
                          })
                        ) : editorSubjectSearch.trim() ? (
                          <tr>
                            <td colSpan={3} className="px-3 py-3 text-small text-muted">
                              Nenhuma materia encontrada.
                            </td>
                          </tr>
                        ) : (
                          <tr>
                            <td colSpan={3} className="px-3 py-3 text-small text-muted">
                              Digite o ID da materia para buscar.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {catalogSubjectsError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                      {catalogSubjectsError}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label>Imagem da questao (opcional)</Label>
                  <input
                    ref={questionImageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => void handleQuestionImageChange(event)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => questionImageInputRef.current?.click()}
                      disabled={isEditorSaving || questionImageUploading}
                    >
                      <UploadCloud className="h-4 w-4" />
                      {questionImageUploading ? "Enviando..." : "Enviar imagem"}
                    </Button>
                    {editorForm.image_url.trim() ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="text-muted hover:text-text"
                        onClick={handleClearQuestionImage}
                        disabled={isEditorSaving || questionImageUploading}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remover imagem
                      </Button>
                    ) : null}
                  </div>

                  {questionImageError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                      {questionImageError}
                    </div>
                  ) : null}

                  {editorForm.image_url.trim() ? (
                    <img
                      src={editorForm.image_url.trim()}
                      alt="Imagem da questao"
                      loading="lazy"
                      className="max-h-64 rounded-lg border border-border object-contain"
                    />
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label>Explicacao / justificativa</Label>
                  <Textarea
                    rows={4}
                    value={editorForm.explanation}
                    onPaste={(event) => void handleExplanationPaste(event)}
                    onChange={(event) =>
                      setEditorForm((current) => (current ? { ...current, explanation: event.target.value } : current))
                    }
                  />
                  <input
                    ref={explanationImageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => void handleExplanationImageChange(event)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => explanationImageInputRef.current?.click()}
                      disabled={isEditorSaving || explanationImageUploading}
                    >
                      <UploadCloud className="h-4 w-4" />
                      {explanationImageUploading ? "Enviando..." : "Imagem da explicacao"}
                    </Button>
                    {editorForm.explanation_image_url.trim() ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="text-muted hover:text-text"
                        onClick={handleClearExplanationImage}
                        disabled={isEditorSaving || explanationImageUploading}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remover imagem
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted">Dica: com foco na explicacao, use Ctrl+V para colar imagem.</p>
                  {explanationImageError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                      {explanationImageError}
                    </div>
                  ) : null}
                  {editorForm.explanation_image_url.trim() ? (
                    <img
                      src={editorForm.explanation_image_url.trim()}
                      alt="Imagem da explicacao"
                      loading="lazy"
                      className="max-h-64 rounded-lg border border-border object-contain"
                    />
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label>Resposta correta</Label>
                  <Select
                    value={editorForm.options.find((option) => option.is_correct)?.label ?? editorForm.options[0]?.label ?? ""}
                    onValueChange={(value) =>
                      setEditorForm((current) => {
                        if (!current) return current
                        const nextOptions = current.options.map((option) => ({
                          ...option,
                          is_correct: option.label === value,
                        }))
                        return { ...current, options: nextOptions }
                      })
                    }
                  >
                    <SelectTrigger className="h-10 bg-[color:var(--ds-surface-2)]">
                      <SelectValue placeholder="Resposta correta" />
                    </SelectTrigger>
                    <SelectContent>
                      {editorForm.options.map((option) => (
                        <SelectItem key={option.label} value={option.label}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Alternativas</Label>
                  <div className="space-y-2">
                    {editorForm.options.map((option, index) => (
                      <div key={option.id ?? option.label} className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                        <div className="grid gap-2 sm:grid-cols-[56px_1fr]">
                          <Input value={option.label} disabled className="bg-[color:var(--ds-surface-2)] font-semibold" />
                          <Input
                            value={option.text}
                            placeholder={`Alternativa ${option.label}`}
                            onChange={(event) =>
                              setEditorForm((current) => {
                                if (!current) return current
                                const nextOptions = current.options.map((currentOption, currentIndex) =>
                                  currentIndex === index ? { ...currentOption, text: event.target.value } : currentOption,
                                )
                                return { ...current, options: nextOptions }
                              })
                            }
                          />
                        </div>

                        <input
                          ref={(node) => {
                            optionImageInputRefs.current[option.label] = node
                          }}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(event) => void handleOptionImageChange(option.label, event)}
                        />

                        <div className="flex flex-wrap gap-2 sm:pl-16">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => optionImageInputRefs.current[option.label]?.click()}
                            disabled={isEditorSaving || optionImageUploading[option.label]}
                          >
                            <UploadCloud className="h-4 w-4" />
                            {optionImageUploading[option.label] ? "Enviando..." : `Imagem ${option.label}`}
                          </Button>
                          {option.image_url.trim() ? (
                            <Button
                              type="button"
                              variant="outline"
                              className="text-muted hover:text-text"
                              onClick={() => handleClearOptionImage(option.label)}
                              disabled={isEditorSaving || optionImageUploading[option.label]}
                            >
                              <Trash2 className="h-4 w-4" />
                              Remover
                            </Button>
                          ) : null}
                        </div>

                        {optionImageErrors[option.label] ? (
                          <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                            {optionImageErrors[option.label]}
                          </div>
                        ) : null}

                        {option.image_url.trim() ? (
                          <div className="sm:pl-16">
                            <img
                              src={option.image_url.trim()}
                              alt={`Imagem da alternativa ${option.label}`}
                              loading="lazy"
                              className="max-h-40 rounded-lg border border-border object-contain"
                            />
                          </div>
                        ) : null}

                        <p className="text-xs text-muted sm:pl-16">Preencha texto, imagem ou ambos para a alternativa {option.label}.</p>
                      </div>
                    ))}
                  </div>
                </div>

                {editorSaveError ? (
                  <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-small text-[rgba(185,28,28,1)]">
                    {editorSaveError}
                  </div>
                ) : null}
              </div>

              <SheetFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditorOpen(false)} disabled={isEditorSaving}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSaveEditor()}
                  disabled={
                    isEditorSaving ||
                    questionImageUploading ||
                    explanationImageUploading ||
                    isAnyOptionImageUploading ||
                    !editorForm
                  }
                >
                  {isEditorSaving ? "Salvando..." : "Salvar questao"}
                </Button>
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
