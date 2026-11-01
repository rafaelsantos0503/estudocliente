// Monitoramento de paginas do PCI Concursos (admin). Contratos de /admin/contest-watch/*.

export const CONTEST_WATCH_UPDATED_EVENT = "qs-contest-watch-updated"

export type ContestWatchSource = {
  id: string
  url: string
  label: string
  is_active: boolean
  created_at: string
  last_checked_at: string | null
  last_success_at: string | null
  last_error: string | null
  items_total: number
  items_open: number
  items_new: number
}

export type ContestWatchItem = {
  id: string
  source_id: string
  source_label: string
  external_url: string
  org_name: string
  headline: string | null
  vacancies_text: string | null
  roles_text: string | null
  education_text: string | null
  registration_text: string | null
  registration_end: string | null
  is_open: boolean
  is_new: boolean
  first_seen_at: string
  updated_at: string
  draft: ContestDraft | null
  draft_error: string | null
  draft_updated_at: string | null
  contests: Array<{ id: string; title: string }>
}

export type ContestDraftRole = {
  name: string
  vacancies: number | null
  salary: number | null
  level: string | null
  subject_names: string[]
}

// Rascunho gerado pela IA a partir da noticia do PCI (e do edital, quando enviado).
export type ContestDraft = {
  org_name: string
  city: string | null
  state: string | null
  exam_board_name: string | null
  exam_board_url: string | null
  edital_number: string | null
  area: string | null
  registration_start: string | null
  registration_end: string | null
  exam_date: string | null
  fee_text: string | null
  steps: string[]
  roles: ContestDraftRole[]
  common_subject_names: string[]
  subjects_from_edital: boolean
  notes: string | null
  source_url: string
  edital_file_name: string | null
  generated_at: string
}

export type ContestDraftStatus = "planned" | "open" | "closed"

export type PublishContestDraftResponse = {
  contest_id: string
  created: boolean
  item: ContestWatchItem
}

const todayIso = () => {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

export const suggestContestStatus = (draft: Pick<ContestDraft, "registration_start" | "registration_end">): ContestDraftStatus => {
  const today = todayIso()
  if (draft.registration_start && draft.registration_start > today) return "planned"
  if (draft.registration_end) return draft.registration_end >= today ? "open" : "closed"
  return "planned"
}

export type ContestWatchCheckResult = {
  source_id: string
  ok: boolean
  error: string | null
  total: number
  new_count: number
  updated_count: number
}

export type ContestWatchFilter = "new" | "open" | "all"

export type ContestWatchStatus = "open" | "suspended" | "closed"

export const getContestWatchStatus = (item: ContestWatchItem): ContestWatchStatus => {
  if (item.is_open) return "open"
  if (/suspens/i.test(item.registration_text ?? "")) return "suspended"
  return "closed"
}

export const formatIsoDate = (value: string | null) => {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null
}

export const formatDateTime = (value: string | null) => {
  if (!value) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}
