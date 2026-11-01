import { resolveImageUrl } from "@/lib/images"
import { toNullableNumber } from "./cronograma-formatters"
import type { ContestDetailResponse, ContestListItem } from "../types/api"
import type { ContestCardMeta, ContestOption } from "../types/ui"
import type { StudyPlan } from "../types/domain"

export const contestStatusLabels: Record<string, string> = {
  open: "Inscrições abertas",
  planned: "Edital previsto",
  upcoming: "Edital previsto",
  closed: "Encerrado",
  cancelled: "Cancelado",
  canceled: "Cancelado",
  suspended: "Suspenso",
  paused: "Pausado",
  ongoing: "Em andamento",
  in_progress: "Em andamento",
  draft: "Rascunho",
}

export const normalizeContestStatusValue = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")

export const resolveContestStatusLabel = (status?: string | null, statusLabel?: string | null) => {
  const rawLabel = statusLabel?.trim()
  if (rawLabel) {
    const mappedByLabel = contestStatusLabels[normalizeContestStatusValue(rawLabel)]
    if (mappedByLabel) return mappedByLabel
    return rawLabel
  }

  const mappedByStatus = contestStatusLabels[normalizeContestStatusValue(status)]
  if (mappedByStatus) return mappedByStatus

  return "A definir"
}

export const unwrapContestDetailResponse = (
  response: unknown,
  contestId?: string,
): ContestDetailResponse | null => {
  if (!response || typeof response !== "object") return null
  const responseRecord = response as Record<string, unknown>
  if ("contest" in responseRecord && responseRecord.contest && typeof responseRecord.contest === "object") {
    return responseRecord.contest as ContestDetailResponse
  }
  if ("item" in responseRecord && responseRecord.item && typeof responseRecord.item === "object") {
    return responseRecord.item as ContestDetailResponse
  }
  if ("data" in responseRecord) {
    const payload = responseRecord.data
    if (Array.isArray(payload)) {
      const normalizedContestId = contestId?.trim()
      if (!normalizedContestId) return payload[0] ?? null
      return payload.find((entry) => entry?.id === normalizedContestId) ?? payload[0] ?? null
    }
    if (payload && typeof payload === "object") {
      const payloadRecord = payload as Record<string, unknown>
      const nestedContest = payloadRecord.contest
      if (nestedContest && typeof nestedContest === "object")
        return nestedContest as ContestDetailResponse
      const nestedItem = payloadRecord.item
      if (nestedItem && typeof nestedItem === "object") return nestedItem as ContestDetailResponse
      const nestedData = payloadRecord.data
      if (Array.isArray(nestedData)) {
        const normalizedContestId = contestId?.trim()
        if (!normalizedContestId)
          return (nestedData[0] as ContestDetailResponse | undefined) ?? null
        return (
          (nestedData.find((entry) => {
            if (!entry || typeof entry !== "object") return false
            return (entry as { id?: string | null }).id === normalizedContestId
          }) as ContestDetailResponse | undefined) ??
          (nestedData[0] as ContestDetailResponse | undefined) ??
          null
        )
      }
      if (nestedData && typeof nestedData === "object") return nestedData as ContestDetailResponse
      return payload as ContestDetailResponse
    }
    return null
  }
  return response as ContestDetailResponse
}

export const getContestDetailCompletenessScore = (payload: ContestDetailResponse | null) => {
  if (!payload) return 0

  let score = 0
  if (
    payload.exam_board_name ||
    payload.exam_board ||
    payload.board ||
    payload.banca ||
    payload.banca_nome
  ) {
    score += 1
  }
  if (payload.level || payload.education) {
    score += 2
  }
  if (payload.area) {
    score += 2
  }
  if (toNullableNumber(payload.vacancies) != null) {
    score += 2
  }
  if (
    toNullableNumber(payload.salary_min) != null ||
    toNullableNumber(payload.salary_max) != null
  ) {
    score += 2
  }
  if (payload.registration_end || payload.registrationEnd) {
    score += 1
  }
  if (
    payload.exam_location_city ||
    payload.exam_location_state ||
    payload.examLocationCity ||
    payload.examLocationState
  ) {
    score += 1
  }
  if (payload.status || payload.status_label || payload.statusLabel) {
    score += 1
  }
  if (Array.isArray(payload.steps) && payload.steps.length > 0) {
    score += 1
  }
  return score
}

export const normalizeContestLookup = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()

export const buildContestCandidateNames = (
  ...values: Array<string | null | undefined>
) => {
  return values
    .map((value) => value?.trim() ?? "")
    .filter((value, index, list) => value.length > 0 && list.indexOf(value) === index)
}

export const isAiGeneratedContest = (contest: ContestListItem) => {
  const rawValue = contest.is_ai_generated ?? contest.isAiGenerated
  if (typeof rawValue === "boolean") return rawValue
  if (typeof rawValue === "number") return rawValue === 1
  if (typeof rawValue === "string") {
    const normalized = rawValue.trim().toLowerCase()
    return normalized === "true" || normalized === "1" || normalized === "yes"
  }
  return false
}

export const resolveContestBoardName = (contest: {
  exam_board_name?: string | null
  exam_board?:
    | string
    | {
        id?: string | null
        name?: string | null
      }
    | null
  board?: string | null
  banca?: string | null
  banca_nome?: string | null
}) => {
  if (typeof contest.exam_board === "object" && contest.exam_board) {
    const name = contest.exam_board.name?.trim()
    if (name) return name
  }

  if (typeof contest.exam_board === "string") {
    const board = contest.exam_board.trim()
    if (board) return board
  }

  return (
    contest.exam_board_name?.trim() ||
    contest.board?.trim() ||
    contest.banca?.trim() ||
    contest.banca_nome?.trim() ||
    null
  )
}

export const buildContestOptionFromListItem = (contest: ContestListItem): ContestOption => {
  const stepsLength =
    typeof contest.steps_count === "number" && Number.isFinite(contest.steps_count)
      ? contest.steps_count
      : null

  return {
    id: contest.id,
    name: contest.nome ?? contest.title ?? contest.name ?? "Concurso",
    careerId: contest.career_id ?? contest.careerId ?? null,
    careerName: contest.career_name?.trim() || null,
    imageUrl: resolveImageUrl(contest.image_url ?? contest.imageUrl),
    examDate: contest.exam_date ?? contest.examDate ?? null,
    examTime: contest.exam_time ?? null,
    boardName: resolveContestBoardName(contest),
    organization: contest.scope?.trim() || null,
    education: contest.level?.trim() || contest.education?.trim() || null,
    area: contest.area?.trim() || null,
    status: contest.status?.trim() || null,
    statusLabel: contest.status_label?.trim() || null,
    vacancies:
      typeof contest.vacancies === "number" && Number.isFinite(contest.vacancies)
        ? contest.vacancies
        : null,
    salaryMin: toNullableNumber(contest.salary_min ?? contest.salaryMin),
    salaryMax: toNullableNumber(contest.salary_max ?? contest.salaryMax),
    registrationEnd: contest.registration_end ?? null,
    examLocationCity: contest.exam_location_city?.trim() || null,
    examLocationState: contest.exam_location_state?.trim() || null,
    stepsCount: stepsLength,
    editalUrl: contest.edital_url?.trim() || null,
    rectificationUrl: contest.rectification_url?.trim() || null,
    finalResultUrl: contest.final_result_url?.trim() || null,
    subjectCount:
      typeof contest.subject_count === "number" && Number.isFinite(contest.subject_count)
        ? contest.subject_count
        : null,
    questionsCount:
      typeof contest.questions_count === "number" && Number.isFinite(contest.questions_count)
        ? contest.questions_count
        : null,
  }
}

export const buildContestCardMetaFromContestOption = (contest: ContestOption): ContestCardMeta => {
  return {
    id: contest.id,
    name: contest.name?.trim() || null,
    imageUrl: resolveImageUrl(contest.imageUrl) || null,
    examDate: contest.examDate ?? null,
    boardName: contest.boardName ?? null,
    careerId: contest.careerId ?? null,
    careerName: contest.careerName ?? null,
    organization: contest.organization ?? null,
    education: contest.education ?? null,
    area: contest.area ?? null,
    status: contest.status ?? null,
    statusLabel: contest.statusLabel ?? null,
    vacancies: toNullableNumber(contest.vacancies),
    salaryMin: toNullableNumber(contest.salaryMin),
    salaryMax: toNullableNumber(contest.salaryMax),
    registrationEnd: contest.registrationEnd ?? null,
    examTime: contest.examTime ?? null,
    examLocationCity: contest.examLocationCity ?? null,
    examLocationState: contest.examLocationState ?? null,
    stepsCount:
      typeof contest.stepsCount === "number" && Number.isFinite(contest.stepsCount)
        ? contest.stepsCount
        : null,
    subjectCount:
      typeof contest.subjectCount === "number" && Number.isFinite(contest.subjectCount)
        ? contest.subjectCount
        : null,
    questionsCount:
      typeof contest.questionsCount === "number" && Number.isFinite(contest.questionsCount)
        ? contest.questionsCount
        : null,
    editalUrl: contest.editalUrl ?? null,
    rectificationUrl: contest.rectificationUrl ?? null,
    finalResultUrl: contest.finalResultUrl ?? null,
  }
}

export const buildContestCardMetaFromStudyPlan = (studyPlan: StudyPlan): ContestCardMeta | null => {
  const contestId = studyPlan.contest_id?.trim()
  if (!contestId) return null

  return {
    id: contestId,
    name: studyPlan.contest_name?.trim() || null,
    imageUrl: resolveImageUrl(studyPlan.contest_image_url) || null,
    examDate: studyPlan.contest_exam_date ?? null,
    boardName: studyPlan.contest_board_name?.trim() || null,
    careerId: studyPlan.career_id ?? null,
    careerName: studyPlan.career_name?.trim() || null,
    organization: studyPlan.contest_scope?.trim() || null,
    education: studyPlan.contest_level?.trim() || null,
    area: studyPlan.contest_area?.trim() || null,
    status: studyPlan.contest_status?.trim() || null,
    statusLabel: studyPlan.contest_status_label?.trim() || null,
    vacancies: toNullableNumber(studyPlan.contest_vacancies),
    salaryMin: toNullableNumber(studyPlan.contest_salary_min),
    salaryMax: toNullableNumber(studyPlan.contest_salary_max),
    registrationEnd: studyPlan.contest_registration_end ?? null,
    examTime: studyPlan.contest_exam_time ?? null,
    examLocationCity: studyPlan.contest_exam_location_city?.trim() || null,
    examLocationState: studyPlan.contest_exam_location_state?.trim() || null,
    stepsCount: null,
    subjectCount: null,
    questionsCount: null,
    editalUrl: null,
    rectificationUrl: null,
    finalResultUrl: null,
  }
}
