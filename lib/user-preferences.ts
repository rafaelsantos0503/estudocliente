const USER_KEY = "qs_user_profile_v1"

export type UserPreferenceIds = {
  careerId?: string | null
  contestId?: string | null
  autoFiltersEnabled?: boolean | null
  autoCareerEnabled?: boolean | null
  autoContestEnabled?: boolean | null
}

type StoredUser = Record<string, unknown>

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const toTrimmedString = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

const firstStringInArray = (value: unknown): string | null => {
  if (!Array.isArray(value)) return null
  for (const item of value) {
    const candidate = toTrimmedString(item)
    if (candidate) return candidate
  }
  return null
}

const findFirstKey = (user: StoredUser | null, keys: string[]): string | null => {
  if (!user) return null
  for (const key of keys) {
    const candidate = toTrimmedString(user[key])
    if (candidate) return candidate
  }
  return null
}

const findFirstInArrayKeys = (user: StoredUser | null, keys: string[]): string | null => {
  if (!user) return null
  for (const key of keys) {
    const candidate = firstStringInArray(user[key])
    if (candidate) return candidate
  }
  return null
}

const toBoolean = (value: unknown): boolean | null => {
  if (typeof value === "boolean") return value
  if (typeof value === "number") {
    if (value === 1) return true
    if (value === 0) return false
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase()
    if (["true", "1", "yes", "sim"].includes(normalized)) return true
    if (["false", "0", "no", "nao"].includes(normalized)) return false
  }
  return null
}

const findFirstBooleanKey = (user: StoredUser | null, keys: string[]): boolean | null => {
  if (!user) return null
  for (const key of keys) {
    const candidate = toBoolean(user[key])
    if (candidate !== null) return candidate
  }
  return null
}

const CAREER_KEYS = [
  "careerPreferenceId",
  "career_preference_id",
  "carreiraPreferenciaPrimariaId",
  "careerPreferenciaPrimariaId",
  "profissaoPreferenciaPrimariaId",
  "careerId",
  "career_id",
  "carreira_id",
  "profissaoId",
  "profissao_id",
  "preferredCareerId",
] as const

const CAREER_LIST_KEYS = ["carreirasInteresseIds", "careersInteresseIds", "careerIds", "career_ids"] as const

const CONTEST_KEYS = [
  "contestPreferenceId",
  "contest_preference_id",
  "concursoPreferenciaPrimariaId",
  "contestId",
  "contest_id",
  "preferredContestId",
] as const

const CONTEST_LIST_KEYS = ["concursosInteresseIds", "contestIds", "contest_ids"] as const
const AUTO_FILTER_KEYS = [
  "autoFiltersEnabled",
  "auto_filters_enabled",
  "usarFiltrosAutomaticos",
  "usar_filtros_automaticos",
  "filtrosAutomaticos",
  "preferirFiltrosAutomaticos",
] as const
const AUTO_CAREER_KEYS = [
  "autoCareerEnabled",
  "auto_career_enabled",
  "autoProfissaoEnabled",
  "auto_profissao_enabled",
  "usarProfissaoAutomatica",
  "usar_profissao_automatica",
] as const
const AUTO_CONTEST_KEYS = [
  "autoContestEnabled",
  "auto_contest_enabled",
  "autoConcursoEnabled",
  "auto_concurso_enabled",
  "usarConcursoAutomatico",
  "usar_concurso_automatico",
] as const

const extractPreferencesFromUser = (user: StoredUser | null): UserPreferenceIds => {
  const careerId =
    findFirstKey(user, [...CAREER_KEYS]) || findFirstInArrayKeys(user, [...CAREER_LIST_KEYS])
  const contestId =
    findFirstKey(user, [...CONTEST_KEYS]) || findFirstInArrayKeys(user, [...CONTEST_LIST_KEYS])
  const autoFiltersEnabled = findFirstBooleanKey(user, [...AUTO_FILTER_KEYS])
  const autoCareerEnabled = findFirstBooleanKey(user, [...AUTO_CAREER_KEYS])
  const autoContestEnabled = findFirstBooleanKey(user, [...AUTO_CONTEST_KEYS])

  return {
    careerId: careerId ?? null,
    contestId: contestId ?? null,
    autoFiltersEnabled,
    autoCareerEnabled,
    autoContestEnabled,
  }
}

export const getStoredUserPreferences = (): UserPreferenceIds => {
  if (typeof window === "undefined") return {}
  const raw = window.localStorage.getItem(USER_KEY)
  const stored = parseJson<StoredUser>(raw)
  return extractPreferencesFromUser(stored)
}

export const updateStoredUserPreferences = (preferences: UserPreferenceIds): void => {
  if (typeof window === "undefined") return
  const raw = window.localStorage.getItem(USER_KEY)
  const stored = parseJson<StoredUser>(raw) ?? {}
  const next: StoredUser = { ...stored }
  if (preferences.careerId) {
    next.careerPreferenceId = preferences.careerId
  }
  if (preferences.contestId) {
    next.contestPreferenceId = preferences.contestId
  }
  if (typeof preferences.autoFiltersEnabled === "boolean") {
    next.autoFiltersEnabled = preferences.autoFiltersEnabled
  }
  if (typeof preferences.autoCareerEnabled === "boolean") {
    next.autoCareerEnabled = preferences.autoCareerEnabled
  }
  if (typeof preferences.autoContestEnabled === "boolean") {
    next.autoContestEnabled = preferences.autoContestEnabled
  }
  window.localStorage.setItem(USER_KEY, JSON.stringify(next))
}

export const mergeUserProfileWithPreferences = (
  serverUser: StoredUser | null,
  storedUser: StoredUser | null,
): StoredUser => {
  const merged: StoredUser = { ...(storedUser ?? {}), ...(serverUser ?? {}) }
  const serverPrefs = extractPreferencesFromUser(serverUser)
  const storedPrefs = extractPreferencesFromUser(storedUser)
  const careerId = serverPrefs.careerId ?? storedPrefs.careerId
  const contestId = serverPrefs.contestId ?? storedPrefs.contestId
  const autoFiltersEnabled = serverPrefs.autoFiltersEnabled ?? storedPrefs.autoFiltersEnabled
  const autoCareerEnabled = serverPrefs.autoCareerEnabled ?? storedPrefs.autoCareerEnabled
  const autoContestEnabled = serverPrefs.autoContestEnabled ?? storedPrefs.autoContestEnabled

  if (careerId) {
    merged.careerPreferenceId = careerId
  }
  if (contestId) {
    merged.contestPreferenceId = contestId
  }
  if (typeof autoFiltersEnabled === "boolean") {
    merged.autoFiltersEnabled = autoFiltersEnabled
  }
  if (typeof autoCareerEnabled === "boolean") {
    merged.autoCareerEnabled = autoCareerEnabled
  }
  if (typeof autoContestEnabled === "boolean") {
    merged.autoContestEnabled = autoContestEnabled
  }
  return merged
}
