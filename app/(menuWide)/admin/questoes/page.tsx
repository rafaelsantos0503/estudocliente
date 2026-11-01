"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from "react"
import { z } from "zod"
import { env } from "@/lib/env"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { uploadAdminImage } from "@/lib/uploads"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { AlertTriangle, CheckCircle2, Copy, Lock, Search, Trash2, UploadCloud } from "lucide-react"

const SESSION_KEY = "qs_user_session"

const JSON_EXAMPLE = `{
  "meta": {
    "name": "lote-exemplo",
    "version": "1.0",
    "updatedAt": "2026-02-01"
  },
  "questions": [
    {
      "type": "single_choice",
      "subject_external_id": "matematica",
      "board_external_id": "eags",
      "contest_id": "00000000-0000-0000-0000-000000000000",
      "difficulty": "medio",
      "text": "Quanto e 12 dividido por 3?",
      "options": {
        "A": "2",
        "B": "3",
        "C": "4",
        "D": "5",
        "E": "6"
      },
      "correct": "C",
      "is_ai_generated": true,
      "explanation": "12 dividido por 3 e igual a 4."
    },
    {
      "type": "true_false_items",
      "subject_external_id": "matematica",
      "board_external_id": "eags",
      "contest_id": "00000000-0000-0000-0000-000000000000",
      "difficulty": "facil",
      "text": "Julgue a afirmacao abaixo (V/F).",
      "items": {
        "I": "2 e numero primo.",
        "II": "9 e numero primo.",
        "III": "10 e multiplo de 5.",
        "IV": "1 e numero primo.",
        "V": "8 e numero par."
      },
      "options": {
        "V": "Verdadeiro",
        "F": "Falso"
      },
      "correct": "I:V;II:F;III:V;IV:F;V:V",
      "is_ai_generated": true,
      "explanation": "2 e primo, 9 nao e primo, 10 e multiplo de 5, 1 nao e primo, 8 e par."
    }
  ]
}`

type StoredSession = {
  accessToken?: string
  expiresAt?: string
}

type ImportResult = {
  imported: number
  skipped: number
  errors: Array<{ line: number; external_id: string; reason: string }>
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const getStoredSession = (): StoredSession | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(SESSION_KEY)
  const parsed = parseJson<StoredSession | boolean>(raw)
  if (typeof parsed === "object" && parsed) return parsed
  return null
}

const isSessionValid = (session: StoredSession | null) => {
  if (!session?.accessToken) return false
  if (!session.expiresAt) return true
  const expiresAt = Date.parse(session.expiresAt)
  return Number.isFinite(expiresAt) ? expiresAt > Date.now() : true
}

const isValidDifficulty = (value: string) => {
  const normalized = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
  return (
    normalized === "easy" ||
    normalized === "medium" ||
    normalized === "hard" ||
    normalized === "facil" ||
    normalized === "medio" ||
    normalized === "media" ||
    normalized === "dificil" ||
    normalized === "muito dificil" ||
    normalized === "muito-dificil" ||
    normalized === "very hard" ||
    normalized === "very-hard" ||
    normalized === "very_hard"
  )
}

const normalizeLabel = (value: string) => value.trim().toUpperCase()

const parseTrueFalseItems = (items: unknown) => {
  if (!items || typeof items !== "object" || Array.isArray(items)) {
    return { ok: false as const, message: "items deve ser um objeto com enunciados." }
  }
  const entries = Object.entries(items as Record<string, unknown>)
  if (entries.length < 2) {
    return { ok: false as const, message: "items precisa ter no minimo 2 afirmacoes." }
  }
  const labelSet = new Set<string>()
  for (const [rawLabel, rawText] of entries) {
    const label = normalizeLabel(rawLabel)
    const text = typeof rawText === "string" ? rawText.trim() : ""
    if (!label || !text) {
      return { ok: false as const, message: "items deve ter texto valido." }
    }
    if (labelSet.has(label)) {
      return { ok: false as const, message: "items nao pode repetir labels." }
    }
    labelSet.add(label)
  }
  return { ok: true as const, labelSet }
}

const parseTrueFalseCorrect = (value: string, labelSet: Set<string>) => {
  const pairs = value
    .split(";")
    .map((pair) => pair.trim())
    .filter(Boolean)
  if (!pairs.length) {
    return { ok: false as const, message: "correct deve seguir o formato I:F;II:V." }
  }
  const seen = new Set<string>()
  for (const pair of pairs) {
    const [rawLabel, rawValue] = pair.split(":")
    if (!rawLabel || !rawValue) {
      return { ok: false as const, message: "correct deve seguir o formato I:F;II:V." }
    }
    const label = normalizeLabel(rawLabel)
    const answer = rawValue.trim().toUpperCase()
    if (answer !== "V" && answer !== "F") {
      return { ok: false as const, message: "correct deve usar V ou F para cada item." }
    }
    if (!labelSet.has(label)) {
      return { ok: false as const, message: "correct contem item que nao existe em items." }
    }
    if (seen.has(label)) {
      return { ok: false as const, message: "correct nao pode repetir itens." }
    }
    seen.add(label)
  }
  if (seen.size !== labelSet.size) {
    return { ok: false as const, message: "correct deve informar V/F para todos os itens." }
  }
  return { ok: true as const }
}

const importQuestionSchema = z
  .object({
    id: z.string().min(1).optional(),
    type: z.enum(["single_choice", "true_false_items"]),
    is_ai_generated: z.boolean().optional(),
    board: z.string().min(1).optional(),
    board_external_id: z.string().min(1).optional(),
    board_id: z.string().uuid().optional(),
    bank: z.string().min(1).optional(),
    bank_external_id: z.string().min(1).optional(),
    bank_id: z.string().uuid().optional(),
    contest_id: z.string().uuid().optional(),
    subject: z.string().min(1).optional(),
    subject_external_id: z.string().min(1).optional(),
    subject_id: z.string().uuid().optional(),
    topic: z.string().min(1).optional(),
    difficulty: z.string().min(1),
    text: z.string().min(1),
    items: z
      .record(z.string().min(1))
      .refine((value) => !Array.isArray(value), { message: "items deve ser um objeto." })
      .optional(),
    options: z.union([
      z.array(z.string().min(1)).min(1),
      z.array(
        z.object({
          label: z.string().min(1),
          text: z.string().min(1),
        }),
      ).min(1),
      z
        .record(z.string().min(1))
        .refine((value) => !Array.isArray(value), { message: "options deve ser um objeto." })
        .refine((value) => Object.keys(value).length > 0, { message: "options nao pode ser vazio." }),
    ]),
    correct: z.string().min(1),
    explanation: z.string().min(1).optional(),
    explanation_image_url: z.string().url().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.subject && !value.subject_external_id && !value.subject_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subject"],
        message: "Informe subject, subject_external_id ou subject_id.",
      })
    }
    if (!value.board && !value.board_external_id && !value.board_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["board"],
        message: "Informe board, board_external_id ou board_id.",
      })
    }
    if (!isValidDifficulty(value.difficulty)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["difficulty"],
        message: "difficulty inválida (use easy|medium|hard ou Fácil/Médio/Difícil).",
      })
    }

    const questionType = value.type
    const correct = normalizeLabel(value.correct)
    const allowedMcq4 = ["A", "B", "C", "D"]
    const allowedMcq5 = ["A", "B", "C", "D", "E"]
    const allowedTf = ["V", "F"]

    const labelSet = (() => {
      if (Array.isArray(value.options)) {
        if (value.options.length === 0) return new Set<string>()
        if (typeof value.options[0] === "string") {
          if (questionType === "single_choice") {
            if (value.options.length === allowedMcq4.length) return new Set(allowedMcq4)
            if (value.options.length === allowedMcq5.length) return new Set(allowedMcq5)
          } else if (questionType === "true_false_items") {
            if (value.options.length === allowedTf.length) return new Set(allowedTf)
          }
          return new Set<string>()
        }
        return new Set(
          (value.options as Array<{ label: string; text: string }>).map((opt) => normalizeLabel(opt.label)),
        )
      }
      return new Set(Object.keys(value.options as Record<string, string>).map((key) => normalizeLabel(key)))
    })()

    if (questionType === "single_choice") {
      const isMcq4 = allowedMcq4.every((label) => labelSet.has(label)) && labelSet.size === allowedMcq4.length
      const isMcq5 = allowedMcq5.every((label) => labelSet.has(label)) && labelSet.size === allowedMcq5.length
      const isMcq = isMcq4 || isMcq5

      if (!isMcq) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "options deve ter A-D (4) ou A-E (5).",
        })
        return
      }

      const allowedMcq = isMcq5 ? allowedMcq5 : allowedMcq4
      if (!allowedMcq.includes(correct)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correct"],
          message: isMcq5 ? "Para A-E, correct deve ser A|B|C|D|E." : "Para A-D, correct deve ser A|B|C|D.",
        })
      }
      return
    }

    if (questionType === "true_false_items") {
      const isTf = allowedTf.every((label) => labelSet.has(label)) && labelSet.size === allowedTf.length
      if (!isTf) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "options deve ter V/F (2).",
        })
      }

      const itemsResult = parseTrueFalseItems(value.items)
      if (!itemsResult.ok) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items"],
          message: itemsResult.message,
        })
        return
      }

      const correctResult = parseTrueFalseCorrect(value.correct, itemsResult.labelSet)
      if (!correctResult.ok) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["correct"],
          message: correctResult.message,
        })
      }
    }
  })

const importPayloadSchema = z.union([
  z.object({
    meta: z
      .object({
        name: z.string().min(1).optional(),
        version: z.string().min(1).optional(),
        updatedAt: z.string().min(1).optional(),
      })
      .optional(),
    questions: z.array(importQuestionSchema).min(1),
  }),
  z.array(importQuestionSchema).min(1),
  importQuestionSchema,
])

const toImportItems = (payload: z.infer<typeof importPayloadSchema>) => {
  if (Array.isArray(payload)) return payload
  if ("questions" in payload) return payload.questions
  return [payload]
}

const normalizeItemsCount = (payload: z.infer<typeof importPayloadSchema>) => {
  return toImportItems(payload).reduce((total, item) => {
    return total + 1
  }, 0)
}

const getApiBaseUrl = () => {
  if (!env.NEXT_PUBLIC_NODE_API_URL) {
    throw new Error("NEXT_PUBLIC_NODE_API_URL is not set")
  }
  return env.NEXT_PUBLIC_NODE_API_URL.replace(/\/$/, "")
}

const MCQ_LABELS_4 = ["A", "B", "C", "D"] as const
const MCQ_LABELS_5 = ["A", "B", "C", "D", "E"] as const
const TF_LABELS = ["V", "F"] as const
const ROMAN_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"] as const
const TABLE_LIMIT = 8
const createEmptyMcqTextState = (): Record<string, string> => ({ A: "", B: "", C: "", D: "", E: "" })
const createEmptyMcqImageState = (): Record<string, string> => ({ A: "", B: "", C: "", D: "", E: "" })
const createEmptyMcqImageUploadState = (): Record<string, boolean> => ({
  A: false,
  B: false,
  C: false,
  D: false,
  E: false,
})
const createEmptyMcqImageErrorState = (): Record<string, string | null> => ({
  A: null,
  B: null,
  C: null,
  D: null,
  E: null,
})

type CatalogSubject = { id: string; name: string; slug: string; career_id: string | null }
type CatalogBoard = { id: string; name: string; slug: string }
type CatalogsResponse = {
  subjects?: CatalogSubject[]
  exam_boards?: CatalogBoard[]
}

type ContestItem = {
  id: string
  title: string
  exam_board?: { id: string; name: string } | null
}

type ContestListResponse = {
  data: ContestItem[]
}

type TfItem = {
  id: string
  text: string
  answer: "V" | "F"
}

const difficultyMap = {
  easy: "facil",
  medium: "medio",
  hard: "dificil",
} as const

const createId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const getItemLabel = (index: number) => ROMAN_LABELS[index] ?? String(index + 1)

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

export default function AdminQuestoesImportPage() {
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  const [rawJson, setRawJson] = useState("")
  const [isCopyingExample, setIsCopyingExample] = useState(false)
  const [copiedExample, setCopiedExample] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitResult, setSubmitResult] = useState<ImportResult | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState<"manual" | "json">("manual")

  const [subjects, setSubjects] = useState<CatalogSubject[]>([])
  const [boards, setBoards] = useState<CatalogBoard[]>([])
  const [contests, setContests] = useState<ContestItem[]>([])
  const [catalogsLoading, setCatalogsLoading] = useState(false)
  const [catalogsError, setCatalogsError] = useState<string | null>(null)
  const [contestsLoading, setContestsLoading] = useState(false)
  const [contestsError, setContestsError] = useState<string | null>(null)

  const [contestSearch, setContestSearch] = useState("")
  const [subjectSearch, setSubjectSearch] = useState("")
  const [boardSearch, setBoardSearch] = useState("")

  const [selectedContest, setSelectedContest] = useState<ContestItem | null>(null)
  const [selectedSubjectId, setSelectedSubjectId] = useState("")
  const [selectedBoardId, setSelectedBoardId] = useState("")

  const [questionType, setQuestionType] = useState<"single_choice" | "true_false_items">("single_choice")
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium")
  const [questionText, setQuestionText] = useState("")
  const [questionImageUrl, setQuestionImageUrl] = useState("")
  const [questionImageUploading, setQuestionImageUploading] = useState(false)
  const [questionImageError, setQuestionImageError] = useState<string | null>(null)
  const questionImageInputRef = useRef<HTMLInputElement | null>(null)
  const [explanation, setExplanation] = useState("")
  const [explanationImageUrl, setExplanationImageUrl] = useState("")
  const [explanationImageUploading, setExplanationImageUploading] = useState(false)
  const [explanationImageError, setExplanationImageError] = useState<string | null>(null)
  const explanationImageInputRef = useRef<HTMLInputElement | null>(null)
  const [mcqOptionCount, setMcqOptionCount] = useState<4 | 5>(4)
  const [mcqOptions, setMcqOptions] = useState<Record<string, string>>(createEmptyMcqTextState)
  const [mcqOptionImageUrls, setMcqOptionImageUrls] = useState<Record<string, string>>(createEmptyMcqImageState)
  const [mcqOptionImageUploading, setMcqOptionImageUploading] = useState<Record<string, boolean>>(
    createEmptyMcqImageUploadState,
  )
  const [mcqOptionImageErrors, setMcqOptionImageErrors] = useState<Record<string, string | null>>(
    createEmptyMcqImageErrorState,
  )
  const mcqOptionImageInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const [mcqCorrect, setMcqCorrect] = useState<"A" | "B" | "C" | "D" | "E">("A")
  const [tfItems, setTfItems] = useState<TfItem[]>([
    { id: createId(), text: "", answer: "V" },
    { id: createId(), text: "", answer: "V" },
  ])
  const [manualError, setManualError] = useState<string | null>(null)
  const [manualResult, setManualResult] = useState<ImportResult | null>(null)
  const [manualSubmitting, setManualSubmitting] = useState(false)

  useEffect(() => {
    setIsHydrated(true)
    const session = getStoredSession()
    const sessionToken = isSessionValid(session) ? session?.accessToken ?? null : null
    setToken(sessionToken)
    setRoleId(sessionToken ? getJwtRoleId(sessionToken) : null)
  }, [])

  const canUse = isHydrated && token && roleId === 5
  const hasJson = rawJson.trim().length > 0
  const mcqLabels = mcqOptionCount === 5 ? MCQ_LABELS_5 : MCQ_LABELS_4
  const debouncedContestSearch = useDebouncedValue(contestSearch)
  const tfCorrectPreview = useMemo(
    () => tfItems.map((item, index) => `${getItemLabel(index)}:${item.answer}`).join(";"),
    [tfItems],
  )

  const subjectMap = useMemo(() => {
    const map = new Map<string, CatalogSubject>()
    for (const subject of subjects) {
      map.set(subject.id, subject)
    }
    return map
  }, [subjects])

  const boardMap = useMemo(() => {
    const map = new Map<string, CatalogBoard>()
    for (const board of boards) {
      map.set(board.id, board)
    }
    return map
  }, [boards])

  const selectedSubject = selectedSubjectId ? subjectMap.get(selectedSubjectId) ?? null : null
  const selectedBoard = selectedBoardId ? boardMap.get(selectedBoardId) ?? null : null

  const filteredSubjects = useMemo(() => {
    if (!subjectSearch.trim()) return subjects
    const query = normalizeSearch(subjectSearch)
    return subjects.filter((subject) => {
      const name = normalizeSearch(subject.name)
      const slug = normalizeSearch(subject.slug)
      return name.includes(query) || slug.includes(query)
    })
  }, [subjects, subjectSearch])

  const filteredBoards = useMemo(() => {
    if (!boardSearch.trim()) return boards
    const query = normalizeSearch(boardSearch)
    return boards.filter((board) => {
      const name = normalizeSearch(board.name)
      const slug = normalizeSearch(board.slug)
      return name.includes(query) || slug.includes(query)
    })
  }, [boards, boardSearch])

  const loadCatalogs = async () => {
    setCatalogsLoading(true)
    setCatalogsError(null)
    try {
      const response = await apiFetch<CatalogsResponse>("/admin/catalogs")
      setSubjects(Array.isArray(response.subjects) ? response.subjects : [])
      setBoards(Array.isArray(response.exam_boards) ? response.exam_boards : [])
    } catch (error) {
      setCatalogsError(resolveErrorMessage(error, "Falha ao carregar catalogos."))
    } finally {
      setCatalogsLoading(false)
    }
  }

  const loadContests = async (query?: string) => {
    setContestsLoading(true)
    setContestsError(null)
    try {
      const params = new URLSearchParams()
      params.set("page_size", String(TABLE_LIMIT))
      params.set("page", "1")
      if (query?.trim()) {
        params.set("q", query.trim())
      }
      const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`)
      setContests(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      setContestsError(resolveErrorMessage(error, "Falha ao carregar concursos."))
    } finally {
      setContestsLoading(false)
    }
  }

  useEffect(() => {
    if (!canUse) return
    void loadCatalogs()
  }, [canUse])

  useEffect(() => {
    if (!canUse) return
    void loadContests(debouncedContestSearch)
  }, [canUse, debouncedContestSearch])

  useEffect(() => {
    if (mcqOptionCount === 4 && mcqCorrect === "E") {
      setMcqCorrect("A")
    }
  }, [mcqOptionCount, mcqCorrect])

  const uploadQuestionImageFile = async (file: File) => {
    setQuestionImageError(null)
    setQuestionImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "questions")
      setQuestionImageUrl(result.full.url)
    } catch (error) {
      setQuestionImageError(resolveErrorMessage(error, "Falha ao enviar imagem da questao."))
    } finally {
      setQuestionImageUploading(false)
    }
  }

  const uploadExplanationImageFile = async (file: File) => {
    setExplanationImageError(null)
    setExplanationImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "questions/explanations")
      setExplanationImageUrl(result.full.url)
    } catch (error) {
      setExplanationImageError(resolveErrorMessage(error, "Falha ao enviar imagem da explicacao."))
    } finally {
      setExplanationImageUploading(false)
    }
  }

  const uploadMcqOptionImageFile = async (label: string, file: File) => {
    setMcqOptionImageErrors((prev) => ({ ...prev, [label]: null }))
    setMcqOptionImageUploading((prev) => ({ ...prev, [label]: true }))
    try {
      const result = await uploadAdminImage(file, "questions/options")
      setMcqOptionImageUrls((prev) => ({ ...prev, [label]: result.full.url }))
    } catch (error) {
      setMcqOptionImageErrors((prev) => ({
        ...prev,
        [label]: resolveErrorMessage(error, `Falha ao enviar imagem da alternativa ${label}.`),
      }))
    } finally {
      setMcqOptionImageUploading((prev) => ({ ...prev, [label]: false }))
    }
  }

  const handleQuestionImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    await uploadQuestionImageFile(file)
    if (event.target) {
      event.target.value = ""
    }
  }

  const handleQuestionTextPaste = async (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (questionType !== "single_choice" || manualSubmitting || questionImageUploading) return
    const file = getClipboardImageFile(event)
    if (!file) return
    event.preventDefault()
    await uploadQuestionImageFile(file)
  }

  const handleExplanationImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    await uploadExplanationImageFile(file)
    if (event.target) {
      event.target.value = ""
    }
  }

  const handleExplanationTextPaste = async (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (manualSubmitting || explanationImageUploading) return
    const file = getClipboardImageFile(event)
    if (!file) return
    event.preventDefault()
    await uploadExplanationImageFile(file)
  }

  const handleClearQuestionImage = () => {
    setQuestionImageUrl("")
    setQuestionImageError(null)
    if (questionImageInputRef.current) {
      questionImageInputRef.current.value = ""
    }
  }

  const handleMcqOptionImageChange = async (label: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    await uploadMcqOptionImageFile(label, file)
    if (event.target) {
      event.target.value = ""
    }
  }

  const handleMcqOptionInputPaste = async (label: string, event: ClipboardEvent<HTMLInputElement>) => {
    if (manualSubmitting || mcqOptionImageUploading[label]) return
    const file = getClipboardImageFile(event)
    if (!file) return
    event.preventDefault()
    await uploadMcqOptionImageFile(label, file)
  }

  const handleClearMcqOptionImage = (label: string) => {
    setMcqOptionImageUrls((prev) => ({ ...prev, [label]: "" }))
    setMcqOptionImageErrors((prev) => ({ ...prev, [label]: null }))
    const input = mcqOptionImageInputRefs.current[label]
    if (input) {
      input.value = ""
    }
  }

  const handleClearExplanationImage = () => {
    setExplanationImageUrl("")
    setExplanationImageError(null)
    if (explanationImageInputRef.current) {
      explanationImageInputRef.current.value = ""
    }
  }

  const copyExample = async () => {
    setIsCopyingExample(true)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(JSON_EXAMPLE)
      } else {
        const textarea = document.createElement("textarea")
        textarea.value = JSON_EXAMPLE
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

  const validation = useMemo(() => {
    if (!rawJson.trim()) {
      return { ok: false as const, message: "Cole o JSON para validar.", itemsCount: 0 }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawJson)
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : "JSON inválido.",
        itemsCount: 0,
      }
    }

    const result = importPayloadSchema.safeParse(parsed)
    if (!result.success) {
      const first = result.error.issues[0]
      const path = first?.path?.length ? first.path.join(".") : "payload"
      return { ok: false as const, message: `${path}: ${first.message}`, itemsCount: 0 }
    }

    return { ok: true as const, message: null, itemsCount: normalizeItemsCount(result.data) }
  }, [rawJson])

  const handleSubmit = async () => {
    setSubmitError(null)
    setSubmitResult(null)

    if (!token) {
      setSubmitError("Faça login antes de cadastrar.")
      return
    }
    if (roleId !== 5) {
      setSubmitError("Acesso restrito ao SUPERADM (role_id=5).")
      return
    }
    if (!validation.ok) {
      setSubmitError("JSON inválido. Corrija antes de cadastrar.")
      return
    }

    setIsSubmitting(true)
    try {
      const response = await fetch(`${getApiBaseUrl()}/functions/v1/admin/questions/import`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: rawJson,
      })

      if (!response.ok) {
        let message = `Request failed with status ${response.status}`
        try {
          const data = (await response.json()) as { message?: string; error_code?: string }
          if (data?.error_code || data?.message) {
            message = `${data.error_code ?? "ERROR"}: ${data.message ?? message}`
          }
        } catch {
          // ignore
        }
        throw new Error(message)
      }

      const data = (await response.json()) as ImportResult
      setSubmitResult(data)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Falha ao cadastrar.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const buildManualCreatePayload = () => {
    const options = mcqLabels.map((label) => {
      const text = (mcqOptions[label] ?? "").trim()
      const imageUrl = (mcqOptionImageUrls[label] ?? "").trim()
      const option: {
        label: string
        text?: string
        image_url?: string
        is_correct: boolean
      } = {
        label,
        is_correct: mcqCorrect === label,
      }
      if (text) option.text = text
      if (imageUrl) option.image_url = imageUrl
      return option
    })

    const tags: {
      contest_ids?: string[]
      subject_ids?: string[]
      exam_board_ids?: string[]
    } = {}
    if (selectedContest?.id) tags.contest_ids = [selectedContest.id]
    if (selectedSubjectId) tags.subject_ids = [selectedSubjectId]
    if (selectedBoardId) tags.exam_board_ids = [selectedBoardId]

    const payload: {
      type: "MCQ"
      text: string
      image_url?: string
      explanation: string
      explanation_image_url?: string
      difficulty: "easy" | "medium" | "hard"
      options: Array<{ label: string; text?: string; image_url?: string; is_correct: boolean }>
      tags?: {
        contest_ids?: string[]
        subject_ids?: string[]
        exam_board_ids?: string[]
      }
    } = {
      type: "MCQ",
      text: questionText.trim(),
      explanation: explanation.trim(),
      difficulty,
      options,
    }

    const normalizedImageUrl = questionImageUrl.trim()
    if (normalizedImageUrl) {
      payload.image_url = normalizedImageUrl
    }
    const normalizedExplanationImageUrl = explanationImageUrl.trim()
    if (normalizedExplanationImageUrl) {
      payload.explanation_image_url = normalizedExplanationImageUrl
    }
    if (Object.keys(tags).length) {
      payload.tags = tags
    }
    return payload
  }

  const buildManualImportPayload = () => {
    const basePayload: Record<string, unknown> = {
      type: questionType,
      text: questionText.trim(),
      explanation: explanation.trim(),
      difficulty: difficultyMap[difficulty],
    }

    const normalizedExplanationImageUrl = explanationImageUrl.trim()
    if (normalizedExplanationImageUrl) {
      basePayload.explanation_image_url = normalizedExplanationImageUrl
    }

    if (selectedContest?.id) {
      basePayload.contest_id = selectedContest.id
    }
    if (selectedSubjectId) {
      basePayload.subject_id = selectedSubjectId
    }
    if (selectedBoardId) {
      basePayload.board_id = selectedBoardId
    }

    if (questionType === "single_choice") {
      const options: Record<string, string> = {}
      mcqLabels.forEach((label) => {
        options[label] = (mcqOptions[label] ?? "").trim()
      })
      return {
        ...basePayload,
        options,
        correct: mcqCorrect,
      }
    }

    const items = tfItems.reduce<Record<string, string>>((acc, item, index) => {
      const text = item.text.trim()
      const label = getItemLabel(index)
      if (text) {
        acc[label] = text
      }
      return acc
    }, {})

    return {
      ...basePayload,
      items,
      options: { V: "Verdadeiro", F: "Falso" },
      correct: tfCorrectPreview,
    }
  }

  const resetManualForm = () => {
    setSelectedContest(null)
    setSelectedSubjectId("")
    setSelectedBoardId("")
    setQuestionType("single_choice")
    setDifficulty("medium")
    setQuestionText("")
    setQuestionImageUrl("")
    setQuestionImageUploading(false)
    setQuestionImageError(null)
    if (questionImageInputRef.current) {
      questionImageInputRef.current.value = ""
    }
    setExplanation("")
    setExplanationImageUrl("")
    setExplanationImageUploading(false)
    setExplanationImageError(null)
    if (explanationImageInputRef.current) {
      explanationImageInputRef.current.value = ""
    }
    setMcqOptionCount(4)
    setMcqOptions(createEmptyMcqTextState())
    setMcqOptionImageUrls(createEmptyMcqImageState())
    setMcqOptionImageUploading(createEmptyMcqImageUploadState())
    setMcqOptionImageErrors(createEmptyMcqImageErrorState())
    Object.values(mcqOptionImageInputRefs.current).forEach((input) => {
      if (input) input.value = ""
    })
    mcqOptionImageInputRefs.current = {}
    setMcqCorrect("A")
    setTfItems([
      { id: createId(), text: "", answer: "V" },
      { id: createId(), text: "", answer: "V" },
    ])
    setManualError(null)
    setManualResult(null)
  }

  const handleManualSubmit = async () => {
    setManualError(null)
    setManualResult(null)

    if (!token) {
      setManualError("Faca login antes de cadastrar.")
      return
    }
    if (roleId !== 5) {
      setManualError("Acesso restrito ao SUPERADM (role_id=5).")
      return
    }

    if (!selectedContest?.id) {
      setManualError("contest_id: selecione um concurso.")
      return
    }
    if (!selectedSubjectId) {
      setManualError("subject_id: selecione uma materia.")
      return
    }
    if (!selectedBoardId) {
      setManualError("board_id: selecione uma banca.")
      return
    }
    if (!questionText.trim()) {
      setManualError("text: informe o enunciado.")
      return
    }
    if (!explanation.trim()) {
      setManualError("explanation: informe a explicacao.")
      return
    }

    if (
      questionImageUploading ||
      explanationImageUploading ||
      mcqLabels.some((label) => Boolean(mcqOptionImageUploading[label]))
    ) {
      setManualError("Aguarde o envio de todas as imagens antes de cadastrar.")
      return
    }

    if (questionType === "single_choice") {
      for (const label of mcqLabels) {
        const optionText = mcqOptions[label]?.trim() ?? ""
        const optionImage = mcqOptionImageUrls[label]?.trim() ?? ""
        if (!optionText && !optionImage) {
          setManualError(`options.${label}: informe texto ou imagem para a alternativa ${label}.`)
          return
        }
      }
    } else {
      if (tfItems.length < 2) {
        setManualError("items: adicione pelo menos 2 afirmacoes.")
        return
      }
      const missingIndex = tfItems.findIndex((item) => !item.text.trim())
      if (missingIndex >= 0) {
        const label = getItemLabel(missingIndex)
        setManualError(`items.${label}: informe o texto da afirmacao.`)
        return
      }
    }

    setManualSubmitting(true)
    try {
      if (questionType === "single_choice") {
        const payload = buildManualCreatePayload()
        await apiFetch("/admin/questions", {
          method: "POST",
          body: JSON.stringify(payload),
        })
        setManualResult({
          imported: 1,
          skipped: 0,
          errors: [],
        })
      } else {
        const payload = buildManualImportPayload()
        const parsed = importQuestionSchema.safeParse(payload)
        if (!parsed.success) {
          const first = parsed.error.issues[0]
          const field = first?.path?.length ? first.path.join(".") : "formulario"
          setManualError(`${field}: ${first.message}`)
          return
        }
        const data = await apiFetch<ImportResult>("/admin/questions/import", {
          method: "POST",
          body: JSON.stringify(parsed.data),
        })
        setManualResult(data)
      }
    } catch (error) {
      setManualError(resolveErrorMessage(error, "Falha ao cadastrar."))
    } finally {
      setManualSubmitting(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="text-small text-muted">
            Cadastre manualmente ou importe um JSON com varias questoes.
          </p>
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
                  Faça login como superadmin para acessar esta tela.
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
              <CardContent className="p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-h5 text-text">Cadastro de questoes</h2>
                    <p className="text-small text-muted">Escolha o modo e preencha todos os campos obrigatorios.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={activeTab === "manual" ? "default" : "outline"}
                      onClick={() => setActiveTab("manual")}
                    >
                      Cadastro manual
                    </Button>
                    <Button
                      type="button"
                      variant={activeTab === "json" ? "default" : "outline"}
                      onClick={() => setActiveTab("json")}
                    >
                      Importar JSON
                    </Button>
                  </div>
                </div>

                {activeTab === "manual" ? (
                  <div className="space-y-6">
                    {catalogsError ? (
                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                        Erro: {catalogsError}
                      </div>
                    ) : null}

                    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
                      <div className="space-y-5">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-label font-semibold text-muted uppercase tracking-wide">Concurso</Label>
                            {selectedContest ? (
                              <Badge variant="secondary">Selecionado</Badge>
                            ) : (
                              <Badge variant="outline" className="text-muted bg-transparent">
                                Obrigatorio
                              </Badge>
                            )}
                          </div>
                          <Input
                            value={selectedContest?.title ?? ""}
                            readOnly
                            placeholder="Clique em um concurso abaixo"
                          />
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                            <Input
                              value={contestSearch}
                              onChange={(event) => setContestSearch(event.target.value)}
                              placeholder="Buscar concurso"
                              className="pl-9"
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
                                {contestsLoading ? (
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
                                        onClick={() => setSelectedContest(contest)}
                                        className={`cursor-pointer transition ${
                                          isSelected
                                            ? "bg-[rgba(99,102,241,0.10)]"
                                            : "hover:bg-[color:var(--ds-surface-3)]"
                                        }`}
                                      >
                                        <td className="px-3 py-2">
                                          <div className="text-ui font-semibold text-text">{contest.title}</div>
                                        </td>
                                        <td className="px-3 py-2 text-small text-muted">
                                          {contest.exam_board?.name ?? "Sem banca"}
                                        </td>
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
                            <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                              Erro: {contestsError}
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-label font-semibold text-muted uppercase tracking-wide">Materia</Label>
                            {selectedSubject ? (
                              <Badge variant="secondary">Selecionada</Badge>
                            ) : (
                              <Badge variant="outline" className="text-muted bg-transparent">
                                Obrigatorio
                              </Badge>
                            )}
                          </div>
                          <Input
                            value={selectedSubject?.name ?? ""}
                            readOnly
                            placeholder="Clique em uma materia abaixo"
                          />
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                            <Input
                              value={subjectSearch}
                              onChange={(event) => setSubjectSearch(event.target.value)}
                              placeholder="Buscar materia"
                              className="pl-9"
                            />
                          </div>
                          <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-[color:var(--ds-surface-2)]">
                            <table className="w-full text-sm">
                              <thead className="text-xs uppercase text-muted">
                                <tr>
                                  <th className="px-3 py-2 text-left">Materia</th>
                                  <th className="px-3 py-2 text-left">Slug</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {catalogsLoading ? (
                                  <tr>
                                    <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                      Carregando materias...
                                    </td>
                                  </tr>
                                ) : filteredSubjects.length ? (
                                  filteredSubjects.slice(0, TABLE_LIMIT).map((subject) => {
                                    const isSelected = selectedSubjectId === subject.id
                                    return (
                                      <tr
                                        key={subject.id}
                                        onClick={() => setSelectedSubjectId(subject.id)}
                                        className={`cursor-pointer transition ${
                                          isSelected
                                            ? "bg-[rgba(99,102,241,0.10)]"
                                            : "hover:bg-[color:var(--ds-surface-3)]"
                                        }`}
                                      >
                                        <td className="px-3 py-2 text-small text-text">{subject.name}</td>
                                        <td className="px-3 py-2 text-xs text-muted">{subject.slug}</td>
                                      </tr>
                                    )
                                  })
                                ) : (
                                  <tr>
                                    <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                      Nenhuma materia encontrada.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="text-label font-semibold text-muted uppercase tracking-wide">Banca</Label>
                            {selectedBoard ? (
                              <Badge variant="secondary">Selecionada</Badge>
                            ) : (
                              <Badge variant="outline" className="text-muted bg-transparent">
                                Obrigatorio
                              </Badge>
                            )}
                          </div>
                          <Input
                            value={selectedBoard?.name ?? ""}
                            readOnly
                            placeholder="Clique em uma banca abaixo"
                          />
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                            <Input
                              value={boardSearch}
                              onChange={(event) => setBoardSearch(event.target.value)}
                              placeholder="Buscar banca"
                              className="pl-9"
                            />
                          </div>
                          <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-[color:var(--ds-surface-2)]">
                            <table className="w-full text-sm">
                              <thead className="text-xs uppercase text-muted">
                                <tr>
                                  <th className="px-3 py-2 text-left">Banca</th>
                                  <th className="px-3 py-2 text-left">Slug</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {catalogsLoading ? (
                                  <tr>
                                    <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                      Carregando bancas...
                                    </td>
                                  </tr>
                                ) : filteredBoards.length ? (
                                  filteredBoards.slice(0, TABLE_LIMIT).map((board) => {
                                    const isSelected = selectedBoardId === board.id
                                    return (
                                      <tr
                                        key={board.id}
                                        onClick={() => setSelectedBoardId(board.id)}
                                        className={`cursor-pointer transition ${
                                          isSelected
                                            ? "bg-[rgba(99,102,241,0.10)]"
                                            : "hover:bg-[color:var(--ds-surface-3)]"
                                        }`}
                                      >
                                        <td className="px-3 py-2 text-small text-text">{board.name}</td>
                                        <td className="px-3 py-2 text-xs text-muted">{board.slug}</td>
                                      </tr>
                                    )
                                  })
                                ) : (
                                  <tr>
                                    <td colSpan={2} className="px-3 py-3 text-small text-muted">
                                      Nenhuma banca encontrada.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                              Tipo de questao
                            </Label>
                            <Select
                              value={questionType}
                              onValueChange={(value) => setQuestionType(value as "single_choice" | "true_false_items")}
                            >
                              <SelectTrigger className="h-11">
                                <SelectValue placeholder="Selecione" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="single_choice">Escolha unica (A-D ou A-E)</SelectItem>
                                <SelectItem value="true_false_items">V/F por itens (I, II, III...)</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                              Dificuldade
                            </Label>
                            <Select
                              value={difficulty}
                              onValueChange={(value) => setDifficulty(value as "easy" | "medium" | "hard")}
                            >
                              <SelectTrigger className="h-11">
                                <SelectValue placeholder="Selecione" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="easy">Facil</SelectItem>
                                <SelectItem value="medium">Medio</SelectItem>
                                <SelectItem value="hard">Dificil</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-label font-semibold text-muted uppercase tracking-wide">Enunciado</Label>
                          <Textarea
                            value={questionText}
                            onChange={(event) => setQuestionText(event.target.value)}
                            onPaste={(event) => void handleQuestionTextPaste(event)}
                            className="min-h-[120px]"
                            placeholder="Digite o enunciado da questao"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                            Imagem da questao (opcional)
                          </Label>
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
                              disabled={manualSubmitting || questionImageUploading || questionType !== "single_choice"}
                            >
                              <UploadCloud className="h-4 w-4" />
                              {questionImageUploading ? "Enviando..." : "Enviar imagem"}
                            </Button>
                            {questionImageUrl ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="text-muted hover:text-text"
                                onClick={handleClearQuestionImage}
                                disabled={manualSubmitting || questionImageUploading || questionType !== "single_choice"}
                              >
                                <Trash2 className="h-4 w-4" />
                                Remover imagem
                              </Button>
                            ) : null}
                          </div>
                          {questionType === "single_choice" ? (
                            <p className="text-xs text-muted">Dica: com foco no enunciado, use Ctrl+V para colar imagem.</p>
                          ) : null}
                          {questionType !== "single_choice" ? (
                            <p className="text-xs text-muted">
                              Imagem no cadastro manual esta disponivel apenas para questoes de escolha unica.
                            </p>
                          ) : null}
                          {questionImageError ? (
                            <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                              {questionImageError}
                            </div>
                          ) : null}
                          {questionImageUrl ? (
                            <img
                              src={questionImageUrl}
                              alt="Imagem da questao"
                              loading="lazy"
                              className="max-h-64 rounded-lg border border-border object-contain"
                            />
                          ) : null}
                        </div>

                        {questionType === "single_choice" ? (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                                Alternativas
                              </Label>
                              <div className="w-32">
                                <Select
                                  value={String(mcqOptionCount)}
                                  onValueChange={(value) => setMcqOptionCount(value === "5" ? 5 : 4)}
                                >
                                  <SelectTrigger className="h-11">
                                    <SelectValue placeholder="Qtde" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="4">4 alternativas</SelectItem>
                                    <SelectItem value="5">5 alternativas</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                            <p className="text-xs text-muted">
                              Dica: com foco no texto da alternativa, use Ctrl+V para colar imagem.
                            </p>
                            <div className="grid gap-2">
                              {mcqLabels.map((label) => {
                                const optionImageUrl = mcqOptionImageUrls[label] ?? ""
                                const optionImageUploading = mcqOptionImageUploading[label] ?? false
                                const optionImageError = mcqOptionImageErrors[label]
                                return (
                                  <div key={label} className="space-y-2 rounded-xl border border-border bg-white/80 p-3">
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-[color:var(--ds-surface-2)] text-sm font-semibold text-muted">
                                        {label}
                                      </div>
                                      <Input
                                        value={mcqOptions[label] ?? ""}
                                        onChange={(event) =>
                                          setMcqOptions((prev) => ({ ...prev, [label]: event.target.value }))
                                        }
                                        onPaste={(event) => void handleMcqOptionInputPaste(label, event)}
                                        placeholder={`Alternativa ${label}`}
                                      />
                                    </div>
                                    <input
                                      ref={(node) => {
                                        mcqOptionImageInputRefs.current[label] = node
                                      }}
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(event) => void handleMcqOptionImageChange(label, event)}
                                    />
                                    <div className="flex flex-wrap gap-2 pl-12">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => mcqOptionImageInputRefs.current[label]?.click()}
                                        disabled={manualSubmitting || optionImageUploading}
                                      >
                                        <UploadCloud className="h-4 w-4" />
                                        {optionImageUploading ? "Enviando..." : `Imagem ${label}`}
                                      </Button>
                                      {optionImageUrl ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          className="text-muted hover:text-text"
                                          onClick={() => handleClearMcqOptionImage(label)}
                                          disabled={manualSubmitting || optionImageUploading}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                          Remover
                                        </Button>
                                      ) : null}
                                    </div>
                                    {optionImageError ? (
                                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                                        {optionImageError}
                                      </div>
                                    ) : null}
                                    {optionImageUrl ? (
                                      <div className="pl-12">
                                        <img
                                          src={optionImageUrl}
                                          alt={`Imagem da alternativa ${label}`}
                                          loading="lazy"
                                          className="max-h-40 rounded-lg border border-border object-contain"
                                        />
                                      </div>
                                    ) : null}
                                    <p className="pl-12 text-xs text-muted">
                                      Preencha texto, imagem ou ambos para a alternativa {label}.
                                    </p>
                                  </div>
                                )
                              })}
                            </div>
                            <div className="space-y-2">
                              <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                                Alternativa correta
                              </Label>
                              <Select
                                value={mcqCorrect}
                                onValueChange={(value) => setMcqCorrect(value as "A" | "B" | "C" | "D" | "E")}
                              >
                                <SelectTrigger className="h-11">
                                  <SelectValue placeholder="Selecione" />
                                </SelectTrigger>
                                <SelectContent>
                                  {mcqLabels.map((label) => (
                                    <SelectItem key={label} value={label}>
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                                Itens (V/F)
                              </Label>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setTfItems((prev) => [...prev, { id: createId(), text: "", answer: "V" }])
                                }
                              >
                                Adicionar item
                              </Button>
                            </div>
                            <p className="text-xs text-muted">
                              Adicione as afirmacoes e marque se cada item e Verdadeiro ou Falso.
                            </p>
                            <div className="grid gap-3">
                              {tfItems.map((item, index) => {
                                const label = getItemLabel(index)
                                return (
                                  <div key={item.id} className="rounded-xl border border-border bg-white/80 p-3">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                                        Item {label}
                                      </span>
                                      {tfItems.length > 2 ? (
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          className="text-muted hover:text-text"
                                          onClick={() =>
                                            setTfItems((prev) => prev.filter((tfItem) => tfItem.id !== item.id))
                                          }
                                        >
                                          Remover
                                        </Button>
                                      ) : null}
                                    </div>
                                    <div className="mt-3 grid gap-2">
                                      <Textarea
                                        value={item.text}
                                        onChange={(event) =>
                                          setTfItems((prev) =>
                                            prev.map((tfItem) =>
                                              tfItem.id === item.id ? { ...tfItem, text: event.target.value } : tfItem,
                                            ),
                                          )
                                        }
                                        className="min-h-[90px]"
                                        placeholder={`Digite a afirmacao do item ${label}`}
                                      />
                                      <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
                                        <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                                          Resposta correta
                                        </Label>
                                        <Select
                                          value={item.answer}
                                          onValueChange={(value) =>
                                            setTfItems((prev) =>
                                              prev.map((tfItem) =>
                                                tfItem.id === item.id
                                                  ? { ...tfItem, answer: value as "V" | "F" }
                                                  : tfItem,
                                              ),
                                            )
                                          }
                                        >
                                          <SelectTrigger className="h-11">
                                            <SelectValue placeholder="Selecione" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="V">Verdadeiro</SelectItem>
                                            <SelectItem value="F">Falso</SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                            <div className="space-y-2">
                              <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                                Campo correct (gerado)
                              </Label>
                              <Input value={tfCorrectPreview} readOnly />
                              <p className="text-xs text-muted">
                                O sistema gera automaticamente no formato I:V;II:F;III:V...
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <Label className="text-label font-semibold text-muted uppercase tracking-wide">
                            Explicacao
                          </Label>
                          <Textarea
                            value={explanation}
                            onChange={(event) => setExplanation(event.target.value)}
                            onPaste={(event) => void handleExplanationTextPaste(event)}
                            className="min-h-[120px]"
                            placeholder="Explique a resposta correta"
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
                              disabled={manualSubmitting || explanationImageUploading}
                            >
                              <UploadCloud className="h-4 w-4" />
                              {explanationImageUploading ? "Enviando..." : "Imagem da explicacao"}
                            </Button>
                            {explanationImageUrl ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="text-muted hover:text-text"
                                onClick={handleClearExplanationImage}
                                disabled={manualSubmitting || explanationImageUploading}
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
                          {explanationImageUrl ? (
                            <img
                              src={explanationImageUrl}
                              alt="Imagem da explicacao"
                              loading="lazy"
                              className="max-h-64 rounded-lg border border-border object-contain"
                            />
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <Button onClick={handleManualSubmit} disabled={!canUse || manualSubmitting}>
                        {manualSubmitting ? "Cadastrando..." : "Cadastrar questao"}
                      </Button>
                      <Button
                        variant="outline"
                        className="text-muted hover:text-text"
                        onClick={resetManualForm}
                        disabled={manualSubmitting}
                      >
                        Limpar
                      </Button>
                    </div>

                    {manualError ? (
                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                        Erro: {manualError}
                      </div>
                    ) : null}

                    {manualResult ? (
                      manualResult.errors.length ? (
                        <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                          Falha ao cadastrar. Erros: {manualResult.errors.length}.
                          <ul className="mt-2 space-y-1 text-xs">
                            {manualResult.errors.slice(0, 5).map((err) => (
                              <li key={`${err.line}-${err.external_id}`}>
                                linha {err.line} ({err.external_id || "sem-id"}): {err.reason}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <div className="rounded-md border border-[rgba(34,197,94,0.35)] bg-[rgba(34,197,94,0.06)] px-4 py-3 text-small text-[rgba(22,163,74,1)]">
                          Cadastro concluido. importadas: {manualResult.imported}.
                        </div>
                      )
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-h5 text-text">Importar JSON</h2>
                      </div>
                      {!hasJson ? (
                        <Badge variant="outline" className="text-muted bg-transparent">
                          Cole o JSON para validar
                        </Badge>
                      ) : validation.ok ? (
                        <Badge
                          variant="outline"
                          className="border-[rgba(34,197,94,0.35)] text-[rgba(22,163,74,1)] bg-[rgba(34,197,94,0.06)]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          JSON valido - {validation.itemsCount} questao(s)
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-[rgba(239,68,68,0.35)] text-[rgba(185,28,28,1)] bg-[rgba(239,68,68,0.06)]"
                        >
                          <AlertTriangle className="h-4 w-4" />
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
                          disabled={isSubmitting || isCopyingExample}
                        >
                          <Copy className="h-4 w-4" />
                          {copiedExample ? "Copiado!" : "Copiar exemplo"}
                        </Button>
                      </div>
                      <Textarea
                        id="jsonPayload"
                        value={rawJson}
                        onChange={(event) => setRawJson(event.target.value)}
                        className="min-h-[320px] font-mono text-[13px] leading-[1.6]"
                        placeholder={JSON_EXAMPLE}
                      />
                      <div className="text-small text-muted">
                        {validation.ok ? (
                          <>
                            Pronto para importar. Questoes detectadas:{" "}
                            <strong className="text-text">{validation.itemsCount}</strong>.
                          </>
                        ) : (
                          <>Validacao: {validation.message}</>
                        )}
                        <div>Obrigatorio: type (single_choice | true_false_items).</div>
                        <div>true_false_items exige items + correct no formato I:V;II:F.</div>
                        <div>Campo opcional: is_ai_generated (boolean).</div>
                        <div>Campo opcional: contest_id (UUID do concurso).</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <Button onClick={handleSubmit} disabled={!canUse || isSubmitting || !validation.ok}>
                        <UploadCloud className="h-4 w-4" />
                        {isSubmitting ? "Cadastrando..." : "Cadastrar"}
                      </Button>
                      <Button
                        variant="outline"
                        className="text-muted hover:text-text"
                        onClick={() => {
                          setRawJson("")
                          setSubmitError(null)
                          setSubmitResult(null)
                        }}
                        disabled={isSubmitting}
                      >
                        <Trash2 className="h-4 w-4" />
                        Limpar
                      </Button>
                    </div>

                    {submitError ? (
                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                        Erro: {submitError}
                      </div>
                    ) : null}

                    {submitResult ? (
                      <>
                        <Separator />
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="secondary">imported: {submitResult.imported}</Badge>
                          <Badge variant="secondary">skipped: {submitResult.skipped}</Badge>
                          <Badge variant="secondary">errors: {submitResult.errors.length}</Badge>
                        </div>

                        {submitResult.errors.length ? (
                          <div className="mt-3 rounded-lg border border-border bg-[color:var(--ds-surface-2)] p-4">
                            <div className="text-ui font-semibold text-text">Erros (ate 20)</div>
                            <ul className="mt-2 max-h-56 overflow-auto space-y-1 text-small text-muted">
                              {submitResult.errors.slice(0, 20).map((err) => (
                                <li key={`${err.line}-${err.external_id}`}>
                                  linha {err.line} ({err.external_id || "sem-id"}): {err.reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  )
}

