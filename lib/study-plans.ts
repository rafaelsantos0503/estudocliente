import { ApiError, apiFetch } from "@/lib/http"

const STUDY_PLANS_PATH = "/cronograma/study-plans"
const HOME_VIEW_NAME = "home"
const HOME_VIEW_FALLBACK_STATUSES = new Set([400, 404, 422])

let studyPlansHomeViewSupported: boolean | null = null

const buildStudyPlansPath = (params?: URLSearchParams, options?: { includeHomeView?: boolean }) => {
  const query = new URLSearchParams(params?.toString() ?? "")
  if (options?.includeHomeView) {
    query.set("view", HOME_VIEW_NAME)
  }
  const queryString = query.toString()
  return queryString ? `${STUDY_PLANS_PATH}?${queryString}` : STUDY_PLANS_PATH
}

const shouldFallbackToLegacyStudyPlans = (error: unknown) =>
  error instanceof ApiError && HOME_VIEW_FALLBACK_STATUSES.has(error.status)

type FetchHomeStudyPlansOptions = {
  init?: RequestInit
  params?: URLSearchParams
}

export async function fetchHomeStudyPlans<T>({ init, params }: FetchHomeStudyPlansOptions = {}): Promise<T> {
  const fallbackPath = buildStudyPlansPath(params)
  if (studyPlansHomeViewSupported === false) {
    return apiFetch<T>(fallbackPath, init)
  }

  const preferredPath = buildStudyPlansPath(params, { includeHomeView: true })
  try {
    const response = await apiFetch<T>(preferredPath, init)
    studyPlansHomeViewSupported = true
    return response
  } catch (error) {
    if (!shouldFallbackToLegacyStudyPlans(error)) {
      throw error
    }
    studyPlansHomeViewSupported = false
    if (preferredPath === fallbackPath) {
      throw error
    }
    return apiFetch<T>(fallbackPath, init)
  }
}
