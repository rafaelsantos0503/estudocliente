import { STUDY_CYCLE_OPTIONS, STUDY_GOAL_TYPE_VALUES } from "../cronograma-constants"

export type CronogramaSummary = {
  weekly_goal_minutes: number
  planned_week_minutes: number
  planned_today_minutes: number
  planned_today_items: number
  days: Array<{ day_of_week: number; total_minutes: number; total_items: number }>
}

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
  session_type?: "estudo" | "simulado"
  interval_weeks?: number
}

export type CronogramaPlan = {
  id: string
  name: string
  timezone: string
  weekly_goal_minutes: number
  cycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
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

export type StudyPlanGoalType = (typeof STUDY_GOAL_TYPE_VALUES)[number]

export type StudyPlanGoal = {
  id: string
  type: StudyPlanGoalType
  target: string
  start_time: string
  end_time: string
  cycle: (typeof STUDY_CYCLE_OPTIONS)[number]["value"]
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

export type StudyPlanBuildMode = "manual" | "automatic"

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
