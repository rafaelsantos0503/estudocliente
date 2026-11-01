export type StudyPlanCycleValue =
  | "daily"
  | "monthly"
  | "quarterly"
  | "four-monthly"
  | "semiannual"
  | "annual"

export type StudyPlanGoalType = "questoes" | "provas" | "revisoes" | "horarios" | "estudo"
export type StudyPlanBuildMode = "manual" | "automatic"

export type CronogramaItem = {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  label: string
  type: string
  subject?: string | null
  target_questions?: number | null
  is_optional?: boolean
  duration_minutes?: number
  career_id?: string | null
  contest_id?: string | null
  subject_id?: string | null
  career_name?: string | null
  contest_name?: string | null
  career_image_url?: string | null
  contest_image_url?: string | null
  color?: string | null
}

export type CronogramaPlan = {
  id: string
  name: string
  timezone: string
  weekly_goal_minutes: number
  cycle: StudyPlanCycleValue
  cycle_days: number[]
  is_active: boolean
  updated_at: string
  color?: string | null
  career_id?: string | null
  contest_id?: string | null
  subject_id?: string | null
  career_name?: string | null
  contest_name?: string | null
  subject_name?: string | null
  career_image_url?: string | null
  contest_image_url?: string | null
}

export type CronogramaSummary = {
  weekly_goal_minutes: number
  planned_week_minutes: number
  planned_today_minutes: number
  planned_today_items: number
  days: Array<{ day_of_week: number; total_minutes: number; total_items: number }>
}

export type CronogramaResponse = {
  plan: CronogramaPlan | null
  items: CronogramaItem[]
  summary: CronogramaSummary
}

export type CronogramaPlansResponse = {
  plans: CronogramaPlan[]
}

export type CronogramaRecord = {
  id: string
  title: string
  type: string
  subject?: string | null
  started_at: string
  ended_at: string
  duration_minutes: number
  questions_count?: number | null
  notes?: string | null
}

export type CronogramaRecordsResponse = {
  data: CronogramaRecord[]
}

export type StudyPlanGoal = {
  id: string
  type: StudyPlanGoalType
  target: string
  start_time: string
  end_time: string
  cycle: StudyPlanCycleValue
  cycle_days: number[]
  limit_to_exam_date: boolean
  interval_weeks?: number
  week_offset?: number
}

export type StudyPlanSubject = {
  id: string
  name: string
  color: string
  goals: StudyPlanGoal[]
  planned_sessions_per_week?: number
  minutes_per_session?: number
  weekly_questions_target?: number
  cadence_weeks?: number
  in_rotation?: boolean
  rotation_reason?: string | null
  priority_score?: number
  difficulty?: number
  weight?: number
}

export type StudyPlanSession = {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  minutes: number
  order: number
  subject_id: string
  subject_name: string
  subject_color?: string | null
  difficulty?: number
  weight?: number
  study_minutes: number
  questions_minutes: number
  questions_target: number
  session_type?: "estudo" | "simulado"
  interval_weeks?: number
}

export type PlannerDayBreakdown = {
  day_of_week: number
  available_minutes?: number
  planned_minutes: number
  review_minutes?: number
  sessions: number
  subjects: number
  questions: number
}

export type PlannerSummary = {
  planner_version?: string
  requested_week_minutes?: number
  normalized_week_minutes?: number
  capped_week_minutes?: boolean
  day_minutes?: number
  review_minutes_week?: number
  study_question_minutes_week?: number
  sessions_per_day?: number
  total_sessions_week?: number
  unique_subjects_week?: number
  rotation_subjects?: number
  mock_exam_sessions?: number
  warnings?: string[]
  day_breakdown?: PlannerDayBreakdown[]
}

export type StudyPlanAutoConfig = {
  daily_hours: number
  weekly_hours: number
  study_days: number[]
  preferred_window?: "manha" | "tarde" | "noite" | "flexivel"
  block_duration_minutes?: number
  spaced_reviews_enabled?: boolean
  biweekly_mock_exams_enabled?: boolean
  review_ratio?: number
  minutes_per_question?: number
  seed?: number
}

export type StudyPlanAutoSubject = {
  id: string
  name: string
  color?: string | null
  difficulty?: number
  weight?: number
  accuracy_rate?: number
  last_studied_at?: string
  pending_reviews?: number
  mastered?: boolean
}

export type StudyPlan = {
  id: string
  name: string
  updated_at: string
  subjects: StudyPlanSubject[]
  sessions?: StudyPlanSession[]
  build_mode?: StudyPlanBuildMode
  auto_config?: StudyPlanAutoConfig | null
  auto_subjects?: StudyPlanAutoSubject[]
  planner_summary?: PlannerSummary | null
  rotation_subjects?: StudyPlanSubject[]
  career_id: string | null
  contest_id: string | null
  career_name?: string | null
  contest_name?: string | null
  career_image_url?: string | null
  contest_image_url?: string | null
  contest_exam_date?: string | null
  contest_board_name?: string | null
  contest_status?: string | null
  contest_status_label?: string | null
  contest_area?: string | null
  contest_scope?: string | null
  contest_level?: string | null
  contest_vacancies?: number | null
  contest_salary_min?: number | null
  contest_salary_max?: number | null
  contest_registration_end?: string | null
  contest_exam_time?: string | null
  contest_exam_location_city?: string | null
  contest_exam_location_state?: string | null
}

export type StudyPlanListResponse = {
  data: StudyPlan[]
}

export type StudyPlanSaveResponse = {
  data: StudyPlan
}

export type StudyPlanAutomaticPreviewRequest = {
  id?: string
  name?: string
  career_id?: string | null
  contest_id?: string | null
  auto_config: StudyPlanAutoConfig
  auto_subjects: StudyPlanAutoSubject[]
}

export type StudyPlanAutomaticPreviewResponse = {
  data: StudyPlan
}

export type CareerResponse = {
  careers: Array<{ id: string; name: string; image_url?: string | null; imageUrl?: string | null }>
}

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

export type ContestListResponse = {
  data?: ContestListItem[]
  contests?: ContestListItem[]
  pagination?: {
    page: number
    page_size: number
    total: number
    total_pages: number
  }
}

export type SubjectsResponse = {
  subjects: Array<{ id: string; name: string; color?: string | null }>
  page?: number
  page_size?: number
  has_more?: boolean
  total?: number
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

export type CronogramaPayloadItemDto = {
  id?: string
  day_of_week: number
  start_time: string
  end_time: string
  label: string
  type: string
  subject?: string
  target_questions?: number
  is_optional?: boolean
}

export type SaveCronogramaDto = {
  name: string
  timezone: string
  cycle: StudyPlanCycleValue
  cycle_days?: number[]
  color?: string
  weekly_goal_minutes?: number
  career_id?: string
  contest_id?: string
  subject_id?: string
  items?: CronogramaPayloadItemDto[]
}

export type ActivateCronogramaPlanDto = {
  is_active: boolean
}

export type DeleteCronogramaPlanDto = {
  plan_id: string
}

export type ListCronogramaRecordsDto = {
  from: string
  to: string
  plan_id?: string
}

export type SaveCronogramaRecordDto = {
  title: string
  type: string
  subject?: string
  questions_count?: number
  started_at: string
  ended_at: string
  notes?: string
  plan_id?: string
}

export type UpdateCronogramaRecordDto = Omit<SaveCronogramaRecordDto, "plan_id">

export type ListCareersQueryDto = {
  q?: string
  page?: number
  page_size?: number
}

export type ListPublicContestsQueryDto = {
  career_id?: string
  is_ai_generated?: string | boolean
  exclude_study_plan_for_me?: string | boolean
  include_contest_id?: string
  q?: string
  page?: number
  page_size?: number
  view?: string
}

export type ListSubjectsQueryDto = {
  contest_id: string
  all_subjects?: string
  q?: string
  page?: number
  page_size?: number
}

export type SearchContestDetailsQueryDto = {
  view?: string
  page?: number | string
  page_size?: number | string
  q?: string
}

export type SaveStudyPlanDto = {
  id?: string
  name: string
  career_id?: string | null
  contest_id?: string | null
  subjects: StudyPlanSubject[]
  build_mode: StudyPlanBuildMode
  auto_config?: StudyPlanAutoConfig
  auto_subjects?: StudyPlanAutoSubject[]
  sessions?: StudyPlanSession[]
  planner_summary?: PlannerSummary | null
  rotation_subjects?: StudyPlanSubject[]
}
