import type { CronogramaItem, CronogramaRecord } from "./domain"

export type QuickRecordSeed = {
  date: string
  item: CronogramaItem
}

export type CronogramaRecordGroup = {
  record: CronogramaRecord
  count: number
  totalQuestions: number
}

export type PlannedItemCompletion = {
  records: CronogramaRecord[]
  totalQuestions: number
  targetQuestions: number | null
  remainingQuestions: number
  completed: boolean
}

export type StudyPlanView = "list" | "create"
export type StudyPlanWizardStep = 1 | 2 | 3 | 4 | 5 | 6
export type StudyPlanWizardSearchMode = "career" | "contest"

export type WizardAutoSubjectConfig = {
  difficulty: number
  weight: number
}

export type CareerOption = { id: string; name: string; imageUrl?: string | null }
export type ContestOption = {
  id: string
  name: string
  careerId?: string | null
  careerName?: string | null
  imageUrl?: string | null
  examDate?: string | null
  examTime?: string | null
  boardName?: string | null
  organization?: string | null
  education?: string | null
  area?: string | null
  status?: string | null
  statusLabel?: string | null
  vacancies?: number | null
  salaryMin?: number | null
  salaryMax?: number | null
  registrationEnd?: string | null
  examLocationCity?: string | null
  examLocationState?: string | null
  stepsCount?: number | null
  editalUrl?: string | null
  rectificationUrl?: string | null
  finalResultUrl?: string | null
  subjectCount?: number | null
  questionsCount?: number | null
}

export type ContestCardMeta = {
  id: string
  name: string | null
  imageUrl: string | null
  examDate: string | null
  boardName: string | null
  careerId: string | null
  careerName: string | null
  organization: string | null
  education: string | null
  area: string | null
  status: string | null
  statusLabel: string | null
  vacancies: number | null
  salaryMin: number | null
  salaryMax: number | null
  registrationEnd: string | null
  examTime: string | null
  examLocationCity: string | null
  examLocationState: string | null
  stepsCount: number | null
  subjectCount: number | null
  questionsCount: number | null
  editalUrl: string | null
  rectificationUrl: string | null
  finalResultUrl: string | null
}

export type SubjectOption = { id: string; name: string; color?: string | null }
export type ConfigStep = 1 | 2 | 3 | 4

export type ItemDraft = {
  day_of_week: number
  start_time: string
  end_time: string
  label: string
  type: string
  subject: string
  target_questions: string
  is_optional: boolean
}

export type ConfigSnapshot = {
  isCreatingPlan: boolean
  planName: string
  timezone: string
  weeklyGoal: string
  studyCycle: "daily" | "monthly" | "quarterly" | "four-monthly" | "semiannual" | "annual"
  studyDays: number[]
  planColor: string
  planFormErrors: Record<string, string>
  limitToExamDate: boolean
  draft: ItemDraft
  selectedCareerId: string | null
  selectedContestId: string | null
  selectedSubjectId: string | null
  preferredCareerId: string | null
  preferredContestId: string | null
  autoJumpEnabled: boolean
  careerSearch: string
  contestSearch: string
  subjectSearch: string
  currentConfigStep: ConfigStep
}

export type RecordContext = {
  careerId: string | null
  contestId: string | null
  subjectId: string | null
  careerName: string | null
  contestName: string | null
  subjectName: string | null
  careerImageUrl: string | null
  contestImageUrl: string | null
}

export type RecordFormSeed = {
  date: string
  start: string
  end: string
  type: string
  title: string
  subject: string
  target: string
  questions: string
  notes: string
  context: RecordContext | null
}

export type QuickCompleteRequest = {
  dateKey: string
  item: CronogramaItem
}

export type StudyPlanSubjectColorLink = {
  planId: string
  subjectId: string
  subjectName: string
  color: string
}

export type SubjectColorPickerState = {
  itemKey: string
  planId: string
  subjectId: string
  subjectName: string
  initialColor: string
  currentColor: string
}
