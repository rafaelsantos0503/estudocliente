import { apiFetch } from "@/lib/http"

import type {
  ActivateCronogramaPlanDto,
  CareerResponse,
  ContestDetailApiResponse,
  ContestDetailResponse,
  ContestListResponse,
  CronogramaPlansResponse,
  CronogramaRecord,
  CronogramaRecordsResponse,
  CronogramaResponse,
  DeleteCronogramaPlanDto,
  ListCareersQueryDto,
  ListCronogramaRecordsDto,
  ListPublicContestsQueryDto,
  ListSubjectsQueryDto,
  SaveCronogramaDto,
  SaveCronogramaRecordDto,
  SaveStudyPlanDto,
  SearchContestDetailsQueryDto,
  StudyPlanAutomaticPreviewRequest,
  StudyPlanAutomaticPreviewResponse,
  StudyPlanListResponse,
  StudyPlanSaveResponse,
  SubjectsResponse,
  UpdateCronogramaRecordDto,
} from "./contracts"

type FetchOptions = {
  signal?: AbortSignal
  cache?: RequestCache
}

const toQueryString = (params: Record<string, string | number | null | undefined>) => {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value == null) return
    const normalized = typeof value === "number" ? String(value) : value.trim()
    if (!normalized) return
    search.set(key, normalized)
  })
  const query = search.toString()
  return query ? `?${query}` : ""
}

const buildCronogramaEndpoint = (planId?: string | null) => {
  const normalized = (planId ?? "").trim()
  if (!normalized) return "/cronograma"
  return `/cronograma?plan_id=${encodeURIComponent(normalized)}`
}

export const fetchCronograma = (planId?: string | null, options?: FetchOptions) => {
  return apiFetch<CronogramaResponse>(buildCronogramaEndpoint(planId), {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const fetchCronogramaPlans = (options?: FetchOptions) => {
  return apiFetch<CronogramaPlansResponse>("/cronograma/plans", {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const createCronograma = (payload: SaveCronogramaDto) => {
  return apiFetch<CronogramaResponse>("/cronograma", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export const updateCronograma = (payload: SaveCronogramaDto, planId?: string | null) => {
  return apiFetch<CronogramaResponse>(buildCronogramaEndpoint(planId), {
    method: "PUT",
    body: JSON.stringify(payload),
  })
}

export const activateCronogramaPlan = (planId: string, payload: ActivateCronogramaPlanDto) => {
  return apiFetch<CronogramaResponse>(buildCronogramaEndpoint(planId), {
    method: "PUT",
    body: JSON.stringify(payload),
  })
}

export const deleteCronogramaPlan = (planId: string, payload?: DeleteCronogramaPlanDto) => {
  const bodyPayload = payload ?? { plan_id: planId }
  return apiFetch<CronogramaResponse>(buildCronogramaEndpoint(planId), {
    method: "DELETE",
    body: JSON.stringify(bodyPayload),
  })
}

export const fetchCronogramaRecords = (query: ListCronogramaRecordsDto, options?: FetchOptions) => {
  const endpoint = `/cronograma/records${toQueryString({
    from: query.from,
    to: query.to,
    plan_id: query.plan_id,
  })}`
  return apiFetch<CronogramaRecordsResponse>(endpoint, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const createCronogramaRecord = (payload: SaveCronogramaRecordDto) => {
  return apiFetch<CronogramaRecord>("/cronograma/records", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export const updateCronogramaRecord = (recordId: string, payload: UpdateCronogramaRecordDto) => {
  return apiFetch<CronogramaRecord>(`/cronograma/records/${recordId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  })
}

export const deleteCronogramaRecord = (recordId: string) => {
  return apiFetch(`/cronograma/records/${recordId}`, { method: "DELETE" })
}

export const fetchStudyPlans = (options?: FetchOptions) => {
  return apiFetch<StudyPlanListResponse>("/cronograma/study-plans", {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const saveStudyPlan = (payload: SaveStudyPlanDto) => {
  return apiFetch<StudyPlanSaveResponse>("/cronograma/study-plans", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export const deleteStudyPlan = (studyPlanId: string) => {
  return apiFetch(`/cronograma/study-plans/${studyPlanId}`, { method: "DELETE" })
}

export const previewStudyPlan = (payload: StudyPlanAutomaticPreviewRequest) => {
  return apiFetch<StudyPlanAutomaticPreviewResponse>("/cronograma/study-plans/preview", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export const fetchCareers = (query?: ListCareersQueryDto, options?: FetchOptions) => {
  const endpoint = `/filters/careers${toQueryString({
    q: query?.q,
    page: query?.page,
    page_size: query?.page_size,
  })}`
  return apiFetch<CareerResponse>(endpoint, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const fetchPublicContests = (
  query?: ListPublicContestsQueryDto,
  options?: FetchOptions & { picker?: boolean },
) => {
  const route = options?.picker ? "/public/contests/picker" : "/public/contests"
  const endpoint = `${route}${toQueryString({
    career_id: query?.career_id,
    is_ai_generated:
      typeof query?.is_ai_generated === "boolean"
        ? String(query.is_ai_generated)
        : query?.is_ai_generated,
    exclude_study_plan_for_me:
      typeof query?.exclude_study_plan_for_me === "boolean"
        ? String(query.exclude_study_plan_for_me)
        : query?.exclude_study_plan_for_me,
    include_contest_id: query?.include_contest_id,
    q: query?.q,
    page: query?.page,
    page_size: query?.page_size,
    view: query?.view,
  })}`
  return apiFetch<ContestListResponse>(endpoint, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const fetchSubjects = (query: ListSubjectsQueryDto, options?: FetchOptions) => {
  const endpoint = `/filters/subjects${toQueryString({
    contest_id: query.contest_id,
    all_subjects: query.all_subjects,
    q: query.q,
    page: query.page,
    page_size: query.page_size,
  })}`
  return apiFetch<SubjectsResponse>(endpoint, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const searchContestDetails = (
  query: SearchContestDetailsQueryDto,
  options?: FetchOptions,
) => {
  const endpoint = `/contests${toQueryString({
    view: query.view,
    page: query.page,
    page_size: query.page_size,
    q: query.q,
  })}`
  return apiFetch<{ data?: ContestDetailResponse[] | null }>(endpoint, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}

export const fetchContestDetail = (path: string, options?: FetchOptions) => {
  return apiFetch<ContestDetailApiResponse>(path, {
    method: "GET",
    cache: options?.cache ?? "no-store",
    signal: options?.signal,
  })
}
