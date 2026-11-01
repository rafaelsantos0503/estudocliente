import type {
  CronogramaItem,
  CronogramaPlan,
  CronogramaSummary,
  StudyPlanAutoConfig,
  StudyPlanAutoSubject,
  StudyPlanBuildMode,
  StudyPlanSubject,
} from "./domain"

export type ContestListItem = {
  id: string
  nome?: string | null
  title?: string | null
  name?: string | null
  is_ai_generated?: boolean | string | number | null
  isAiGenerated?: boolean | string | number | null
  career_id?: string | null
  careerId?: string | null
  image_url?: string | null
  imageUrl?: string | null
  exam_date?: string | null
  examDate?: string | null
  exam_board_name?: string | null
  exam_board?: string | null
  board?: string | null
  banca?: string | null
  banca_nome?: string | null
  status?: string | null
  status_label?: string | null
  registration_end?: string | null
  exam_time?: string | null
  area?: string | null
  scope?: string | null
  level?: string | null
  education?: string | null
  vacancies?: number | null
  exam_location_city?: string | null
  exam_location_state?: string | null
  career_name?: string | null
  edital_url?: string | null
  rectification_url?: string | null
  final_result_url?: string | null
  subject_count?: number | null
  questions_count?: number | null
  steps_count?: number | null
  salary_min?: number | string | null
  salary_max?: number | string | null
  salaryMin?: number | string | null
  salaryMax?: number | string | null
}

export type ContestDetailResponse = {
  id: string
  nome?: string | null
  title?: string | null
  image_url?: string | null
  imageUrl?: string | null
  exam_date?: string | null
  examDate?: string | null
  exam_time?: string | null
  examTime?: string | null
  registration_end?: string | null
  registrationEnd?: string | null
  status?: string | null
  status_label?: string | null
  statusLabel?: string | null
  vacancies?: number | null
  salary_min?: number | string | null
  salary_max?: number | string | null
  scope?: string | null
  level?: string | null
  education?: string | null
  area?: string | null
  steps?: string[] | null
  edital_url?: string | null
  rectification_url?: string | null
  final_result_url?: string | null
  subject_count?: number | null
  questions_count?: number | null
  steps_count?: number | null
  exam_location_city?: string | null
  exam_location_state?: string | null
  examLocationCity?: string | null
  examLocationState?: string | null
  exam_board_name?: string | null
  exam_board?: string | { id?: string | null; name?: string | null } | null
  board?: string | null
  banca?: string | null
  banca_nome?: string | null
  career_id?: string | null
  career_name?: string | null
  career?: { id?: string | null; name?: string | null } | null
}

export type ContestDetailApiResponse =
  | ContestDetailResponse
  | {
      data?: ContestDetailResponse | ContestDetailResponse[] | null
      contest?: ContestDetailResponse | null
      item?: ContestDetailResponse | null
    }

export type StudyPlanAutomaticPreviewRequest = {
  id?: string
  name?: string
  career_id?: string | null
  contest_id?: string | null
  auto_config: StudyPlanAutoConfig
  auto_subjects: StudyPlanAutoSubject[]
}

export type CareerResponse = {
  careers: Array<{ id: string; name: string; image_url?: string | null; imageUrl?: string | null }>
}

export type SubjectsResponse = {
  subjects: Array<{ id: string; name: string; color?: string | null }>
  page?: number
  page_size?: number
  has_more?: boolean
  total?: number
}

export type CronogramaResponse = {
  plan: CronogramaPlan | null
  items: CronogramaItem[]
  summary: CronogramaSummary
}

export type SaveStudyPlanPayload = {
  id: string
  name: string
  career_id: string | null
  contest_id: string | null
  build_mode: StudyPlanBuildMode
  subjects: StudyPlanSubject[]
  auto_config?: StudyPlanAutoConfig
  auto_subjects?: StudyPlanAutoSubject[]
}
