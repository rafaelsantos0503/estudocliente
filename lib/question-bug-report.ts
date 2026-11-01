import { getSupportSocketBaseUrl } from "@/lib/support"

const USER_PROFILE_KEY = "qs_user_profile_v1"
const SUPPORT_API_SUFFIX = "/functions/v1"

export const QUESTION_BUG_REPORT_MARKER = "[BUG_REPORT_QUESTAO]"

export type QuestionBugCategoryId =
  | "wrong_answer"
  | "wrong_statement"
  | "missing_option"
  | "technical_issue"
  | "other"

export type QuestionBugCategoryOption = {
  id: QuestionBugCategoryId
  label: string
  hint: string
}

export const QUESTION_BUG_CATEGORIES: QuestionBugCategoryOption[] = [
  {
    id: "wrong_answer",
    label: "Gabarito incorreto",
    hint: "A alternativa correta marcada no sistema parece errada.",
  },
  {
    id: "wrong_statement",
    label: "Enunciado/justificativa errados",
    hint: "Texto da questão ou justificativa com erro de conteúdo.",
  },
  {
    id: "missing_option",
    label: "Alternativa faltando/duplicada",
    hint: "Alternativas incompletas, repetidas ou com formatação quebrada.",
  },
  {
    id: "technical_issue",
    label: "Problema técnico",
    hint: "Imagem não carrega, travamento, lentidão ou falha visual.",
  },
  {
    id: "other",
    label: "Outro",
    hint: "Outro problema não listado acima.",
  },
]

type StoredProfile = {
  nomeCompleto?: string
  email?: string
}

type SupportInitResponse = {
  token: string
}

type SupportSendResponse = {
  message?: {
    id: string
  }
  conversation?: {
    id: string
  }
}

type SupportRequestError = Error & {
  status?: number
  code?: string
}

type QuestionBugReportMeta = {
  schema: "question_bug_v1"
  category_id: QuestionBugCategoryId
  category_label: string
  question_id: string
  question_number: number | null
  total_questions: number | null
  contest_id: string | null
  contest_title: string | null
  subject_id: string | null
  subject_name: string | null
  exam_board_name: string | null
  mode: "questoes" | "simulado"
  page_url: string | null
  sent_at: string
}

export type QuestionBugReportContext = {
  questionId: string
  questionNumber: number | null
  totalQuestions: number | null
  contestId: string | null
  contestTitle: string | null
  subjectId: string | null
  subjectName: string | null
  examBoardName: string | null
  mode: "questoes" | "simulado"
  pageUrl: string | null
}

export type SubmitQuestionBugReportPayload = {
  categoryId: QuestionBugCategoryId
  categoryLabel: string
  description: string
  context: QuestionBugReportContext
}

export type ParsedQuestionBugReport = {
  meta: {
    categoryId: QuestionBugCategoryId | string
    categoryLabel: string
    questionId: string | null
    questionNumber: number | null
    totalQuestions: number | null
    contestId: string | null
    contestTitle: string | null
    subjectId: string | null
    subjectName: string | null
    examBoardName: string | null
    mode: "questoes" | "simulado" | null
    pageUrl: string | null
    sentAt: string | null
  }
  description: string
}

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const resolveSupportApiBase = () => {
  const socketBase = getSupportSocketBaseUrl()
  if (!socketBase) return ""
  return `${socketBase}${SUPPORT_API_SUFFIX}`
}

const normalizeOptionalText = (value: string | null | undefined) => {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length ? trimmed : null
}

const normalizeOptionalNumber = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(parsed)) return null
  return Math.floor(parsed)
}

const getVisitorData = (): { name?: string; email?: string } | undefined => {
  if (typeof window === "undefined") return undefined
  const profile = parseJson<StoredProfile>(window.localStorage.getItem(USER_PROFILE_KEY))
  if (!profile) return undefined

  const name = normalizeOptionalText(profile.nomeCompleto)
  const email = normalizeOptionalText(profile.email)?.toLowerCase()
  if (!name && !email) return undefined

  return {
    name: name ?? undefined,
    email: email ?? undefined,
  }
}

const postSupportHttp = async <T,>(path: string, payload: unknown): Promise<T> => {
  const supportApiBase = resolveSupportApiBase()
  if (!supportApiBase) {
    throw new Error("Configuração de suporte indisponível.")
  }

  const response = await fetch(`${supportApiBase}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  const raw = await response.text()
  const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
  if (!response.ok) {
    const err = parsed as {
      error?: { code?: string; message?: string }
      message?: string
    }
    const requestError = new Error(
      err.error?.message ?? err.message ?? "Falha ao comunicar com o suporte.",
    ) as SupportRequestError
    requestError.status = response.status
    requestError.code = err.error?.code
    throw requestError
  }

  return parsed as T
}

const buildQuestionBugReportMessage = (payload: SubmitQuestionBugReportPayload) => {
  const description = payload.description.trim()
  const safeDescription = description.length ? description : "Sem descrição."
  const sentAt = new Date().toISOString()

  const meta: QuestionBugReportMeta = {
    schema: "question_bug_v1",
    category_id: payload.categoryId,
    category_label: payload.categoryLabel,
    question_id: payload.context.questionId,
    question_number: payload.context.questionNumber ?? null,
    total_questions: payload.context.totalQuestions ?? null,
    contest_id: payload.context.contestId ?? null,
    contest_title: payload.context.contestTitle ?? null,
    subject_id: payload.context.subjectId ?? null,
    subject_name: payload.context.subjectName ?? null,
    exam_board_name: payload.context.examBoardName ?? null,
    mode: payload.context.mode,
    page_url: payload.context.pageUrl ?? null,
    sent_at: sentAt,
  }

  return `${QUESTION_BUG_REPORT_MARKER}
META: ${JSON.stringify(meta)}
DESCRICAO:
${safeDescription}`
}

const createBugSupportSession = async () => {
  const visitor = getVisitorData()
  // Cada relato de bug deve abrir um chamado novo.
  const session = await postSupportHttp<SupportInitResponse>("/support/init", { visitor })
  const token = normalizeOptionalText(session?.token)
  if (!token) {
    throw new Error("Não foi possível iniciar chamado de suporte.")
  }
  return token
}

export const submitQuestionBugReport = async (payload: SubmitQuestionBugReportPayload) => {
  const description = payload.description.trim()
  if (description.length < 10) {
    throw new Error("Descreva o problema com pelo menos 10 caracteres.")
  }

  const token = await createBugSupportSession()
  const messageBody = buildQuestionBugReportMessage(payload)
  await postSupportHttp<SupportSendResponse>("/support/message", {
    token,
    body: messageBody,
  })
}

export const parseQuestionBugReportMessage = (body: string): ParsedQuestionBugReport | null => {
  if (!body.includes(QUESTION_BUG_REPORT_MARKER)) return null

  const metaMatch = body.match(/^META:\s*(\{.*\})$/m)
  const metaRaw = metaMatch?.[1] ?? null
  const parsedMeta = parseJson<Record<string, unknown>>(metaRaw)

  const descriptionIndex = body.indexOf("DESCRICAO:")
  const description =
    descriptionIndex >= 0 ? body.slice(descriptionIndex + "DESCRICAO:".length).trim() : body.trim()

  return {
    meta: {
      categoryId:
        typeof parsedMeta?.category_id === "string" && parsedMeta.category_id.trim()
          ? parsedMeta.category_id.trim()
          : "other",
      categoryLabel:
        typeof parsedMeta?.category_label === "string" && parsedMeta.category_label.trim()
          ? parsedMeta.category_label.trim()
          : "Outro",
      questionId: normalizeOptionalText(typeof parsedMeta?.question_id === "string" ? parsedMeta.question_id : null),
      questionNumber: normalizeOptionalNumber(parsedMeta?.question_number),
      totalQuestions: normalizeOptionalNumber(parsedMeta?.total_questions),
      contestId: normalizeOptionalText(typeof parsedMeta?.contest_id === "string" ? parsedMeta.contest_id : null),
      contestTitle: normalizeOptionalText(
        typeof parsedMeta?.contest_title === "string" ? parsedMeta.contest_title : null,
      ),
      subjectId: normalizeOptionalText(typeof parsedMeta?.subject_id === "string" ? parsedMeta.subject_id : null),
      subjectName: normalizeOptionalText(typeof parsedMeta?.subject_name === "string" ? parsedMeta.subject_name : null),
      examBoardName: normalizeOptionalText(
        typeof parsedMeta?.exam_board_name === "string" ? parsedMeta.exam_board_name : null,
      ),
      mode:
        parsedMeta?.mode === "questoes" || parsedMeta?.mode === "simulado"
          ? parsedMeta.mode
          : null,
      pageUrl: normalizeOptionalText(typeof parsedMeta?.page_url === "string" ? parsedMeta.page_url : null),
      sentAt: normalizeOptionalText(typeof parsedMeta?.sent_at === "string" ? parsedMeta.sent_at : null),
    },
    description,
  }
}
