"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { uploadAdminImage } from "@/lib/uploads"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { QuestionCard, type QuestionData } from "@/components/questoes/QuestionCard"
import { ContestSummaryCard } from "@/components/concursos/ConcursosView"
import { AlertTriangle, CheckCircle2, FileSearch, Lock, Pencil, Trash2, UploadCloud } from "lucide-react"

type AssistantJobStatus =
  | "awaiting_upload"
  | "queued"
  | "processing"
  | "ready_for_review"
  | "publishing"
  | "published"
  | "failed"
  | "cancelled"

type AssistantDedupeStatus = "new" | "duplicate_exact" | "duplicate_possible" | "blocked_no_evidence"

type AssistantEvidenceRef = {
  source_kind: "EDITAL" | "PROVA"
  page: number
  quote: string
}

type AssistantEvidenceMap = Record<string, AssistantEvidenceRef[]>

type AssistantUploadManifestFile = {
  kind: "EDITAL" | "PROVA"
  file_name: string
  content_type: string
  size_bytes: number
}

type AssistantTextBlockInput = {
  kind: "EDITAL" | "PROVA"
  label?: string
  text: string
}

type AssistantInputMode = "pdf" | "text"

type AssistantTextProvaItem = {
  id: string
  label: string
  text: string
}

type AssistantUploadTarget = {
  file_id: string
  kind: "EDITAL" | "PROVA"
  file_name: string
  content_type: string
  s3_key: string
  upload_url: string
}

type AssistantCreateJobResponse = {
  job_id: string
  status: AssistantJobStatus
  uploads: AssistantUploadTarget[]
}

type AssistantJobProgress = {
  files_total: number
  files_ocr_done: number
  pages_total: number
  question_candidates_total: number
  question_candidates_blocked: number
}

type AssistantJobDetail = {
  id: string
  status: AssistantJobStatus
  stage: string
  limits_profile: string
  model: string | null
  ocr_model: string | null
  error_code: string | null
  error_message: string | null
  publish_summary: Record<string, unknown>
  created_at: string
  updated_at: string
  started_at: string | null
  finished_at: string | null
  confirmed_at: string | null
  progress: AssistantJobProgress
}

type AssistantJobHistoryItem = {
  id: string
  status: AssistantJobStatus
  stage: string
  error_code: string | null
  error_message: string | null
  created_at: string
  updated_at: string
  finished_at: string | null
}

type AssistantJobListResponse = {
  items: AssistantJobHistoryItem[]
  page: number
  page_size: number
  total: number
}

type AssistantJobEventItem = {
  id: number
  code: string
  message: string
  payload: Record<string, unknown>
  created_at: string
}

type AssistantJobEventsResponse = {
  items: AssistantJobEventItem[]
}

type AssistantMainTab = "wizard" | "diagnostics"

type AssistantCandidateBase = {
  payload: Record<string, unknown>
  evidence: AssistantEvidenceMap
  confidence: string | number | null
  dedupe_status: AssistantDedupeStatus
  dedupe_match_id: string | null
  blocked_reason: string | null
  created_at?: string
}

type AssistantCatalogCandidate = AssistantCandidateBase & {
  id: string
  entity_type: "career" | "subject" | "topic" | "exam_board" | "org"
}

type AssistantContestCandidate = AssistantCandidateBase & {
  job_id: string
  updated_at: string
}

type AssistantQuestionCandidate = AssistantCandidateBase & {
  id: string
  selected_by_default: boolean
  subject_db_match?: {
    id: string
    name: string
    matched_by: "slug" | "name"
  } | null
}

type AssistantSubjectContextOption = {
  name: string
  slug: string
  subject_db_match: {
    id: string
    name: string
    matched_by: "slug" | "name"
  } | null
}

type AssistantPreviewResponse = {
  job_id: string
  status: AssistantJobStatus
  catalog_candidates: AssistantCatalogCandidate[]
  contest_candidate: AssistantContestCandidate | null
  subject_context_options?: AssistantSubjectContextOption[]
  question_candidates: AssistantQuestionCandidate[]
}

type AssistantPublishResponse = {
  job_id: string
  status: AssistantJobStatus
  summary: Record<string, unknown>
}

type AdminSubjectListItem = {
  id: string
  name: string
  external_id: string
}

type AdminSubjectListResponse = {
  items: AdminSubjectListItem[]
}

const ASSISTANT_CONFIRM_PHRASE = "PUBLICAR EM PRODUCAO"
const createTextItemId = () => `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
const QUESTION_OPTION_LABELS = ["A", "B", "C", "D", "E"] as const
const createQuestionOptionImageUploadState = (): Record<QuestionOptionLabel, boolean> => ({
  A: false,
  B: false,
  C: false,
  D: false,
  E: false,
})
const createQuestionOptionImageErrorState = (): Record<QuestionOptionLabel, string | null> => ({
  A: null,
  B: null,
  C: null,
  D: null,
  E: null,
})

type QuestionOptionLabel = (typeof QUESTION_OPTION_LABELS)[number]
type ContestSubjectInputMode = "choice" | "json"

type ContestEditorForm = {
  title: string
  career_name: string
  exam_board_name: string
  is_ai_generated: boolean
  area: string
  scope: string
  level: string
  exam_date: string
  registration_end: string
  edital_url: string
  steps_text: string
  subject_names: string[]
}

type QuestionEditorForm = {
  type: "MCQ" | "TF"
  support_text: string
  text: string
  image_url: string
  explanation: string
  correct_label: QuestionOptionLabel
  options: Array<{ label: QuestionOptionLabel; text: string; image_url: string }>
  subject_name: string
  exam_board_name: string
  difficulty: "easy" | "medium" | "hard"
  selected_by_default: boolean
}

const normalizeApiError = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error) return error.message || fallback
  return fallback
}

const formatDateTime = (value: string | null) => {
  if (!value) return "-"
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

const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const safeText = (value: unknown) => (typeof value === "string" ? value.trim() : "")
const safeNullableText = (value: unknown) => {
  const parsed = safeText(value)
  return parsed || null
}
const safeBoolean = (value: unknown, fallback = false) => {
  if (typeof value === "boolean") return value
  if (typeof value === "number") {
    if (value === 1) return true
    if (value === 0) return false
  }
  if (typeof value === "string") {
    const parsed = value.trim().toLowerCase()
    if (parsed === "true") return true
    if (parsed === "false") return false
    if (parsed === "1") return true
    if (parsed === "0") return false
  }
  return fallback
}

const getPayloadText = (payload: Record<string, unknown>, key: string, fallback = "-") => {
  const value = safeText(payload[key])
  return value || fallback
}

const truncate = (value: string, max = 220) => {
  if (value.length <= max) return value
  return `${value.slice(0, max)}...`
}

const normalizeSubjectNameList = (values: string[]) => {
  const output: string[] = []
  const seen = new Set<string>()
  for (const value of values) {
    const normalized = value.trim()
    if (!normalized) continue
    const key = normalized.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    output.push(normalized)
  }
  return output
}

const toSubjectSlugPreview = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

const parseContestSubjectsShortcutJson = (raw: string): { subjects: string[]; error: string | null } => {
  const input = raw.trim()
  if (!input) {
    return { subjects: [], error: "Cole um JSON com materias para aplicar." }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(input)
  } catch {
    return { subjects: [], error: "JSON invalido para materias." }
  }

  let sourceList: unknown[] = []
  if (Array.isArray(parsed)) {
    sourceList = parsed
  } else if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>
    if (Array.isArray(record.subject_names)) {
      sourceList = record.subject_names
    } else if (Array.isArray(record.subjects)) {
      sourceList = record.subjects
    } else if (Array.isArray(record.materias)) {
      sourceList = record.materias
    } else {
      return {
        subjects: [],
        error: "JSON precisa ser um array ou objeto com subject_names/subjects/materias.",
      }
    }
  } else {
    return { subjects: [], error: "JSON precisa ser um array de strings." }
  }

  const subjects = normalizeSubjectNameList(sourceList.map((item) => safeText(item)).filter((item) => item.length > 0))
  if (!subjects.length) {
    return { subjects: [], error: "Nenhuma materia valida foi encontrada no JSON." }
  }

  return { subjects, error: null }
}

const toPrettyJson = (value: unknown) => {
  try {
    return JSON.stringify(value ?? {}, null, 2)
  } catch {
    return "{}"
  }
}

const flattenEvidence = (evidence: AssistantEvidenceMap) => {
  const rows: Array<{ field: string; ref: AssistantEvidenceRef }> = []
  for (const [field, refs] of Object.entries(evidence ?? {})) {
    if (!Array.isArray(refs)) continue
    for (const ref of refs) {
      if (!ref || typeof ref !== "object") continue
      const source = ref.source_kind
      const page = Number(ref.page)
      const quote = safeText(ref.quote)
      if ((source === "EDITAL" || source === "PROVA") && Number.isFinite(page) && page > 0 && quote) {
        rows.push({
          field,
          ref: {
            source_kind: source,
            page,
            quote,
          },
        })
      }
    }
  }
  return rows
}

const parseCandidateOptions = (payload: Record<string, unknown>) => {
  const raw = payload.options
  if (!Array.isArray(raw)) return []

  return raw
    .map((option, index) => {
      if (!option || typeof option !== "object") return null
      const optionRecord = option as Record<string, unknown>
      const labelRaw = safeText(optionRecord.label)
      const textRaw = safeText(optionRecord.text)
      const imageUrlRaw = safeText(optionRecord.image_url ?? optionRecord.imageUrl)
      if (!labelRaw || (!textRaw && !imageUrlRaw)) return null
      return {
        id: `opt-${labelRaw.toUpperCase()}-${index}`,
        label: labelRaw.toUpperCase(),
        text: textRaw || null,
        image_url: imageUrlRaw || null,
      }
    })
    .filter(
      (
        option,
      ): option is { id: string; label: string; text: string | null; image_url: string | null } =>
        option !== null,
    )
}

const buildQuestionPreviewText = (payload: Record<string, unknown>) => {
  const support = safeText(payload.support_text)
  const stem = safeText(payload.text)
  if (!support) return stem
  if (!stem) return support
  if (stem.toLowerCase().includes(support.toLowerCase())) return stem
  return `${support}\n\n${stem}`
}

const toQuestionPreviewData = (candidate: AssistantQuestionCandidate): QuestionData => {
  const text = buildQuestionPreviewText(candidate.payload)
  return {
    id: candidate.id,
    type: safeText(candidate.payload.type) || null,
    text: text || "Sem enunciado",
    image_url: safeNullableText(candidate.payload.image_url ?? candidate.payload.imageUrl),
    options: parseCandidateOptions(candidate.payload),
  }
}

const toQuestionPreviewDataFromEditorForm = (candidateId: string, form: QuestionEditorForm): QuestionData => {
  const previewPayload = {
    support_text: form.support_text,
    text: form.text,
  }

  const options = form.options
    .map((option, index) => {
      const text = safeNullableText(option.text)
      const imageUrl = safeNullableText(option.image_url)
      if (!text && !imageUrl) return null
      return {
        id: `opt-${option.label}-${index}`,
        label: option.label,
        text,
        image_url: imageUrl,
      }
    })
    .filter(
      (
        option,
      ): option is { id: string; label: QuestionOptionLabel; text: string | null; image_url: string | null } =>
        option !== null,
    )

  return {
    id: candidateId,
    type: form.type,
    text: buildQuestionPreviewText(previewPayload) || "Sem enunciado",
    image_url: safeNullableText(form.image_url),
    options,
  }
}

const buildContestEditorForm = (candidate: AssistantContestCandidate): ContestEditorForm => ({
  title: safeText(candidate.payload.title),
  career_name: safeText(candidate.payload.career_name),
  exam_board_name: safeText(candidate.payload.exam_board_name),
  is_ai_generated: safeBoolean(candidate.payload.is_ai_generated ?? candidate.payload.is_generated_ai, false),
  area: safeText(candidate.payload.area),
  scope: safeText(candidate.payload.scope),
  level: safeText(candidate.payload.level),
  exam_date: safeText(candidate.payload.exam_date),
  registration_end: safeText(candidate.payload.registration_end),
  edital_url: safeText(candidate.payload.edital_url),
  steps_text: Array.isArray(candidate.payload.steps)
    ? candidate.payload.steps
        .map((item) => safeText(item))
        .filter((item) => item.length > 0)
        .join("\n")
    : "",
  subject_names: (() => {
    const candidates = Array.isArray(candidate.payload.subject_names)
      ? candidate.payload.subject_names
      : [candidate.payload.subject_name]
    const seen = new Set<string>()
    return candidates
      .map((item) => safeText(item))
      .filter((item) => item.length > 0)
      .filter((item) => {
        const key = item.toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
  })(),
})

const buildQuestionEditorForm = (candidate: AssistantQuestionCandidate): QuestionEditorForm => {
  const parsedOptions = parseCandidateOptions(candidate.payload)
  const optionMap = new Map<QuestionOptionLabel, { text: string; image_url: string }>()
  for (const option of parsedOptions) {
    if (QUESTION_OPTION_LABELS.includes(option.label as QuestionOptionLabel)) {
      optionMap.set(option.label as QuestionOptionLabel, {
        text: option.text ?? "",
        image_url: option.image_url ?? "",
      })
    }
  }

  const fallbackCorrect = safeText(candidate.payload.correct_label).toUpperCase()
  const normalizedCorrect =
    QUESTION_OPTION_LABELS.find((label) => label === fallbackCorrect) ??
    (parsedOptions[0]?.label as QuestionOptionLabel | undefined) ??
    "A"

  const rawDifficulty = safeText(candidate.payload.difficulty).toLowerCase()
  const difficulty: QuestionEditorForm["difficulty"] =
    rawDifficulty === "easy" || rawDifficulty === "facil"
      ? "easy"
      : rawDifficulty === "hard" || rawDifficulty === "dificil"
        ? "hard"
        : "medium"

  return {
    type: safeText(candidate.payload.type).toUpperCase() === "TF" ? "TF" : "MCQ",
    support_text: safeText(candidate.payload.support_text),
    text: safeText(candidate.payload.text),
    image_url: safeText(candidate.payload.image_url ?? candidate.payload.imageUrl),
    explanation: safeText(candidate.payload.explanation),
    correct_label: normalizedCorrect,
    options: QUESTION_OPTION_LABELS.map((label) => {
      const mapped = optionMap.get(label)
      return {
        label,
        text: mapped?.text ?? "",
        image_url: mapped?.image_url ?? "",
      }
    }),
    subject_name: safeText(candidate.payload.subject_name),
    exam_board_name: safeText(candidate.payload.exam_board_name),
    difficulty,
    selected_by_default: candidate.selected_by_default,
  }
}

const buildContestPreviewForRadar = (preview: AssistantPreviewResponse | null) => {
  const contest = preview?.contest_candidate
  if (!contest) return null
  const payload = contest.payload ?? {}
  const nowIso = new Date().toISOString()

  return {
    id: preview?.job_id ?? "assistant-preview",
    title: getPayloadText(payload, "title", "Concurso sem titulo"),
    image_url: null,
    is_featured: false,
    is_ai_generated: safeBoolean(payload.is_ai_generated ?? payload.is_generated_ai, false),
    career_id: null,
    career: {
      id: "assistant-preview-career",
      name: safeText(payload.career_name) || null,
      slug: null,
    },
    area: safeText(payload.area) || null,
    scope: safeText(payload.scope) || null,
    level: safeText(payload.level) || null,
    salary_min: null,
    salary_max: null,
    vacancies: null,
    exam_date: safeText(payload.exam_date) || null,
    exam_time: null,
    registration_end: safeText(payload.registration_end) || null,
    status: "open" as const,
    status_label: "Aberto",
    exam_board_id: null,
    exam_board: {
      id: "assistant-preview-board",
      name: safeText(payload.exam_board_name) || null,
    },
    subject_ids: [],
    steps: Array.isArray(payload.steps) ? payload.steps.filter((item): item is string => typeof item === "string") : [],
    edital_url: safeText(payload.edital_url) || null,
    exam_location_address: null,
    exam_location_zip: null,
    exam_location_street: null,
    exam_location_number: null,
    exam_location_complement: null,
    exam_location_city: null,
    exam_location_state: null,
    exam_location_url: null,
    rectification_url: null,
    final_result_url: null,
    is_favorite: false,
    alert: null,
    created_at: nowIso,
    updated_at: nowIso,
  }
}

const isPdfFile = (file: File) => {
  const fileType = file.type.trim().toLowerCase()
  if (fileType === "application/pdf") return true
  return file.name.trim().toLowerCase().endsWith(".pdf")
}

const getFileContentType = (file: File) => {
  const fileType = file.type.trim().toLowerCase()
  if (fileType === "application/pdf") return "application/pdf"
  return "application/pdf"
}

const statusLabels: Record<AssistantJobStatus, string> = {
  awaiting_upload: "Aguardando upload",
  queued: "Na fila",
  processing: "Processando",
  ready_for_review: "Pronto para revisao",
  publishing: "Publicando",
  published: "Publicado",
  failed: "Falhou",
  cancelled: "Cancelado",
}

const dedupeLabels: Record<AssistantDedupeStatus, string> = {
  new: "Novo",
  duplicate_exact: "Duplicado exato",
  duplicate_possible: "Possivel duplicado",
  blocked_no_evidence: "Bloqueado sem evidencia",
}

const renderStatusBadge = (status: AssistantJobStatus) => {
  if (status === "published") {
    return <Badge className="bg-[rgba(16,185,129,0.16)] text-[#047857]">{statusLabels[status]}</Badge>
  }
  if (status === "failed" || status === "cancelled") {
    return <Badge className="bg-[rgba(239,68,68,0.16)] text-[#B91C1C]">{statusLabels[status]}</Badge>
  }
  if (status === "ready_for_review") {
    return <Badge className="bg-[rgba(59,130,246,0.16)] text-[#1D4ED8]">{statusLabels[status]}</Badge>
  }
  return <Badge variant="secondary">{statusLabels[status]}</Badge>
}

const renderDedupeBadge = (status: AssistantDedupeStatus) => {
  if (status === "new") return <Badge className="bg-[rgba(16,185,129,0.16)] text-[#047857]">{dedupeLabels[status]}</Badge>
  if (status === "duplicate_exact") return <Badge className="bg-[rgba(245,158,11,0.16)] text-[#B45309]">{dedupeLabels[status]}</Badge>
  if (status === "blocked_no_evidence") return <Badge className="bg-[rgba(239,68,68,0.16)] text-[#B91C1C]">{dedupeLabels[status]}</Badge>
  return <Badge variant="outline">{dedupeLabels[status]}</Badge>
}

const EvidencePanel = ({ evidence }: { evidence: AssistantEvidenceMap }) => {
  const entries = flattenEvidence(evidence).slice(0, 8)
  if (!entries.length) {
    return <p className="text-xs text-muted">Sem evidencias registradas.</p>
  }

  return (
    <div className="space-y-2">
      {entries.map((item, index) => (
        <div
          key={`${item.field}-${item.ref.source_kind}-${item.ref.page}-${index}`}
          className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {item.field} | {item.ref.source_kind} p.{item.ref.page}
          </div>
          <p className="mt-1 text-xs text-text">{truncate(item.ref.quote, 180)}</p>
        </div>
      ))}
    </div>
  )
}

const CatalogTopicCard = ({
  title,
  subtitle,
  candidates,
  emptyMessage,
  onEditCandidate,
  onDeleteCandidate,
  isCandidateBusy,
  canManage,
}: {
  title: string
  subtitle: string
  candidates: AssistantCatalogCandidate[]
  emptyMessage: string
  onEditCandidate: (candidate: AssistantCatalogCandidate) => void
  onDeleteCandidate: (candidate: AssistantCatalogCandidate) => void
  isCandidateBusy: (candidateId: string) => boolean
  canManage: boolean
}) => (
  <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
    <div className="mb-3">
      <h4 className="text-sm font-semibold text-text">{title}</h4>
      <p className="text-xs text-muted">{subtitle}</p>
    </div>

    {candidates.length ? (
      <div className="space-y-3">
        {candidates.map((candidate) => (
          <div key={candidate.id} className="rounded-md border border-border bg-surface px-3 py-3">
            <div className="flex flex-wrap items-center gap-2">{renderDedupeBadge(candidate.dedupe_status)}</div>
            <div className="mt-2 flex items-start justify-between gap-2">
              <div className="text-sm text-text">{getPayloadText(candidate.payload, "name", "Sem nome")}</div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={!canManage || isCandidateBusy(candidate.id)}
                  onClick={() => onEditCandidate(candidate)}
                  aria-label="Editar item"
                  title="Editar"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-[#B91C1C] hover:text-[#B91C1C]"
                  disabled={!canManage || isCandidateBusy(candidate.id)}
                  onClick={() => onDeleteCandidate(candidate)}
                  aria-label="Excluir item"
                  title="Excluir"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {candidate.blocked_reason ? (
              <p className="mt-2 text-xs text-[rgba(185,28,28,1)]">{candidate.blocked_reason}</p>
            ) : null}
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-muted">Ver evidencias</summary>
              <div className="mt-2">
                <EvidencePanel evidence={candidate.evidence} />
              </div>
            </details>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-small text-muted">{emptyMessage}</p>
    )}
  </div>
)

const SummaryGrid = ({ summary }: { summary: Record<string, unknown> | null }) => {
  const entries = Object.entries(summary ?? {})
  if (!entries.length) {
    return <p className="text-small text-muted">Resumo indisponivel.</p>
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([key, value]) => (
        <div key={key} className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{key.replace(/_/g, " ")}</div>
          <div className="mt-1 text-sm font-semibold text-text">{String(value)}</div>
        </div>
      ))}
    </div>
  )
}

export function AssistantWizardPage() {
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)

  const [inputMode, setInputMode] = useState<AssistantInputMode>("pdf")
  const [editalFile, setEditalFile] = useState<File | null>(null)
  const [provaFiles, setProvaFiles] = useState<File[]>([])
  const [editalTextLabel, setEditalTextLabel] = useState("Edital")
  const [editalText, setEditalText] = useState("")
  const [provaTextItems, setProvaTextItems] = useState<AssistantTextProvaItem[]>([
    { id: createTextItemId(), label: "Prova 1", text: "" },
  ])
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState({ uploaded: 0, total: 0 })

  const [historyItems, setHistoryItems] = useState<AssistantJobHistoryItem[]>([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyJobBusy, setHistoryJobBusy] = useState<Record<string, boolean>>({})
  const [assistantMainTab, setAssistantMainTab] = useState<AssistantMainTab>("wizard")

  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [job, setJob] = useState<AssistantJobDetail | null>(null)
  const [jobError, setJobError] = useState<string | null>(null)
  const [jobEvents, setJobEvents] = useState<AssistantJobEventItem[]>([])
  const [isJobEventsLoading, setIsJobEventsLoading] = useState(false)
  const [jobEventsError, setJobEventsError] = useState<string | null>(null)
  const [jobEventsCodeFilter, setJobEventsCodeFilter] = useState("")
  const [jobEventsAppliedCodeFilter, setJobEventsAppliedCodeFilter] = useState("")

  const [preview, setPreview] = useState<AssistantPreviewResponse | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [confirmPhrase, setConfirmPhrase] = useState(ASSISTANT_CONFIRM_PHRASE)
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishSummary, setPublishSummary] = useState<Record<string, unknown> | null>(null)
  const [catalogCandidateBusy, setCatalogCandidateBusy] = useState<Record<string, boolean>>({})
  const [questionCandidateBusy, setQuestionCandidateBusy] = useState<Record<string, boolean>>({})

  const [isContestEditorOpen, setIsContestEditorOpen] = useState(false)
  const [isContestSaving, setIsContestSaving] = useState(false)
  const [contestEditorForm, setContestEditorForm] = useState<ContestEditorForm | null>(null)
  const [contestSubjectInputMode, setContestSubjectInputMode] = useState<ContestSubjectInputMode>("choice")
  const [contestSubjectsShortcutJson, setContestSubjectsShortcutJson] = useState("")
  const [contestSubjectJsonError, setContestSubjectJsonError] = useState<string | null>(null)
  const [contestSubjectSelectValue, setContestSubjectSelectValue] = useState("")
  const [contestSubjectLookupQuery, setContestSubjectLookupQuery] = useState("")
  const [contestSubjectLookupItems, setContestSubjectLookupItems] = useState<AdminSubjectListItem[]>([])
  const [contestSubjectLookupError, setContestSubjectLookupError] = useState<string | null>(null)
  const [isContestSubjectLookupLoading, setIsContestSubjectLookupLoading] = useState(false)
  const [contestSubjectCreateName, setContestSubjectCreateName] = useState("")
  const [isContestSubjectCreating, setIsContestSubjectCreating] = useState(false)

  const [isQuestionEditorOpen, setIsQuestionEditorOpen] = useState(false)
  const [isQuestionSaving, setIsQuestionSaving] = useState(false)
  const [editingQuestionCandidateId, setEditingQuestionCandidateId] = useState<string | null>(null)
  const [questionEditorForm, setQuestionEditorForm] = useState<QuestionEditorForm | null>(null)
  const questionImageInputRef = useRef<HTMLInputElement | null>(null)
  const questionOptionImageInputRefs = useRef<Record<QuestionOptionLabel, HTMLInputElement | null>>({
    A: null,
    B: null,
    C: null,
    D: null,
    E: null,
  })
  const [questionImageUploading, setQuestionImageUploading] = useState(false)
  const [questionImageError, setQuestionImageError] = useState<string | null>(null)
  const [questionOptionImageUploading, setQuestionOptionImageUploading] = useState<Record<QuestionOptionLabel, boolean>>(
    createQuestionOptionImageUploadState,
  )
  const [questionOptionImageErrors, setQuestionOptionImageErrors] = useState<Record<QuestionOptionLabel, string | null>>(
    createQuestionOptionImageErrorState,
  )
  const [subjectLookupQuery, setSubjectLookupQuery] = useState("")
  const [subjectLookupItems, setSubjectLookupItems] = useState<AdminSubjectListItem[]>([])
  const [subjectLookupError, setSubjectLookupError] = useState<string | null>(null)
  const [isSubjectLookupLoading, setIsSubjectLookupLoading] = useState(false)
  const [subjectCreateName, setSubjectCreateName] = useState("")
  const [isSubjectCreating, setIsSubjectCreating] = useState(false)

  useEffect(() => {
    setIsHydrated(true)
    const session = getStoredSession()
    const sessionToken = isSessionValid(session) ? session?.accessToken ?? null : null
    setToken(sessionToken)
    setRoleId(sessionToken ? getJwtRoleId(sessionToken) : null)
  }, [])

  const canUse = isHydrated && Boolean(token) && roleId === 5

  const loadHistory = useCallback(async () => {
    if (!canUse) return

    setIsHistoryLoading(true)
    setHistoryError(null)
    try {
      const data = await apiFetch<AssistantJobListResponse>("/admin/assistant/jobs?page=1&page_size=20")
      const items = Array.isArray(data.items) ? data.items : []
      setHistoryItems(items)
      setActiveJobId((current) => {
        if (current && items.some((item) => item.id === current)) return current
        return items[0]?.id ?? null
      })
    } catch (error) {
      setHistoryError(normalizeApiError(error, "Falha ao carregar historico de jobs."))
    } finally {
      setIsHistoryLoading(false)
    }
  }, [canUse])

  const loadJob = useCallback(async (jobId: string) => {
    setJobError(null)
    try {
      const data = await apiFetch<AssistantJobDetail>(`/admin/assistant/jobs/${jobId}`)
      setJob(data)
      setPublishSummary((current) => current ?? (data.publish_summary ?? null))
    } catch (error) {
      setJobError(normalizeApiError(error, "Falha ao carregar status do job."))
    }
  }, [])

  const loadPreview = useCallback(async (jobId: string) => {
    setPreviewError(null)
    try {
      const data = await apiFetch<AssistantPreviewResponse>(`/admin/assistant/jobs/${jobId}/preview`)
      setPreview(data)
    } catch (error) {
      setPreviewError(normalizeApiError(error, "Preview ainda nao disponivel."))
    }
  }, [])

  const loadJobEvents = useCallback(async (jobId: string, codeFilter?: string) => {
    setIsJobEventsLoading(true)
    setJobEventsError(null)
    try {
      const code = safeText(codeFilter)
      const query = new URLSearchParams({ limit: "300" })
      if (code) query.set("code", code)
      const data = await apiFetch<AssistantJobEventsResponse>(`/admin/assistant/jobs/${jobId}/events?${query.toString()}`)
      const items = Array.isArray(data.items) ? data.items : []
      setJobEvents(items)
    } catch (error) {
      setJobEventsError(normalizeApiError(error, "Falha ao carregar diagnostico do job."))
    } finally {
      setIsJobEventsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canUse) return
    void loadHistory()
  }, [canUse, loadHistory])

  useEffect(() => {
    if (!canUse || !activeJobId) return
    void loadJob(activeJobId)
  }, [activeJobId, canUse, loadJob])

  useEffect(() => {
    if (!canUse || !activeJobId) {
      setJobEvents([])
      setJobEventsError(null)
      return
    }
    void loadJobEvents(activeJobId, jobEventsAppliedCodeFilter)
  }, [activeJobId, canUse, jobEventsAppliedCodeFilter, loadJobEvents])

  useEffect(() => {
    if (!canUse || !activeJobId || !job) return

    const canLoadPreview =
      job.status === "ready_for_review" ||
      job.status === "publishing" ||
      job.status === "published" ||
      job.status === "failed"

    if (!canLoadPreview) {
      setPreview(null)
      return
    }

    void loadPreview(activeJobId)
  }, [activeJobId, canUse, job, loadPreview])

  useEffect(() => {
    if (!canUse || !activeJobId) return

    const status = job?.status
    const shouldPoll = !status || status === "queued" || status === "processing" || status === "publishing"
    if (!shouldPoll) return

    const timer = window.setInterval(() => {
      void loadJob(activeJobId)
    }, 5000)

    return () => {
      window.clearInterval(timer)
    }
  }, [activeJobId, canUse, job?.status, loadJob])

  useEffect(() => {
    if (!canUse || assistantMainTab !== "diagnostics" || !activeJobId) return

    const status = job?.status
    const shouldPoll = !status || status === "queued" || status === "processing" || status === "publishing"
    if (!shouldPoll) return

    const timer = window.setInterval(() => {
      void loadJobEvents(activeJobId, jobEventsAppliedCodeFilter)
    }, 5000)

    return () => {
      window.clearInterval(timer)
    }
  }, [activeJobId, assistantMainTab, canUse, job?.status, jobEventsAppliedCodeFilter, loadJobEvents])

  const previewStats = useMemo(() => {
    if (!preview) {
      return {
        catalogBlocked: 0,
        catalogDuplicate: 0,
        catalogVisibleTotal: 0,
        questionBlocked: 0,
        questionDuplicate: 0,
      }
    }

    const visibleCatalogCandidates = preview.catalog_candidates.filter(
      (item) => item.entity_type === "career" || item.entity_type === "subject",
    )
    const catalogBlocked = visibleCatalogCandidates.filter((item) => item.dedupe_status === "blocked_no_evidence").length
    const catalogDuplicate = visibleCatalogCandidates.filter((item) => item.dedupe_status === "duplicate_exact").length
    const questionBlocked = preview.question_candidates.filter((item) => item.dedupe_status === "blocked_no_evidence").length
    const questionDuplicate = preview.question_candidates.filter((item) => item.dedupe_status === "duplicate_exact").length

    return {
      catalogBlocked,
      catalogDuplicate,
      catalogVisibleTotal: visibleCatalogCandidates.length,
      questionBlocked,
      questionDuplicate,
    }
  }, [preview])

  const diagnosticStats = useMemo(() => {
    const snapshots = jobEvents.filter((event) => event.code === "assistant_job_extraction_context_snapshot")
    const latestInputStats = [...jobEvents]
      .reverse()
      .find((event) => event.code === "assistant_job_extraction_input_stats")

    const totalInputChars = snapshots.reduce((acc, event) => {
      const chars = Number((event.payload as Record<string, unknown>)?.input_chars)
      return acc + (Number.isFinite(chars) ? chars : 0)
    }, 0)

    return {
      totalEvents: jobEvents.length,
      snapshots: snapshots.length,
      totalInputChars,
      latestInputStats: latestInputStats?.payload ?? null,
    }
  }, [jobEvents])

  const catalogByTopic = useMemo(() => {
    const candidates = preview?.catalog_candidates ?? []
    return {
      professions: candidates.filter((candidate) => candidate.entity_type === "career"),
      subjects: candidates.filter(
        (candidate) => candidate.entity_type === "subject" && candidate.dedupe_status !== "duplicate_exact",
      ),
    }
  }, [preview])
  const canManageCatalogCandidates = job?.status === "ready_for_review"

  const subjectContextOptions = useMemo(() => {
    const normalized = new Map<string, AssistantSubjectContextOption>()
    const rawOptions = Array.isArray(preview?.subject_context_options) ? preview?.subject_context_options : []
    const catalogSubjects = (preview?.catalog_candidates ?? []).filter(
      (candidate) => candidate.entity_type === "subject" && candidate.dedupe_status !== "duplicate_exact",
    )

    const upsertOption = (payload: { name: string; slug: string; subject_db_match: AssistantSubjectContextOption["subject_db_match"] }) => {
      const key = payload.name.toLowerCase()
      const current = normalized.get(key)
      if (!current) {
        normalized.set(key, payload)
        return
      }
      normalized.set(key, {
        ...current,
        slug: current.slug || payload.slug,
        subject_db_match: current.subject_db_match ?? payload.subject_db_match ?? null,
      })
    }

    for (const candidate of catalogSubjects) {
      const name = getPayloadText(candidate.payload, "name", "")
      if (!name) continue
      const slug = safeText(candidate.payload.slug) || name.toLowerCase().replace(/\s+/g, "-")
      upsertOption({
        name,
        slug,
        subject_db_match: null,
      })
    }

    const hasCatalogSubjects = normalized.size > 0

    for (const option of rawOptions) {
      const name = safeText(option?.name)
      const slug = safeText(option?.slug)
      if (!name || !slug) continue
      if (hasCatalogSubjects && !normalized.has(name.toLowerCase())) continue
      upsertOption({
        name,
        slug,
        subject_db_match: option?.subject_db_match ?? null,
      })
    }

    if (!hasCatalogSubjects) {
      for (const candidate of preview?.question_candidates ?? []) {
        const name = getPayloadText(candidate.payload, "subject_name", "")
        if (!name) continue
        const slug = safeText(candidate.payload.subject_slug) || name.toLowerCase().replace(/\s+/g, "-")
        upsertOption({
          name,
          slug,
          subject_db_match: candidate.subject_db_match ?? null,
        })
      }
    }

    return Array.from(normalized.values()).sort((left, right) => left.name.localeCompare(right.name, "pt-BR"))
  }, [preview])

  const contestCandidateSubjectOptions = useMemo(() => {
    const normalized = new Map<string, string>()
    for (const option of subjectContextOptions) {
      const key = option.name.toLowerCase()
      if (!normalized.has(key)) normalized.set(key, option.name)
    }
    return Array.from(normalized.values()).sort((left, right) => left.localeCompare(right, "pt-BR"))
  }, [subjectContextOptions])

  const questionEditorSubjectOptions = useMemo(() => {
    const normalized = new Map<string, AssistantSubjectContextOption>()

    for (const option of subjectContextOptions) {
      const key = option.name.toLowerCase()
      if (!normalized.has(key)) normalized.set(key, option)
    }

    const currentSubject = safeText(questionEditorForm?.subject_name)
    if (currentSubject) {
      const key = currentSubject.toLowerCase()
      if (!normalized.has(key)) {
        normalized.set(key, {
          name: currentSubject,
          slug: currentSubject.toLowerCase().replace(/\s+/g, "-"),
          subject_db_match: null,
        })
      }
    }

    return Array.from(normalized.values()).sort((left, right) => left.name.localeCompare(right.name, "pt-BR"))
  }, [questionEditorForm?.subject_name, subjectContextOptions])
  const isQuestionEditorAnyImageUploading = useMemo(
    () => questionImageUploading || QUESTION_OPTION_LABELS.some((label) => questionOptionImageUploading[label]),
    [questionImageUploading, questionOptionImageUploading],
  )

  const radarContestPreview = useMemo(() => buildContestPreviewForRadar(preview), [preview])

  const isCatalogCandidateBusy = useCallback(
    (candidateId: string) => Boolean(catalogCandidateBusy[candidateId]),
    [catalogCandidateBusy],
  )

  const isQuestionCandidateBusy = useCallback(
    (candidateId: string) => Boolean(questionCandidateBusy[candidateId]),
    [questionCandidateBusy],
  )

  const handleEditCatalogCandidate = useCallback(
    async (candidate: AssistantCatalogCandidate) => {
      if (!activeJobId) return
      const currentName = getPayloadText(candidate.payload, "name", "")
      const nextName = window.prompt("Editar nome do item:", currentName)?.trim()
      if (!nextName || nextName === currentName) return

      setCatalogCandidateBusy((current) => ({ ...current, [candidate.id]: true }))
      setPreviewError(null)
      try {
        await apiFetch(`/admin/assistant/jobs/${activeJobId}/catalog-candidates/${candidate.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: nextName }),
        })
        await loadPreview(activeJobId)
      } catch (error) {
        setPreviewError(normalizeApiError(error, "Falha ao editar item de catálogo."))
      } finally {
        setCatalogCandidateBusy((current) => ({ ...current, [candidate.id]: false }))
      }
    },
    [activeJobId, loadPreview],
  )

  const handleDeleteCatalogCandidate = useCallback(
    async (candidate: AssistantCatalogCandidate) => {
      if (!activeJobId) return
      const itemName = getPayloadText(candidate.payload, "name", "item")
      const confirmed = window.confirm(`Excluir \"${itemName}\" da lista candidata?`)
      if (!confirmed) return

      setCatalogCandidateBusy((current) => ({ ...current, [candidate.id]: true }))
      setPreviewError(null)
      try {
        await apiFetch(`/admin/assistant/jobs/${activeJobId}/catalog-candidates/${candidate.id}`, {
          method: "DELETE",
        })
        await loadPreview(activeJobId)
      } catch (error) {
        setPreviewError(normalizeApiError(error, "Falha ao excluir item de catálogo."))
      } finally {
        setCatalogCandidateBusy((current) => ({ ...current, [candidate.id]: false }))
      }
    },
    [activeJobId, loadPreview],
  )

  const handleOpenContestEditor = useCallback(() => {
    if (!preview?.contest_candidate) return
    const form = buildContestEditorForm(preview.contest_candidate)
    setContestEditorForm(form)
    setContestSubjectInputMode("choice")
    setContestSubjectsShortcutJson(JSON.stringify(form.subject_names, null, 2))
    setContestSubjectJsonError(null)
    setContestSubjectSelectValue("")
    setContestSubjectLookupQuery("")
    setContestSubjectLookupItems([])
    setContestSubjectLookupError(null)
    setIsContestSubjectLookupLoading(false)
    setContestSubjectCreateName("")
    setIsContestSubjectCreating(false)
    setIsContestEditorOpen(true)
  }, [preview?.contest_candidate])

  const handleAddContestSubjectByName = useCallback((subjectName: string) => {
    const nextSubject = subjectName.trim()
    if (!nextSubject) return

    setContestEditorForm((current) => {
      if (!current) return current
      const exists = current.subject_names.some((item) => item.toLowerCase() === nextSubject.toLowerCase())
      if (exists) return current
      return {
        ...current,
        subject_names: [...current.subject_names, nextSubject],
      }
    })
  }, [])

  const handleAddContestSubject = useCallback(() => {
    const nextSubject = contestSubjectSelectValue.trim()
    if (!nextSubject) return
    handleAddContestSubjectByName(nextSubject)
    setContestSubjectSelectValue("")
  }, [contestSubjectSelectValue, handleAddContestSubjectByName])

  const handleRemoveContestSubject = useCallback((subjectName: string) => {
    setContestEditorForm((current) => {
      if (!current) return current
      return {
        ...current,
        subject_names: current.subject_names.filter((item) => item.toLowerCase() !== subjectName.toLowerCase()),
      }
    })
  }, [])

  const handleApplyContestSubjectsShortcutJson = useCallback(() => {
    const parsed = parseContestSubjectsShortcutJson(contestSubjectsShortcutJson)
    if (parsed.error) {
      setContestSubjectJsonError(parsed.error)
      return
    }

    setContestSubjectJsonError(null)
    setPreviewError(null)
    setContestEditorForm((current) => (current ? { ...current, subject_names: parsed.subjects } : current))
    setContestSubjectCreateName(parsed.subjects[0] ?? "")
    setContestSubjectLookupQuery(parsed.subjects[0] ?? "")
  }, [contestSubjectsShortcutJson])

  const handleSaveContestEditor = useCallback(async () => {
    if (!activeJobId || !contestEditorForm) return

    const subjectNames = contestEditorForm.subject_names
      .map((value) => value.trim())
      .filter((value) => value.length > 0)

    if (!contestEditorForm.title.trim()) {
      setPreviewError("Informe o titulo do concurso.")
      return
    }
    if (!contestEditorForm.career_name.trim()) {
      setPreviewError("Informe a profissao/carreira do concurso.")
      return
    }
    if (!contestEditorForm.exam_board_name.trim()) {
      setPreviewError("Informe a banca do concurso.")
      return
    }
    if (!subjectNames.length) {
      setPreviewError("Informe ao menos uma materia para o concurso.")
      return
    }

    setIsContestSaving(true)
    setPreviewError(null)
    try {
      await apiFetch(`/admin/assistant/jobs/${activeJobId}/contest-candidate`, {
        method: "PATCH",
        body: JSON.stringify({
          title: contestEditorForm.title.trim(),
          career_name: contestEditorForm.career_name.trim(),
          exam_board_name: contestEditorForm.exam_board_name.trim(),
          is_ai_generated: contestEditorForm.is_ai_generated,
          area: safeNullableText(contestEditorForm.area),
          scope: safeNullableText(contestEditorForm.scope),
          level: safeNullableText(contestEditorForm.level),
          exam_date: safeNullableText(contestEditorForm.exam_date),
          registration_end: safeNullableText(contestEditorForm.registration_end),
          edital_url: safeNullableText(contestEditorForm.edital_url),
          steps: contestEditorForm.steps_text
            .split(/\n+/)
            .map((value) => value.trim())
            .filter((value) => value.length > 0),
          subject_names: subjectNames,
        }),
      })
      await Promise.all([loadPreview(activeJobId), loadJob(activeJobId)])
      setIsContestEditorOpen(false)
    } catch (error) {
      setPreviewError(normalizeApiError(error, "Falha ao atualizar concurso candidato."))
    } finally {
      setIsContestSaving(false)
    }
  }, [activeJobId, contestEditorForm, loadJob, loadPreview])

  const loadContestSubjectLookup = useCallback(async (queryValue: string) => {
    const trimmed = queryValue.trim()
    if (!trimmed) {
      setContestSubjectLookupItems([])
      setContestSubjectLookupError(null)
      return
    }

    setIsContestSubjectLookupLoading(true)
    setContestSubjectLookupError(null)
    try {
      const data = await apiFetch<AdminSubjectListResponse>(`/admin/subjects?q=${encodeURIComponent(trimmed)}`)
      setContestSubjectLookupItems(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      setContestSubjectLookupError(normalizeApiError(error, "Falha ao buscar materias existentes."))
    } finally {
      setIsContestSubjectLookupLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isContestEditorOpen) return

    const query = contestSubjectLookupQuery.trim()
    if (!query) {
      setContestSubjectLookupItems([])
      setContestSubjectLookupError(null)
      setIsContestSubjectLookupLoading(false)
      return
    }

    const timer = window.setTimeout(() => {
      void loadContestSubjectLookup(query)
    }, 250)

    return () => {
      window.clearTimeout(timer)
    }
  }, [contestSubjectLookupQuery, isContestEditorOpen, loadContestSubjectLookup])

  const handleAssociateContestLookupSubject = useCallback(
    (subjectName: string) => {
      handleAddContestSubjectByName(subjectName)
      setContestSubjectLookupQuery(subjectName)
      setContestSubjectCreateName(subjectName)
    },
    [handleAddContestSubjectByName],
  )

  const handleCreateAndAssociateContestSubject = useCallback(async () => {
    const nextName = contestSubjectCreateName.trim()
    if (!nextName) {
      setContestSubjectLookupError("Digite o nome da materia para criar.")
      return
    }

    setIsContestSubjectCreating(true)
    setContestSubjectLookupError(null)
    try {
      const response = await apiFetch<{ item?: AdminSubjectListItem }>("/admin/subjects", {
        method: "POST",
        body: JSON.stringify({ name: nextName }),
      })
      const createdName = safeText(response?.item?.name) || nextName
      handleAddContestSubjectByName(createdName)
      setContestSubjectLookupQuery(createdName)
      setContestSubjectCreateName(createdName)
      await loadContestSubjectLookup(createdName)
    } catch (error) {
      setContestSubjectLookupError(normalizeApiError(error, "Falha ao criar materia."))
    } finally {
      setIsContestSubjectCreating(false)
    }
  }, [contestSubjectCreateName, handleAddContestSubjectByName, loadContestSubjectLookup])

  const loadSubjectLookup = useCallback(async (queryValue: string) => {
    const trimmed = queryValue.trim()
    if (!trimmed) {
      setSubjectLookupItems([])
      setSubjectLookupError(null)
      return
    }

    setIsSubjectLookupLoading(true)
    setSubjectLookupError(null)
    try {
      const data = await apiFetch<AdminSubjectListResponse>(`/admin/subjects?q=${encodeURIComponent(trimmed)}`)
      setSubjectLookupItems(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      setSubjectLookupError(normalizeApiError(error, "Falha ao buscar materias existentes."))
    } finally {
      setIsSubjectLookupLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isQuestionEditorOpen) return

    const query = subjectLookupQuery.trim()
    if (!query) {
      setSubjectLookupItems([])
      setSubjectLookupError(null)
      setIsSubjectLookupLoading(false)
      return
    }

    const timer = window.setTimeout(() => {
      void loadSubjectLookup(query)
    }, 250)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isQuestionEditorOpen, loadSubjectLookup, subjectLookupQuery])

  const handleAssociateLookupSubject = useCallback((subjectName: string) => {
    setQuestionEditorForm((current) => (current ? { ...current, subject_name: subjectName } : current))
    setSubjectLookupQuery(subjectName)
    setSubjectCreateName(subjectName)
  }, [])

  const handleCreateAndAssociateSubject = useCallback(async () => {
    const nextName = subjectCreateName.trim()
    if (!nextName) {
      setSubjectLookupError("Digite o nome da materia para criar.")
      return
    }

    setIsSubjectCreating(true)
    setSubjectLookupError(null)
    try {
      const response = await apiFetch<{ item?: AdminSubjectListItem }>("/admin/subjects", {
        method: "POST",
        body: JSON.stringify({ name: nextName }),
      })
      const createdName = safeText(response?.item?.name) || nextName
      setQuestionEditorForm((current) => (current ? { ...current, subject_name: createdName } : current))
      setSubjectLookupQuery(createdName)
      setSubjectCreateName(createdName)
      await loadSubjectLookup(createdName)
    } catch (error) {
      setSubjectLookupError(normalizeApiError(error, "Falha ao criar materia."))
    } finally {
      setIsSubjectCreating(false)
    }
  }, [loadSubjectLookup, subjectCreateName])

  const handleOpenQuestionEditor = useCallback((candidate: AssistantQuestionCandidate) => {
    const initialSubject = getPayloadText(candidate.payload, "subject_name", "")
    setEditingQuestionCandidateId(candidate.id)
    setQuestionEditorForm(buildQuestionEditorForm(candidate))
    setQuestionImageError(null)
    setQuestionImageUploading(false)
    setQuestionOptionImageUploading(createQuestionOptionImageUploadState())
    setQuestionOptionImageErrors(createQuestionOptionImageErrorState())
    setSubjectLookupQuery(initialSubject)
    setSubjectLookupItems([])
    setSubjectLookupError(null)
    setSubjectCreateName(initialSubject)
    setIsQuestionEditorOpen(true)
  }, [])

  const handleQuestionImageChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setQuestionImageError(null)
    setQuestionImageUploading(true)
    try {
      const result = await uploadAdminImage(file, "questions")
      setQuestionEditorForm((current) => (current ? { ...current, image_url: result.full.url } : current))
    } catch (error) {
      setQuestionImageError(normalizeApiError(error, "Falha ao enviar imagem da questao."))
    } finally {
      setQuestionImageUploading(false)
      if (event.target) event.target.value = ""
    }
  }, [])

  const handleClearQuestionImage = useCallback(() => {
    setQuestionEditorForm((current) => (current ? { ...current, image_url: "" } : current))
    setQuestionImageError(null)
    if (questionImageInputRef.current) {
      questionImageInputRef.current.value = ""
    }
  }, [])

  const handleQuestionOptionImageChange = useCallback(async (label: QuestionOptionLabel, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setQuestionOptionImageErrors((current) => ({ ...current, [label]: null }))
    setQuestionOptionImageUploading((current) => ({ ...current, [label]: true }))
    try {
      const result = await uploadAdminImage(file, "questions/options")
      setQuestionEditorForm((current) => {
        if (!current) return current
        const nextOptions = current.options.map((option) =>
          option.label === label ? { ...option, image_url: result.full.url } : option,
        )
        return { ...current, options: nextOptions }
      })
    } catch (error) {
      setQuestionOptionImageErrors((current) => ({
        ...current,
        [label]: normalizeApiError(error, `Falha ao enviar imagem da alternativa ${label}.`),
      }))
    } finally {
      setQuestionOptionImageUploading((current) => ({ ...current, [label]: false }))
      if (event.target) event.target.value = ""
    }
  }, [])

  const handleClearQuestionOptionImage = useCallback((label: QuestionOptionLabel) => {
    setQuestionEditorForm((current) => {
      if (!current) return current
      const nextOptions = current.options.map((option) => (option.label === label ? { ...option, image_url: "" } : option))
      return { ...current, options: nextOptions }
    })
    setQuestionOptionImageErrors((current) => ({ ...current, [label]: null }))
    const input = questionOptionImageInputRefs.current[label]
    if (input) {
      input.value = ""
    }
  }, [])

  const handleSaveQuestionEditor = useCallback(async () => {
    if (!activeJobId || !editingQuestionCandidateId || !questionEditorForm) return
    const candidateId = editingQuestionCandidateId

    const normalizedText = questionEditorForm.text.trim()
    const normalizedSubject = questionEditorForm.subject_name.trim()
    const normalizedBoard = questionEditorForm.exam_board_name.trim()
    const nonEmptyOptions = questionEditorForm.options
      .map((option) => ({
        label: option.label,
        text: option.text.trim(),
        image_url: option.image_url.trim(),
      }))
      .filter((option) => option.text.length > 0 || option.image_url.length > 0)

    if (!normalizedText) {
      setPreviewError("Informe o enunciado da questao.")
      return
    }
    if (!normalizedSubject) {
      setPreviewError("Selecione uma materia para a questao.")
      return
    }
    if (!normalizedBoard) {
      setPreviewError("Informe a banca da questao.")
      return
    }
    if (nonEmptyOptions.length < 2) {
      setPreviewError("Informe ao menos 2 alternativas para a questao (texto ou imagem).")
      return
    }
    if (!nonEmptyOptions.some((option) => option.label === questionEditorForm.correct_label)) {
      setPreviewError("A alternativa correta precisa existir na lista de alternativas.")
      return
    }

    setIsQuestionSaving(true)
    setQuestionCandidateBusy((current) => ({ ...current, [candidateId]: true }))
    setPreviewError(null)
    try {
      await apiFetch(`/admin/assistant/jobs/${activeJobId}/question-candidates/${candidateId}`, {
        method: "PATCH",
        body: JSON.stringify({
          type: questionEditorForm.type,
          support_text: safeNullableText(questionEditorForm.support_text),
          text: normalizedText,
          image_url: safeNullableText(questionEditorForm.image_url),
          explanation: safeNullableText(questionEditorForm.explanation),
          correct_label: questionEditorForm.correct_label,
          options: nonEmptyOptions.map((option) => ({
            label: option.label,
            ...(option.text ? { text: option.text } : {}),
            ...(option.image_url ? { image_url: option.image_url } : {}),
          })),
          subject_name: normalizedSubject,
          exam_board_name: normalizedBoard,
          difficulty: questionEditorForm.difficulty,
          selected_by_default: questionEditorForm.selected_by_default,
        }),
      })
      await Promise.all([loadPreview(activeJobId), loadJob(activeJobId)])
      setIsQuestionEditorOpen(false)
      setEditingQuestionCandidateId(null)
    } catch (error) {
      setPreviewError(normalizeApiError(error, "Falha ao atualizar questao candidata."))
    } finally {
      setIsQuestionSaving(false)
      setQuestionCandidateBusy((current) => ({ ...current, [candidateId]: false }))
    }
  }, [activeJobId, editingQuestionCandidateId, loadJob, loadPreview, questionEditorForm])

  const handleDeleteQuestionCandidate = useCallback(
    async (candidate: AssistantQuestionCandidate) => {
      if (!activeJobId) return
      const stem = getPayloadText(candidate.payload, "text", "questao")
      const excerpt = stem.length > 80 ? `${stem.slice(0, 80)}...` : stem
      const confirmed = window.confirm(`Excluir a questao candidata "${excerpt}"?`)
      if (!confirmed) return

      setQuestionCandidateBusy((current) => ({ ...current, [candidate.id]: true }))
      setPreviewError(null)
      try {
        await apiFetch(`/admin/assistant/jobs/${activeJobId}/question-candidates/${candidate.id}`, {
          method: "DELETE",
        })
        if (editingQuestionCandidateId === candidate.id) {
          setIsQuestionEditorOpen(false)
          setEditingQuestionCandidateId(null)
          setQuestionEditorForm(null)
        }
        await Promise.all([loadPreview(activeJobId), loadJob(activeJobId)])
      } catch (error) {
        setPreviewError(normalizeApiError(error, "Falha ao excluir questao candidata."))
      } finally {
        setQuestionCandidateBusy((current) => ({ ...current, [candidate.id]: false }))
      }
    },
    [activeJobId, editingQuestionCandidateId, loadJob, loadPreview],
  )

  const handleQuickChangeQuestionSubject = useCallback(
    async (candidateId: string, nextSubjectName: string) => {
      if (!activeJobId || !nextSubjectName.trim()) return
      setQuestionCandidateBusy((current) => ({ ...current, [candidateId]: true }))
      setPreviewError(null)
      try {
        await apiFetch(`/admin/assistant/jobs/${activeJobId}/question-candidates/${candidateId}`, {
          method: "PATCH",
          body: JSON.stringify({
            subject_name: nextSubjectName.trim(),
          }),
        })
        await loadPreview(activeJobId)
      } catch (error) {
        setPreviewError(normalizeApiError(error, "Falha ao atualizar materia da questao."))
      } finally {
        setQuestionCandidateBusy((current) => ({ ...current, [candidateId]: false }))
      }
    },
    [activeJobId, loadPreview],
  )

  const handleSelectEdital = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setEditalFile(null)
      return
    }
    if (!isPdfFile(file)) {
      setFormError("Edital precisa ser PDF.")
      event.target.value = ""
      return
    }
    setFormError(null)
    setEditalFile(file)
  }

  const handleSelectProvas = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    if (!selected.length) {
      setProvaFiles([])
      return
    }

    const invalid = selected.find((file) => !isPdfFile(file))
    if (invalid) {
      setFormError("Todas as provas precisam ser PDF.")
      event.target.value = ""
      return
    }

    if (selected.length > 5) {
      setFormError("Limite de 5 provas por job.")
      setProvaFiles(selected.slice(0, 5))
      return
    }

    setFormError(null)
    setProvaFiles(selected)
  }

  const handleRemoveProva = (index: number) => {
    setProvaFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }

  const handleAddTextProva = () => {
    setProvaTextItems((current) => {
      if (current.length >= 5) return current
      return [
        ...current,
        {
          id: createTextItemId(),
          label: `Prova ${current.length + 1}`,
          text: "",
        },
      ]
    })
  }

  const handleRemoveTextProva = (id: string) => {
    setProvaTextItems((current) => (current.length <= 1 ? current : current.filter((item) => item.id !== id)))
  }

  const handleUpdateTextProva = (id: string, patch: Partial<AssistantTextProvaItem>) => {
    setProvaTextItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item
        return {
          ...item,
          ...patch,
        }
      }),
    )
  }

  const resetTextInput = () => {
    setEditalTextLabel("Edital")
    setEditalText("")
    setProvaTextItems([{ id: createTextItemId(), label: "Prova 1", text: "" }])
  }

  const handleCreateAndStart = async () => {
    if (!canUse) return

    setIsSubmitting(true)
    setFormError(null)
    setJobError(null)
    setPreviewError(null)
    setPublishSummary(null)

    try {
      let createResponse: AssistantCreateJobResponse

      if (inputMode === "text") {
        const provaCount = provaTextItems.length
        if (provaCount < 1 || provaCount > 5) {
          setFormError("Adicione de 1 a 5 blocos de prova.")
          return
        }
        if (!editalText.trim()) {
          setFormError("Preencha o bloco de texto do edital.")
          return
        }

        const cleanedProvas = provaTextItems.map((item) => ({
          id: item.id,
          label: item.label.trim() || "Prova",
          text: item.text.trim(),
        }))

        const emptyProva = cleanedProvas.find((item) => !item.text)
        if (emptyProva) {
          setFormError("Todos os blocos de prova precisam ter texto.")
          return
        }

        const blocks: AssistantTextBlockInput[] = [
          {
            kind: "EDITAL",
            label: editalTextLabel.trim() || "Edital",
            text: editalText.trim(),
          },
          ...cleanedProvas.map((item) => ({
            kind: "PROVA" as const,
            label: item.label,
            text: item.text,
          })),
        ]

        createResponse = await apiFetch<AssistantCreateJobResponse>("/admin/assistant/jobs/text", {
          method: "POST",
          body: JSON.stringify({ blocks }),
        })
        setUploadProgress({ uploaded: 0, total: 0 })
        resetTextInput()
      } else {
        if (!editalFile) {
          setFormError("Selecione 1 edital em PDF.")
          return
        }
        if (provaFiles.length < 1 || provaFiles.length > 5) {
          setFormError("Selecione de 1 a 5 provas em PDF.")
          return
        }

        const allFiles = [editalFile, ...provaFiles]
        const manifest: AssistantUploadManifestFile[] = [
          {
            kind: "EDITAL",
            file_name: editalFile.name,
            content_type: getFileContentType(editalFile),
            size_bytes: editalFile.size,
          },
          ...provaFiles.map((file) => ({
            kind: "PROVA" as const,
            file_name: file.name,
            content_type: getFileContentType(file),
            size_bytes: file.size,
          })),
        ]

        setUploadProgress({ uploaded: 0, total: allFiles.length })
        createResponse = await apiFetch<AssistantCreateJobResponse>("/admin/assistant/jobs", {
          method: "POST",
          body: JSON.stringify({ files: manifest }),
        })

        if (!Array.isArray(createResponse.uploads) || createResponse.uploads.length !== allFiles.length) {
          throw new Error("Resposta de upload invalida.")
        }

        for (let index = 0; index < allFiles.length; index += 1) {
          const uploadTarget = createResponse.uploads[index]
          const file = allFiles[index]

          await apiFetch(`/admin/assistant/jobs/${createResponse.job_id}/files/${uploadTarget.file_id}/upload`, {
            method: "PUT",
            headers: {
              "Content-Type": uploadTarget.content_type || "application/pdf",
            },
            body: file,
          })

          setUploadProgress((current) => ({ ...current, uploaded: index + 1 }))
        }

        await apiFetch(`/admin/assistant/jobs/${createResponse.job_id}/start`, {
          method: "POST",
        })
      }

      setActiveJobId(createResponse.job_id)
      setJob(null)
      setPreview(null)
      setConfirmPhrase(ASSISTANT_CONFIRM_PHRASE)
      setEditalFile(null)
      setProvaFiles([])
      setUploadProgress({ uploaded: 0, total: 0 })

      await loadHistory()
      await loadJob(createResponse.job_id)
    } catch (error) {
      setFormError(normalizeApiError(error, "Nao foi possivel iniciar o job."))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleOpenHistoryJob = async (jobId: string) => {
    setActiveJobId(jobId)
    setPreview(null)
    setPublishSummary(null)
    await loadJob(jobId)
  }

  const handleDeleteHistoryJob = useCallback(
    async (jobId: string) => {
      const confirmed = window.confirm("Tem certeza que deseja excluir este job e todos os dados relacionados?")
      if (!confirmed) return

      setHistoryJobBusy((current) => ({ ...current, [jobId]: true }))
      setHistoryError(null)
      setPreviewError(null)

      const isDeletingActive = activeJobId === jobId
      if (isDeletingActive) {
        setActiveJobId(null)
        setJob(null)
        setPreview(null)
        setPublishSummary(null)
        setIsContestEditorOpen(false)
        setContestEditorForm(null)
        setIsQuestionEditorOpen(false)
        setQuestionEditorForm(null)
        setEditingQuestionCandidateId(null)
      }

      try {
        await apiFetch(`/admin/assistant/jobs/${jobId}`, { method: "DELETE" })
        await loadHistory()
      } catch (error) {
        setHistoryError(normalizeApiError(error, "Falha ao excluir job."))
      } finally {
        setHistoryJobBusy((current) => ({ ...current, [jobId]: false }))
      }
    },
    [activeJobId, loadHistory],
  )

  const handlePublish = async () => {
    if (!activeJobId || !job) return
    if (confirmPhrase.trim().toUpperCase() !== ASSISTANT_CONFIRM_PHRASE) {
      setPreviewError(`Digite exatamente: ${ASSISTANT_CONFIRM_PHRASE}`)
      return
    }

    setIsPublishing(true)
    setPreviewError(null)
    try {
      const response = await apiFetch<AssistantPublishResponse>(`/admin/assistant/jobs/${activeJobId}/publish`, {
        method: "POST",
        body: JSON.stringify({ confirm_phrase: confirmPhrase.trim() }),
      })
      setPublishSummary(response.summary ?? {})
      await loadJob(activeJobId)
      await loadPreview(activeJobId)
      await loadHistory()
    } catch (error) {
      setPreviewError(normalizeApiError(error, "Falha ao publicar em producao."))
    } finally {
      setIsPublishing(false)
    }
  }

  const handleApplyJobEventsFilter = () => {
    setJobEventsAppliedCodeFilter(safeText(jobEventsCodeFilter))
  }

  const handleClearJobEventsFilter = () => {
    setJobEventsCodeFilter("")
    setJobEventsAppliedCodeFilter("")
  }

  const handleRefreshJobEvents = () => {
    if (!activeJobId) return
    void loadJobEvents(activeJobId, jobEventsAppliedCodeFilter)
  }

  return (
    <div className="min-h-[calc(100vh-80px)]">
      <main className="mx-auto w-full max-w-7xl px-6 py-8">
        <div className="mb-6">
          <p className="text-small text-muted">
            Envio por PDF ou texto (1 edital + ate 5 provas), processamento assincrono e publicacao com evidencia obrigatoria.
          </p>
        </div>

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
          <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
            <div className="space-y-6">
              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-text">Visao principal</h2>
                    {activeJobId ? (
                      <Badge variant="outline" className="bg-transparent">
                        Job ativo: {truncate(activeJobId, 24)}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={assistantMainTab === "wizard" ? "default" : "outline"}
                      onClick={() => setAssistantMainTab("wizard")}
                    >
                      Fluxo de publicacao
                    </Button>
                    <Button
                      type="button"
                      variant={assistantMainTab === "diagnostics" ? "default" : "outline"}
                      onClick={() => setAssistantMainTab("diagnostics")}
                    >
                      Diagnostico do job
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {assistantMainTab === "wizard" ? (
                <>
              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-5 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-h5 text-text">1. Entrada de dados</h2>
                      <p className="text-small text-muted">
                        Escolha entre upload de PDF ou colagem de texto (1 edital e 1 a 5 provas).
                      </p>
                    </div>
                    <Badge variant="outline" className="bg-transparent text-muted">
                      Limite total: 400 paginas
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={inputMode === "pdf" ? "default" : "outline"}
                      onClick={() => {
                        setInputMode("pdf")
                        setFormError(null)
                      }}
                      disabled={isSubmitting}
                    >
                      Modo PDF
                    </Button>
                    <Button
                      type="button"
                      variant={inputMode === "text" ? "default" : "outline"}
                      onClick={() => {
                        setInputMode("text")
                        setFormError(null)
                      }}
                      disabled={isSubmitting}
                    >
                      Modo texto
                    </Button>
                  </div>

                  {inputMode === "pdf" ? (
                    <div key="assistant-mode-pdf" className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="assistant-edital">Edital (obrigatorio)</Label>
                        <Input id="assistant-edital" type="file" accept="application/pdf" onChange={handleSelectEdital} />
                        <p className="text-xs text-muted">1 arquivo PDF.</p>
                        {editalFile ? (
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-xs text-text">
                            {editalFile.name} ({formatFileSize(editalFile.size)})
                          </div>
                        ) : null}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="assistant-provas">Provas (1 a 5 arquivos)</Label>
                        <Input
                          id="assistant-provas"
                          type="file"
                          accept="application/pdf"
                          multiple
                          onChange={handleSelectProvas}
                        />
                        <p className="text-xs text-muted">Pode selecionar varios PDFs de uma vez.</p>
                        {provaFiles.length ? (
                          <div className="space-y-2">
                            {provaFiles.map((file, index) => (
                              <div
                                key={`${file.name}-${file.size}-${index}`}
                                className="flex items-center justify-between gap-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2"
                              >
                                <div className="min-w-0 text-xs text-text">
                                  <p className="truncate">{file.name}</p>
                                  <p className="text-muted">{formatFileSize(file.size)}</p>
                                </div>
                                <Button variant="ghost" size="sm" onClick={() => handleRemoveProva(index)}>
                                  Remover
                                </Button>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div key="assistant-mode-text" className="space-y-4">
                      <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-xs text-muted">
                        Use marcadores de pagina para evidencia: [p1], [p2], etc.
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="assistant-edital-text-label">Label do edital</Label>
                        <Input
                          id="assistant-edital-text-label"
                          value={editalTextLabel}
                          onChange={(event) => setEditalTextLabel(event.target.value)}
                          placeholder="Edital 2026"
                        />
                        <Label htmlFor="assistant-edital-text">Texto do edital</Label>
                        <Textarea
                          id="assistant-edital-text"
                          value={editalText}
                          onChange={(event) => setEditalText(event.target.value)}
                          placeholder="[p1] Cole aqui o edital..."
                          className="min-h-[180px]"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <Label>Blocos de prova (1 a 5)</Label>
                          <Button type="button" variant="outline" onClick={handleAddTextProva} disabled={isSubmitting || provaTextItems.length >= 5}>
                            Adicionar prova
                          </Button>
                        </div>
                        {provaTextItems.map((item, index) => (
                          <div key={item.id} className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                            <div className="flex items-center gap-2">
                              <Input
                                value={item.label}
                                onChange={(event) => handleUpdateTextProva(item.id, { label: event.target.value })}
                                placeholder={`Prova ${index + 1}`}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveTextProva(item.id)}
                                disabled={provaTextItems.length <= 1 || isSubmitting}
                              >
                                Remover
                              </Button>
                            </div>
                            <Textarea
                              value={item.text}
                              onChange={(event) => handleUpdateTextProva(item.id, { text: event.target.value })}
                              placeholder="[p1] Cole aqui a prova..."
                              className="min-h-[150px]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isSubmitting && uploadProgress.total > 0 ? (
                    <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-sm text-text">
                      Upload: {uploadProgress.uploaded}/{uploadProgress.total}
                    </div>
                  ) : null}

                  {formError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                      {formError}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void handleCreateAndStart()} disabled={isSubmitting}>
                      <UploadCloud className="h-4 w-4" />
                      {isSubmitting ? "Enviando..." : "Enviar e iniciar job"}
                    </Button>
                    <Button variant="outline" onClick={() => void loadHistory()} disabled={isHistoryLoading}>
                      Atualizar historico
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-4 p-6">
                  <div>
                    <h2 className="font-display text-h5 text-text">2. Processamento do job</h2>
                    <p className="text-small text-muted">Polling automatico enquanto estiver em fila/processando.</p>
                  </div>

                  {!activeJobId ? (
                    <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-small text-muted">
                      Nenhum job selecionado.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="bg-transparent">
                          Job: {activeJobId}
                        </Badge>
                        {job ? renderStatusBadge(job.status) : null}
                        {job?.stage ? (
                          <Badge variant="secondary">Etapa: {job.stage}</Badge>
                        ) : null}
                      </div>

                      {job ? (
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Arquivos OCR</div>
                            <div className="text-sm font-semibold text-text">
                              {job.progress.files_ocr_done}/{job.progress.files_total}
                            </div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Paginas</div>
                            <div className="text-sm font-semibold text-text">{job.progress.pages_total}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Questoes candidatas</div>
                            <div className="text-sm font-semibold text-text">{job.progress.question_candidates_total}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Bloqueadas</div>
                            <div className="text-sm font-semibold text-text">{job.progress.question_candidates_blocked}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Atualizado</div>
                            <div className="text-sm font-semibold text-text">{formatDateTime(job.updated_at)}</div>
                          </div>
                        </div>
                      ) : null}

                      {job?.error_message ? (
                        <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                          {job.error_code ? `${job.error_code}: ` : ""}
                          {job.error_message}
                        </div>
                      ) : null}
                    </div>
                  )}

                  {jobError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                      {jobError}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-5 p-6">
                  <div>
                    <h2 className="font-display text-h5 text-text">3. Preview + publicacao</h2>
                    <p className="text-small text-muted">Itens sem evidencia ou duplicados aparecem aqui e nao entram no publish.</p>
                  </div>

                  {!preview ? (
                    <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-small text-muted">
                      Preview indisponivel no momento.
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                          <div className="text-[11px] uppercase tracking-wide text-muted">Catalogos</div>
                          <div className="text-sm font-semibold text-text">{previewStats.catalogVisibleTotal}</div>
                        </div>
                        <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                          <div className="text-[11px] uppercase tracking-wide text-muted">Questoes</div>
                          <div className="text-sm font-semibold text-text">{preview.question_candidates.length}</div>
                        </div>
                        <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                          <div className="text-[11px] uppercase tracking-wide text-muted">Bloqueadas</div>
                          <div className="text-sm font-semibold text-text">{previewStats.questionBlocked}</div>
                        </div>
                        <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                          <div className="text-[11px] uppercase tracking-wide text-muted">Duplicadas</div>
                          <div className="text-sm font-semibold text-text">{previewStats.questionDuplicate}</div>
                        </div>
                      </div>

                      {preview.contest_candidate ? (
                        <div className="space-y-3 rounded-lg border border-border p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-text">Concurso candidato</h3>
                              {renderDedupeBadge(preview.contest_candidate.dedupe_status)}
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled={job?.status !== "ready_for_review" || isContestSaving}
                              onClick={handleOpenContestEditor}
                              aria-label="Editar concurso candidato"
                              title="Editar concurso"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </div>

                          {radarContestPreview ? (
                            <ContestSummaryCard
                              contest={radarContestPreview as never}
                              isAlertLoading={false}
                              onToggleFavorite={() => {}}
                              onToggleAlert={() => {}}
                              showActions={false}
                            />
                          ) : null}

                          {preview.contest_candidate.blocked_reason ? (
                            <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                              {preview.contest_candidate.blocked_reason}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-small text-muted">
                          Nenhum concurso candidato encontrado.
                        </div>
                      )}

                      <div className="rounded-lg border border-border p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-text">Profissões e matérias candidatas</h3>
                          <Badge variant="secondary">Bloqueados: {previewStats.catalogBlocked}</Badge>
                        </div>
                        <div className="mt-3 grid gap-3 lg:grid-cols-2">
                          <CatalogTopicCard
                            title="Profissões"
                            subtitle="Lista de profissões"
                            candidates={catalogByTopic.professions}
                            emptyMessage="Nenhuma profissão candidata."
                            onEditCandidate={(candidate) => void handleEditCatalogCandidate(candidate)}
                            onDeleteCandidate={(candidate) => void handleDeleteCatalogCandidate(candidate)}
                            isCandidateBusy={isCatalogCandidateBusy}
                            canManage={Boolean(canManageCatalogCandidates)}
                          />
                          <CatalogTopicCard
                            title="Matérias"
                            subtitle="Lista de matérias"
                            candidates={catalogByTopic.subjects}
                            emptyMessage="Nenhuma matéria candidata."
                            onEditCandidate={(candidate) => void handleEditCatalogCandidate(candidate)}
                            onDeleteCandidate={(candidate) => void handleDeleteCatalogCandidate(candidate)}
                            isCandidateBusy={isCatalogCandidateBusy}
                            canManage={Boolean(canManageCatalogCandidates)}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-text">Questoes candidatas</h3>
                          <Badge variant="secondary">Bloqueadas: {previewStats.questionBlocked}</Badge>
                        </div>
                        {preview.question_candidates.length ? (
                          <div className="mt-3 space-y-3">
                            {preview.question_candidates.map((candidate, index) => {
                              const questionData =
                                editingQuestionCandidateId === candidate.id && questionEditorForm
                                  ? toQuestionPreviewDataFromEditorForm(candidate.id, questionEditorForm)
                                  : toQuestionPreviewData(candidate)
                              const subjectName = getPayloadText(candidate.payload, "subject_name", "Matéria não definida")
                              const subjectSelectValue = subjectContextOptions.some((option) => option.name === subjectName)
                                ? subjectName
                                : ""
                              const boardName = getPayloadText(candidate.payload, "exam_board_name")
                              const type = getPayloadText(candidate.payload, "type")
                              const contestLabel = preview.contest_candidate
                                ? getPayloadText(preview.contest_candidate.payload, "title", "Concurso")
                                : "Concurso"

                              return (
                                <div key={candidate.id} className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="bg-transparent">
                                      #{index + 1}
                                    </Badge>
                                    <Badge variant="secondary">{type}</Badge>
                                    {renderDedupeBadge(candidate.dedupe_status)}
                                    {!candidate.selected_by_default ? (
                                      <Badge className="bg-[rgba(239,68,68,0.16)] text-[#B91C1C]">Nao selecionada</Badge>
                                    ) : null}
                                    {candidate.subject_db_match ? (
                                      <Badge className="bg-[rgba(16,185,129,0.16)] text-[#047857]">
                                        Matéria já existe em banco
                                      </Badge>
                                    ) : null}
                                  </div>

                                  <div className="flex justify-end gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      disabled={job?.status !== "ready_for_review" || isQuestionCandidateBusy(candidate.id)}
                                      onClick={() => handleOpenQuestionEditor(candidate)}
                                      aria-label="Editar questao candidata"
                                      title="Editar questao"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      disabled={job?.status !== "ready_for_review" || isQuestionCandidateBusy(candidate.id)}
                                      onClick={() => void handleDeleteQuestionCandidate(candidate)}
                                      aria-label="Excluir questao candidata"
                                      title="Excluir questao"
                                    >
                                      <Trash2 className="h-4 w-4 text-[rgba(185,28,28,1)]" />
                                    </Button>
                                  </div>

                                  {candidate.subject_db_match ? (
                                    <div className="text-xs font-medium text-[#047857]">
                                      {candidate.subject_db_match.name} (ID: {candidate.subject_db_match.id})
                                    </div>
                                  ) : null}

                                  <QuestionCard
                                    previewMode
                                    questionNumber={index + 1}
                                    totalQuestions={preview.question_candidates.length}
                                    question={questionData}
                                    selectedOptionId={null}
                                    onSelectOption={() => {}}
                                    onConfirm={() => {}}
                                    attempt={null}
                                    contestLabel={contestLabel}
                                    subjectLabel={null}
                                    examBoardLabel={boardName}
                                  />

                                  <div className="space-y-1">
                                    <Label className="text-[11px] uppercase tracking-wide text-muted">Materia</Label>
                                    <Select
                                      value={subjectSelectValue}
                                      onValueChange={(value) => void handleQuickChangeQuestionSubject(candidate.id, value)}
                                      disabled={job?.status !== "ready_for_review" || isQuestionCandidateBusy(candidate.id)}
                                    >
                                      <SelectTrigger className="h-10 cursor-pointer bg-[color:var(--ds-surface-2)]">
                                        <SelectValue placeholder="Selecione uma materia" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {subjectContextOptions.map((option) => (
                                          <SelectItem key={`${option.slug}-${option.name}`} value={option.name}>
                                            {option.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {candidate.blocked_reason ? (
                                    <p className="mt-2 text-xs text-[rgba(185,28,28,1)]">{candidate.blocked_reason}</p>
                                  ) : null}

                                  <details className="mt-2">
                                    <summary className="cursor-pointer text-xs font-semibold text-muted">Ver evidencias</summary>
                                    <div className="mt-2">
                                      <EvidencePanel evidence={candidate.evidence} />
                                    </div>
                                  </details>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <p className="mt-3 text-small text-muted">Nenhuma questao candidata.</p>
                        )}
                      </div>

                      <Separator />

                      <div className="space-y-3">
                        <h3 className="text-sm font-semibold text-text">Publicar em producao</h3>
                        <p className="text-xs text-muted">
                          Confirmacao obrigatoria para publish direto (concurso open e questoes approved).
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            value={confirmPhrase}
                            onChange={(event) => setConfirmPhrase(event.target.value)}
                            placeholder={ASSISTANT_CONFIRM_PHRASE}
                          />
                          <Button
                            onClick={() => void handlePublish()}
                            disabled={
                              isPublishing || !job || (job.status !== "ready_for_review" && job.status !== "published")
                            }
                          >
                            {isPublishing ? "Publicando..." : "Publicar em producao"}
                          </Button>
                        </div>

                        {publishSummary ? <SummaryGrid summary={publishSummary} /> : null}
                      </div>
                    </div>
                  )}

                  {previewError ? (
                    <div className="rounded-md border border-[rgba(245,158,11,0.30)] bg-[rgba(245,158,11,0.10)] px-4 py-3 text-small text-[#92400E]">
                      {previewError}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
                </>
              ) : (
                <Card className="border-0 shadow-md bg-surface overflow-hidden">
                  <div className="h-1 bg-brand-gradient" />
                  <CardContent className="space-y-4 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-h5 text-text">Diagnostico do job</h2>
                        <p className="text-small text-muted">
                          Eventos tecnicos do processamento para investigar perda de questoes.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleRefreshJobEvents}
                        disabled={!activeJobId || isJobEventsLoading}
                      >
                        {isJobEventsLoading ? "Atualizando..." : "Atualizar eventos"}
                      </Button>
                    </div>

                    {!activeJobId ? (
                      <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-4 py-3 text-small text-muted">
                        Selecione um job no historico para abrir o diagnostico.
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Eventos</div>
                            <div className="text-sm font-semibold text-text">{diagnosticStats.totalEvents}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Snapshots</div>
                            <div className="text-sm font-semibold text-text">{diagnosticStats.snapshots}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Input chars</div>
                            <div className="text-sm font-semibold text-text">{diagnosticStats.totalInputChars}</div>
                          </div>
                          <div className="rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2">
                            <div className="text-[11px] uppercase tracking-wide text-muted">Paginas enviadas</div>
                            <div className="text-sm font-semibold text-text">
                              {Number((diagnosticStats.latestInputStats as Record<string, unknown> | null)?.pages_total ?? 0)}
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                          <Input
                            value={jobEventsCodeFilter}
                            placeholder="Filtrar por code (ex: assistant_job_extraction_context_snapshot)"
                            onChange={(event) => setJobEventsCodeFilter(event.target.value)}
                          />
                          <Button type="button" variant="outline" onClick={handleApplyJobEventsFilter}>
                            Filtrar
                          </Button>
                          <Button type="button" variant="outline" onClick={handleClearJobEventsFilter}>
                            Limpar
                          </Button>
                        </div>

                        {jobEventsAppliedCodeFilter ? (
                          <p className="text-xs text-muted">
                            Filtro aplicado: <span className="font-semibold text-text">{jobEventsAppliedCodeFilter}</span>
                          </p>
                        ) : null}

                        {jobEventsError ? (
                          <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                            {jobEventsError}
                          </div>
                        ) : null}

                        {isJobEventsLoading ? (
                          <p className="text-small text-muted">Carregando eventos...</p>
                        ) : jobEvents.length ? (
                          <div className="max-h-[70vh] space-y-2 overflow-auto pr-1">
                            {jobEvents.map((event) => {
                              const payload =
                                event.payload && typeof event.payload === "object"
                                  ? (event.payload as Record<string, unknown>)
                                  : {}
                              const isSnapshot = event.code === "assistant_job_extraction_context_snapshot"

                              return (
                                <div
                                  key={`assistant-event-${event.id}`}
                                  className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Badge variant="outline" className="bg-transparent">
                                      {event.code}
                                    </Badge>
                                    <span className="text-xs text-muted">{formatDateTime(event.created_at)}</span>
                                  </div>
                                  <p className="text-xs text-text">{event.message}</p>

                                  {isSnapshot ? (
                                    <>
                                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                                        <div className="rounded-md border border-border bg-white px-2 py-1 text-xs text-muted">
                                          stage: <span className="font-semibold text-text">{safeText(payload.stage) || "-"}</span>
                                        </div>
                                        <div className="rounded-md border border-border bg-white px-2 py-1 text-xs text-muted">
                                          focus: <span className="font-semibold text-text">{safeText(payload.focus) || "-"}</span>
                                        </div>
                                        <div className="rounded-md border border-border bg-white px-2 py-1 text-xs text-muted">
                                          batch:{" "}
                                          <span className="font-semibold text-text">
                                            {Number(payload.batch_index ?? 0)}/{Number(payload.batch_total ?? 0)}
                                          </span>
                                        </div>
                                        <div className="rounded-md border border-border bg-white px-2 py-1 text-xs text-muted">
                                          chars: <span className="font-semibold text-text">{Number(payload.input_chars ?? 0)}</span>
                                        </div>
                                      </div>

                                      <details>
                                        <summary className="cursor-pointer text-xs font-semibold text-muted">Instruction enviada</summary>
                                        <pre className="mt-2 max-h-56 overflow-auto rounded-md border border-border bg-white p-2 text-[11px] leading-5 text-text">
                                          {safeText(payload.instruction) || "-"}
                                        </pre>
                                      </details>
                                      <details>
                                        <summary className="cursor-pointer text-xs font-semibold text-muted">Payload enviado</summary>
                                        <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-border bg-white p-2 text-[11px] leading-5 text-text">
                                          {safeText(payload.payload) || "-"}
                                        </pre>
                                      </details>
                                    </>
                                  ) : (
                                    <details>
                                      <summary className="cursor-pointer text-xs font-semibold text-muted">Ver payload</summary>
                                      <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-border bg-white p-2 text-[11px] leading-5 text-text">
                                        {toPrettyJson(payload)}
                                      </pre>
                                    </details>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <p className="text-small text-muted">Nenhum evento encontrado para este job.</p>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-4 p-6">
                  <div className="flex items-center gap-2">
                    <FileSearch className="h-5 w-5 text-brand-blue" />
                    <h2 className="font-display text-h5 text-text">Historico de jobs</h2>
                  </div>

                  {isHistoryLoading ? (
                    <p className="text-small text-muted">Carregando historico...</p>
                  ) : historyItems.length ? (
                    <div className="space-y-2">
                      {historyItems.map((item) => (
                        <div
                          key={item.id}
                          className={`w-full rounded-md border px-3 py-3 text-left transition ${
                            activeJobId === item.id
                              ? "border-brand-blue/50 bg-brand-blue/10"
                              : "border-border bg-[color:var(--ds-surface-2)] hover:border-brand-blue/30"
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => void handleOpenHistoryJob(item.id)}>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-text">{truncate(item.id, 26)}</span>
                                {renderStatusBadge(item.status)}
                              </div>
                              <p className="mt-1 text-xs text-muted">{item.stage}</p>
                              <p className="mt-1 text-xs text-muted">Criado: {formatDateTime(item.created_at)}</p>
                              {item.error_message ? (
                                <p className="mt-1 text-xs text-[rgba(185,28,28,1)]">
                                  {item.error_code ? `${item.error_code}: ` : ""}
                                  {truncate(item.error_message, 120)}
                                </p>
                              ) : null}
                            </button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              onClick={() => void handleDeleteHistoryJob(item.id)}
                              disabled={
                                Boolean(historyJobBusy[item.id]) || item.status === "processing" || item.status === "publishing"
                              }
                              aria-label="Excluir job"
                              title={
                                item.status === "processing" || item.status === "publishing"
                                  ? "Nao e possivel excluir job em execucao/publicacao"
                                  : "Excluir job"
                              }
                            >
                              <Trash2 className="h-4 w-4 text-[rgba(185,28,28,1)]" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-small text-muted">Nenhum job encontrado.</p>
                  )}

                  {historyError ? (
                    <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-4 py-3 text-small text-[rgba(185,28,28,1)]">
                      {historyError}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card className="border-0 shadow-md bg-surface overflow-hidden">
                <div className="h-1 bg-brand-gradient" />
                <CardContent className="space-y-3 p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text">
                    <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                    Regras anti-alucinacao
                  </div>
                  <ul className="space-y-1 text-xs text-muted">
                    <li>Somente role_id=5 acessa este fluxo.</li>
                    <li>Sem evidencia minima, item fica bloqueado e nao publica.</li>
                    <li>Duplicados de concurso/questao sao pulados no publish.</li>
                    <li>Publicacao final cria concurso open e questoes approved.</li>
                  </ul>
                </CardContent>
              </Card>

              {job?.status === "published" ? (
                <Card className="border-0 shadow-md bg-surface overflow-hidden">
                  <div className="h-1 bg-brand-gradient" />
                  <CardContent className="space-y-3 p-6">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#047857]">
                      <CheckCircle2 className="h-4 w-4" />
                      Job publicado com sucesso
                    </div>
                    <p className="text-xs text-muted">Confirmado em: {formatDateTime(job.confirmed_at)}</p>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>
        )}
      </main>

      <Sheet
        open={isContestEditorOpen}
        onOpenChange={(open) => {
          setIsContestEditorOpen(open)
          if (!open) {
            setContestEditorForm(null)
            setContestSubjectInputMode("choice")
            setContestSubjectsShortcutJson("")
            setContestSubjectJsonError(null)
            setContestSubjectSelectValue("")
            setContestSubjectLookupQuery("")
            setContestSubjectLookupItems([])
            setContestSubjectLookupError(null)
            setIsContestSubjectLookupLoading(false)
            setContestSubjectCreateName("")
            setIsContestSubjectCreating(false)
          }
        }}
      >
        <SheetContent side="right" className="w-[min(560px,95vw)] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Editar concurso candidato</SheetTitle>
            <SheetDescription>Atualize os dados do concurso antes de publicar em producao.</SheetDescription>
          </SheetHeader>

          <div className="space-y-3 px-4 pb-4">
            <div className="space-y-1">
              <Label>Titulo</Label>
              <Input
                value={contestEditorForm?.title ?? ""}
                onChange={(event) =>
                  setContestEditorForm((current) => (current ? { ...current, title: event.target.value } : current))
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Profissao / Carreira</Label>
                <Input
                  value={contestEditorForm?.career_name ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) =>
                      current ? { ...current, career_name: event.target.value } : current,
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Banca</Label>
                <Input
                  value={contestEditorForm?.exam_board_name ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) =>
                      current ? { ...current, exam_board_name: event.target.value } : current,
                    )
                  }
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Area</Label>
                <Input
                  value={contestEditorForm?.area ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) => (current ? { ...current, area: event.target.value } : current))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Escopo</Label>
                <Input
                  value={contestEditorForm?.scope ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) => (current ? { ...current, scope: event.target.value } : current))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Nivel</Label>
                <Input
                  value={contestEditorForm?.level ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) => (current ? { ...current, level: event.target.value } : current))
                  }
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Data da prova (YYYY-MM-DD)</Label>
                <Input
                  value={contestEditorForm?.exam_date ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) =>
                      current ? { ...current, exam_date: event.target.value } : current,
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Fim das inscricoes (YYYY-MM-DD)</Label>
                <Input
                  value={contestEditorForm?.registration_end ?? ""}
                  onChange={(event) =>
                    setContestEditorForm((current) =>
                      current ? { ...current, registration_end: event.target.value } : current,
                    )
                  }
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>URL do edital</Label>
              <Input
                value={contestEditorForm?.edital_url ?? ""}
                onChange={(event) =>
                  setContestEditorForm((current) =>
                    current ? { ...current, edital_url: event.target.value } : current,
                  )
                }
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-text">
              <Checkbox
                checked={contestEditorForm?.is_ai_generated ?? false}
                onChange={(event) =>
                  setContestEditorForm((current) =>
                    current ? { ...current, is_ai_generated: event.target.checked } : current,
                  )
                }
              />
              Concurso gerado por IA
            </label>
            <div className="space-y-3">
              <Label>Materias</Label>

              <div className="space-y-1">
                <Label>Modo de associacao</Label>
                <Select
                  value={contestSubjectInputMode}
                  onValueChange={(value) => {
                    const nextMode = value === "json" ? "json" : "choice"
                    setContestSubjectInputMode(nextMode)
                    if (nextMode === "json") {
                      setContestSubjectsShortcutJson(JSON.stringify(contestEditorForm?.subject_names ?? [], null, 2))
                    }
                    setContestSubjectJsonError(null)
                  }}
                >
                  <SelectTrigger className="h-10 cursor-pointer bg-white">
                    <SelectValue placeholder="Selecione o modo de associacao" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="choice">Escolha guiada</SelectItem>
                    <SelectItem value="json">JSON (atalho)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {contestSubjectInputMode === "choice" ? (
                <>
                  <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-text">1) Usar materia candidata da IA</p>
                      <p className="text-xs text-muted">
                        Selecione uma materia sugerida pela IA para associar ao concurso.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                      <Select value={contestSubjectSelectValue} onValueChange={setContestSubjectSelectValue}>
                        <SelectTrigger className="h-10 cursor-pointer bg-white">
                          <SelectValue placeholder="Selecione uma materia candidata" />
                        </SelectTrigger>
                        <SelectContent>
                          {contestCandidateSubjectOptions.map((subjectName) => (
                            <SelectItem key={`contest-subject-option-${subjectName}`} value={subjectName}>
                              {subjectName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleAddContestSubject}
                        disabled={!contestSubjectSelectValue.trim()}
                      >
                        Associar
                      </Button>
                    </div>
                    {contestCandidateSubjectOptions.length ? null : (
                      <p className="text-xs text-muted">Nao ha materias candidatas da IA para este concurso.</p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-text">2) Reaproveitar materia existente na base</p>
                      <p className="text-xs text-muted">
                        Busque materias ja cadastradas e associe diretamente ao concurso.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                      <Input
                        value={contestSubjectLookupQuery}
                        placeholder="Digite para buscar materias existentes"
                        onChange={(event) => setContestSubjectLookupQuery(event.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void loadContestSubjectLookup(contestSubjectLookupQuery)}
                        disabled={!contestSubjectLookupQuery.trim() || isContestSubjectLookupLoading}
                      >
                        {isContestSubjectLookupLoading ? "Buscando..." : "Buscar"}
                      </Button>
                    </div>

                    {contestSubjectLookupError ? (
                      <p className="text-xs text-[rgba(185,28,28,1)]">{contestSubjectLookupError}</p>
                    ) : null}

                    {contestSubjectLookupItems.length ? (
                      <div className="max-h-52 overflow-auto rounded-md border border-border bg-white">
                        <table className="w-full text-sm">
                          <thead className="bg-[rgba(15,23,42,0.04)] text-xs uppercase tracking-wide text-muted">
                            <tr>
                              <th className="px-3 py-2 text-left font-semibold">Materia</th>
                              <th className="px-3 py-2 text-left font-semibold">Slug</th>
                              <th className="px-3 py-2 text-right font-semibold">Acao</th>
                            </tr>
                          </thead>
                          <tbody>
                            {contestSubjectLookupItems.map((item) => (
                              <tr key={`contest-subject-lookup-${item.id}`} className="border-t border-border">
                                <td className="px-3 py-2 text-text">{item.name}</td>
                                <td className="px-3 py-2 text-xs text-muted">{item.external_id}</td>
                                <td className="px-3 py-2 text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleAssociateContestLookupSubject(item.name)}
                                  >
                                    Associar
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : contestSubjectLookupQuery.trim() && !isContestSubjectLookupLoading ? (
                      <p className="text-xs text-muted">Nenhuma materia encontrada para essa busca.</p>
                    ) : (
                      <p className="text-xs text-muted">Digite um termo para buscar materias existentes.</p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-text">3) Criar nova materia e associar</p>
                      <p className="text-xs text-muted">
                        Crie uma materia nova e associe ao concurso no mesmo passo.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                      <Input
                        value={contestSubjectCreateName}
                        placeholder="Nome da nova materia"
                        onChange={(event) => setContestSubjectCreateName(event.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleCreateAndAssociateContestSubject()}
                        disabled={!contestSubjectCreateName.trim() || isContestSubjectCreating}
                      >
                        {isContestSubjectCreating ? "Criando..." : "Criar e associar"}
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-text">Atalho por JSON</p>
                    <p className="text-xs text-muted">
                      Cole um array de materias ou um objeto com subject_names/subjects/materias.
                    </p>
                  </div>
                  <Textarea
                    rows={7}
                    value={contestSubjectsShortcutJson}
                    onChange={(event) => setContestSubjectsShortcutJson(event.target.value)}
                    placeholder={'["Clinica Medica", "Endocrinologia"]\nou {"subject_names":["Clinica Medica"]}'}
                  />
                  <div className="flex justify-end">
                    <Button type="button" variant="outline" onClick={handleApplyContestSubjectsShortcutJson}>
                      Aplicar JSON
                    </Button>
                  </div>
                  {contestSubjectJsonError ? (
                    <p className="text-xs text-[rgba(185,28,28,1)]">{contestSubjectJsonError}</p>
                  ) : null}
                </div>
              )}

              <div className="space-y-2">
                <Label>Materias associadas ao concurso</Label>
                {contestEditorForm?.subject_names.length ? (
                  <div className="overflow-auto rounded-md border border-border bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-[rgba(15,23,42,0.04)] text-xs uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Materia</th>
                          <th className="px-3 py-2 text-left font-semibold">Slug</th>
                          <th className="px-3 py-2 text-right font-semibold">Acao</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contestEditorForm.subject_names.map((subjectName) => (
                          <tr key={`contest-subject-${subjectName}`} className="border-t border-border">
                            <td className="px-3 py-2 text-text">{subjectName}</td>
                            <td className="px-3 py-2 text-xs text-muted">{toSubjectSlugPreview(subjectName)}</td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleRemoveContestSubject(subjectName)}
                              >
                                Remover
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-muted">Nenhuma materia associada.</p>
                )}
              </div>
            </div>
            <div className="space-y-1">
              <Label>Etapas (uma por linha)</Label>
              <Textarea
                rows={4}
                value={contestEditorForm?.steps_text ?? ""}
                onChange={(event) =>
                  setContestEditorForm((current) => (current ? { ...current, steps_text: event.target.value } : current))
                }
              />
            </div>
          </div>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => setIsContestEditorOpen(false)} disabled={isContestSaving}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleSaveContestEditor()} disabled={isContestSaving || !contestEditorForm}>
              {isContestSaving ? "Salvando..." : "Salvar concurso"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet
        open={isQuestionEditorOpen}
        onOpenChange={(open) => {
          setIsQuestionEditorOpen(open)
          if (!open) {
            setQuestionEditorForm(null)
            setEditingQuestionCandidateId(null)
            setQuestionImageUploading(false)
            setQuestionImageError(null)
            setQuestionOptionImageUploading(createQuestionOptionImageUploadState())
            setQuestionOptionImageErrors(createQuestionOptionImageErrorState())
            setSubjectLookupQuery("")
            setSubjectLookupItems([])
            setSubjectLookupError(null)
            setIsSubjectLookupLoading(false)
            setSubjectCreateName("")
            setIsSubjectCreating(false)
            if (questionImageInputRef.current) {
              questionImageInputRef.current.value = ""
            }
            for (const label of QUESTION_OPTION_LABELS) {
              const input = questionOptionImageInputRefs.current[label]
              if (input) {
                input.value = ""
              }
            }
          }
        }}
      >
        <SheetContent side="right" className="w-[min(760px,98vw)] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Editar questao candidata</SheetTitle>
            <SheetDescription>Edite enunciado, imagens, alternativas, resposta correta, justificativa e materia.</SheetDescription>
          </SheetHeader>

          <div className="space-y-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Tipo</Label>
                <Select
                  value={questionEditorForm?.type ?? "MCQ"}
                  disabled
                  onValueChange={(value) =>
                    setQuestionEditorForm((current) =>
                      current ? { ...current, type: value === "TF" ? "TF" : "MCQ" } : current,
                    )
                  }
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
                <Label>Dificuldade</Label>
                <Select
                  value={questionEditorForm?.difficulty ?? "medium"}
                  onValueChange={(value) =>
                    setQuestionEditorForm((current) =>
                      current
                        ? {
                            ...current,
                            difficulty: value === "easy" || value === "hard" ? value : "medium",
                          }
                        : current,
                    )
                  }
                >
                  <SelectTrigger className="h-10 cursor-pointer bg-[color:var(--ds-surface-2)]">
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
              <Label>Texto de apoio</Label>
              <Textarea
                rows={4}
                value={questionEditorForm?.support_text ?? ""}
                onChange={(event) =>
                  setQuestionEditorForm((current) =>
                    current ? { ...current, support_text: event.target.value } : current,
                  )
                }
              />
            </div>

            <div className="space-y-1">
              <Label>Enunciado</Label>
              <Textarea
                rows={6}
                value={questionEditorForm?.text ?? ""}
                onChange={(event) =>
                  setQuestionEditorForm((current) => (current ? { ...current, text: event.target.value } : current))
                }
              />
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
                  disabled={isQuestionSaving || questionImageUploading}
                >
                  <UploadCloud className="h-4 w-4" />
                  {questionImageUploading ? "Enviando..." : "Enviar imagem"}
                </Button>
                {questionEditorForm?.image_url?.trim() ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-muted hover:text-text"
                    onClick={handleClearQuestionImage}
                    disabled={isQuestionSaving || questionImageUploading}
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
              {questionEditorForm?.image_url?.trim() ? (
                <img
                  src={questionEditorForm.image_url.trim()}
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
                value={questionEditorForm?.explanation ?? ""}
                onChange={(event) =>
                  setQuestionEditorForm((current) =>
                    current ? { ...current, explanation: event.target.value } : current,
                  )
                }
              />
            </div>

            <div className="space-y-1">
              <Label>Resposta correta</Label>
              <Select
                value={questionEditorForm?.correct_label ?? "A"}
                onValueChange={(value) =>
                  setQuestionEditorForm((current) =>
                    current
                      ? {
                          ...current,
                          correct_label: QUESTION_OPTION_LABELS.includes(value as QuestionOptionLabel)
                            ? (value as QuestionOptionLabel)
                            : "A",
                        }
                      : current,
                  )
                }
              >
                <SelectTrigger className="h-10 cursor-pointer bg-[color:var(--ds-surface-2)]">
                  <SelectValue placeholder="Resposta correta" />
                </SelectTrigger>
                <SelectContent>
                  {QUESTION_OPTION_LABELS.map((label) => (
                    <SelectItem key={label} value={label}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3">
              <Label>Materia</Label>

              <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-text">1) Usar materia candidata da IA</p>
                  <p className="text-xs text-muted">Escolha uma materia sugerida no contexto da extracao para associar a questao.</p>
                </div>
                <Select
                  value={questionEditorForm?.subject_name ?? ""}
                  onValueChange={(value) => {
                    setQuestionEditorForm((current) => (current ? { ...current, subject_name: value } : current))
                    setSubjectCreateName(value)
                  }}
                >
                  <SelectTrigger className="h-10 cursor-pointer bg-white">
                    <SelectValue placeholder="Selecione uma materia candidata" />
                  </SelectTrigger>
                  <SelectContent>
                    {questionEditorSubjectOptions.map((option) => (
                      <SelectItem key={`${option.slug}-${option.name}`} value={option.name}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {questionEditorSubjectOptions.length ? null : (
                  <p className="text-xs text-muted">Nao ha materias candidatas da IA para esta questao.</p>
                )}
              </div>

              <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-text">2) Reaproveitar materia existente na base</p>
                  <p className="text-xs text-muted">Busque materias cadastradas e associe com um clique.</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <Input
                    value={subjectLookupQuery}
                    placeholder="Digite para buscar materias existentes"
                    onChange={(event) => setSubjectLookupQuery(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void loadSubjectLookup(subjectLookupQuery)}
                    disabled={!subjectLookupQuery.trim() || isSubjectLookupLoading}
                  >
                    {isSubjectLookupLoading ? "Buscando..." : "Buscar"}
                  </Button>
                </div>

                {subjectLookupError ? <p className="text-xs text-[rgba(185,28,28,1)]">{subjectLookupError}</p> : null}

                {subjectLookupItems.length ? (
                  <div className="max-h-52 overflow-auto rounded-md border border-border bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-[rgba(15,23,42,0.04)] text-xs uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Materia</th>
                          <th className="px-3 py-2 text-left font-semibold">Slug</th>
                          <th className="px-3 py-2 text-right font-semibold">Acao</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subjectLookupItems.map((item) => (
                          <tr key={`subject-lookup-${item.id}`} className="border-t border-border">
                            <td className="px-3 py-2 text-text">{item.name}</td>
                            <td className="px-3 py-2 text-xs text-muted">{item.external_id}</td>
                            <td className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleAssociateLookupSubject(item.name)}
                              >
                                Associar
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : subjectLookupQuery.trim() && !isSubjectLookupLoading ? (
                  <p className="text-xs text-muted">Nenhuma materia encontrada para essa busca.</p>
                ) : (
                  <p className="text-xs text-muted">Digite um termo para buscar materias existentes.</p>
                )}
              </div>

              <div className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-text">3) Criar nova materia e associar</p>
                  <p className="text-xs text-muted">Crie uma nova materia e associe imediatamente a questao.</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <Input
                    value={subjectCreateName}
                    placeholder="Nome da nova materia"
                    onChange={(event) => setSubjectCreateName(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleCreateAndAssociateSubject()}
                    disabled={!subjectCreateName.trim() || isSubjectCreating}
                  >
                    {isSubjectCreating ? "Criando..." : "Criar e associar"}
                  </Button>
                </div>
              </div>

              <p className="text-xs text-muted">
                Materia selecionada:{" "}
                <span className="font-semibold text-text">{safeText(questionEditorForm?.subject_name) || "-"}</span>
              </p>
            </div>

            <div className="space-y-1">
              <Label>Banca</Label>
              <Input
                value={questionEditorForm?.exam_board_name ?? ""}
                onChange={(event) =>
                  setQuestionEditorForm((current) =>
                    current ? { ...current, exam_board_name: event.target.value } : current,
                  )
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Alternativas</Label>
              <div className="space-y-2">
                {QUESTION_OPTION_LABELS.map((label, index) => (
                  <div key={label} className="space-y-2 rounded-md border border-border bg-[color:var(--ds-surface-2)] p-3">
                    <div className="grid gap-2 sm:grid-cols-[56px_1fr]">
                      <Input value={label} disabled className="bg-[color:var(--ds-surface-2)] font-semibold" />
                      <Input
                        value={questionEditorForm?.options[index]?.text ?? ""}
                        placeholder={`Alternativa ${label}`}
                        onChange={(event) =>
                          setQuestionEditorForm((current) => {
                            if (!current) return current
                            const nextOptions = current.options.map((option, optionIndex) =>
                              optionIndex === index ? { ...option, text: event.target.value } : option,
                            )
                            return { ...current, options: nextOptions }
                          })
                        }
                      />
                    </div>
                    <input
                      ref={(node) => {
                        questionOptionImageInputRefs.current[label] = node
                      }}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => void handleQuestionOptionImageChange(label, event)}
                    />
                    <div className="flex flex-wrap gap-2 sm:pl-16">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => questionOptionImageInputRefs.current[label]?.click()}
                        disabled={isQuestionSaving || questionOptionImageUploading[label]}
                      >
                        <UploadCloud className="h-4 w-4" />
                        {questionOptionImageUploading[label] ? "Enviando..." : `Imagem ${label}`}
                      </Button>
                      {(questionEditorForm?.options[index]?.image_url ?? "").trim() ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="text-muted hover:text-text"
                          onClick={() => handleClearQuestionOptionImage(label)}
                          disabled={isQuestionSaving || questionOptionImageUploading[label]}
                        >
                          <Trash2 className="h-4 w-4" />
                          Remover
                        </Button>
                      ) : null}
                    </div>
                    {questionOptionImageErrors[label] ? (
                      <div className="rounded-md border border-[rgba(239,68,68,0.30)] bg-[rgba(239,68,68,0.06)] px-3 py-2 text-xs text-[rgba(185,28,28,1)]">
                        {questionOptionImageErrors[label]}
                      </div>
                    ) : null}
                    {(questionEditorForm?.options[index]?.image_url ?? "").trim() ? (
                      <div className="sm:pl-16">
                        <img
                          src={(questionEditorForm?.options[index]?.image_url ?? "").trim()}
                          alt={`Imagem da alternativa ${label}`}
                          loading="lazy"
                          className="max-h-40 rounded-lg border border-border object-contain"
                        />
                      </div>
                    ) : null}
                    <p className="text-xs text-muted sm:pl-16">Preencha texto, imagem ou ambos para a alternativa {label}.</p>
                  </div>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-text">
              <Checkbox
                checked={questionEditorForm?.selected_by_default ?? true}
                onChange={(event) =>
                  setQuestionEditorForm((current) =>
                    current ? { ...current, selected_by_default: event.target.checked } : current,
                  )
                }
              />
              Manter selecionada para publicacao
            </label>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsQuestionEditorOpen(false)}
              disabled={isQuestionSaving}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleSaveQuestionEditor()}
              disabled={isQuestionSaving || isQuestionEditorAnyImageUploading || !questionEditorForm}
            >
              {isQuestionSaving ? "Salvando..." : "Salvar questao"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}
