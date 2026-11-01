import { type AvailabilityDayKey } from "@/components/availability-picker"

export const QUICK_RECORD_SEED_KEY = "cronogramaQuickRecordSeed"
export const CRONOGRAMA_ACTIVE_STUDY_PLAN_EVENT = "qs-cronograma-active-study-plan-change"
export const CRONOGRAMA_ACTIVE_STUDY_PLAN_STORAGE_KEY = "qs-cronograma-active-study-plan-id"
export const CRONOGRAMA_ACTIVE_CONTEST_STORAGE_KEY = "qs-cronograma-active-contest-id"

export const WEEK_DAYS = [
  { value: 1, label: "Segunda", short: "Seg" },
  { value: 2, label: "Terça", short: "Ter" },
  { value: 3, label: "Quarta", short: "Qua" },
  { value: 4, label: "Quinta", short: "Qui" },
  { value: 5, label: "Sexta", short: "Sex" },
  { value: 6, label: "Sábado", short: "Sab" },
  { value: 0, label: "Domingo", short: "Dom" },
]
export const WEEK_DAY_CHART_ORDER = WEEK_DAYS.map((day) => day.value)
export const WEEKDAY_TO_AVAILABILITY_DAY: Record<number, AvailabilityDayKey> = {
  1: "seg",
  2: "ter",
  3: "qua",
  4: "qui",
  5: "sex",
  6: "sab",
  0: "dom",
}
export const AVAILABILITY_DAY_TO_WEEKDAY: Record<AvailabilityDayKey, number> = {
  seg: 1,
  ter: 2,
  qua: 3,
  qui: 4,
  sex: 5,
  sab: 6,
  dom: 0,
}
export const AUTO_DEFAULT_DAILY_HOURS = 3
export const AUTO_DEFAULT_STUDY_DAYS = [1, 2, 3, 4, 5] as const
export const AUTO_DEFAULT_WEEKLY_HOURS = AUTO_DEFAULT_DAILY_HOURS * AUTO_DEFAULT_STUDY_DAYS.length
export const DEFAULT_WIZARD_PLAN_MODE = "automatic" as const

export const ROUTINE_TYPE_VALUES = ["teoria", "questoes", "revisao", "simulado", "resumo"] as const

export const TYPE_OPTIONS: Array<{ value: (typeof ROUTINE_TYPE_VALUES)[number]; label: string }> = [
  { value: "teoria", label: "Teoria" },
  { value: "questoes", label: "Questões" },
  { value: "revisao", label: "Revisão" },
  { value: "simulado", label: "Simulado" },
  { value: "resumo", label: "Resumo" },
]

export const STUDY_GOAL_TYPE_VALUES = ["questoes", "provas", "revisoes", "horarios", "estudo"] as const

export const STUDY_GOAL_OPTIONS: Array<{ value: (typeof STUDY_GOAL_TYPE_VALUES)[number]; label: string }> = [
  { value: "questoes", label: "Meta de questões" },
  { value: "provas", label: "Meta de provas" },
  { value: "revisoes", label: "Meta de revisões" },
  { value: "horarios", label: "Horário de estudo" },
  { value: "estudo", label: "Meta de estudo" },
]

export const STUDY_CYCLE_OPTIONS = [
  { value: "daily", label: "Diário (por dia)" },
  { value: "monthly", label: "Mensal" },
  { value: "quarterly", label: "Trimestral" },
  { value: "four-monthly", label: "Quadrimestral" },
  { value: "semiannual", label: "Semestral" },
  { value: "annual", label: "Anual" },
] as const

export const STUDY_WIZARD_STEPS = [
  { step: 1, label: "Profissão" },
  { step: 2, label: "Concurso" },
  { step: 3, label: "Matérias" },
  { step: 4, label: "Estratégia" },
  { step: 5, label: "Disponibilidade" },
  { step: 6, label: "Refinamento" },
] as const
export const STUDY_WIZARD_STEPS_DIRECT_CONTEST = [
  { step: 2, label: "Concurso" },
  { step: 3, label: "Matérias" },
  { step: 4, label: "Estratégia" },
  { step: 5, label: "Disponibilidade" },
  { step: 6, label: "Refinamento" },
] as const

export const TYPE_PILL_CLASS: Record<string, string> = {
  teoria: "bg-[rgba(79,107,255,0.15)] text-[color:var(--brand-blue)]",
  questoes: "bg-[rgba(91,92,255,0.16)] text-[color:var(--brand-blue-violet)]",
  revisao: "bg-[rgba(122,77,255,0.16)] text-[color:var(--brand-purple)]",
  simulado: "bg-[rgba(30,42,79,0.12)] text-[color:var(--brand-blue-dark)]",
  resumo: "bg-[rgba(52,211,153,0.16)] text-emerald-700",
  livre: "bg-[rgba(15,23,42,0.08)] text-[color:var(--ds-muted)]",
}

export const PLAN_COLOR_VALUES = [
  "#4F6BFF",
  "#5B5CFF",
  "#7A4DFF",
  "#1E2A4F",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#0EA5E9",
] as const

export const SUBJECT_AUTO_COLOR_SEED_VALUES = [
  "#4F6BFF",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#0EA5E9",
  "#7A4DFF",
  "#1E2A4F",
  "#14B8A6",
  "#E11D48",
  "#16A34A",
  "#D97706",
  "#0369A1",
] as const

export const GRID_PAGE_SIZE = 15
export const WIZARD_GRID_PAGE_SIZE = 18
export const GRID_SCROLL_THRESHOLD = 80
export const CONFIG_STEP_FADE_MS = 300
export const TODAY_SCHEDULE_PAGE_SIZE = 10
export const AUTO_SUBJECT_NAME_MAX_LENGTH = 160
export const BACK_BUTTON_CLASSNAME =
  "rounded-full !border-[rgba(122,77,255,1)] !bg-[rgba(122,77,255,1)] !text-white shadow-sm hover:!border-[rgba(108,68,228,1)] hover:!bg-[rgba(108,68,228,1)]"

export const PLANNER_EMPTY_COPY = {
  compactNoRecords: "Sem registros.",
  metaDayNoPlan: "Sem planejamento para hoje.",
  metaWeekNoPlan: "Sem planejamento para esta semana.",
  metaMonthNoPlan: "Sem planejamento para este mês.",
  mainNoPlanTitle: "Crie seu primeiro planejamento",
  mainNoPlanDescription: "Monte um planejamento para liberar calendário, metas e rotina diária.",
  todayScheduleNoDataTitle: "Sem horários planejados para hoje",
  todayScheduleNoDataDescription: "Crie um planejamento para começar sua rotina diária.",
  createPlanActionLabel: "Criar planejamento",
  studyPlansNoDataTitle: "Sem planejamentos cadastrados",
  studyPlansNoDataDescription: "Crie um planejamento para organizar sua rotina de estudos.",
  studyPlansNoResultsTitle: "Nenhum planejamento encontrado",
  studyPlansNoResultsDescription: "Ajuste sua busca para localizar um planejamento existente.",
  wizardCareersNoDataTitle: "Nenhuma profissão encontrada.",
  wizardContestsNoDataTitle: "Nenhum concurso encontrado.",
  wizardSubjectsNoDataTitle: "Nenhuma matéria vinculada ao concurso atual.",
  wizardSubjectsNoDataDescription: 'Use "TODAS AS MATÉRIAS" para carregar tudo.',
  wizardStrategyRequired: "Selecione uma estratégia para continuar.",
  wizardStrategyRequiredDescription: "Escolha Manual ou Automático para liberar a configuração.",
  wizardSelectSubjectsRequired: "Selecione matérias para configurar o planejamento.",
  contestSwitchNoDataTitle: "Sem planejamentos para trocar",
  contestSwitchNoDataDescription: "Crie um planejamento para liberar a troca de concurso.",
  contestSwitchNoResultsTitle: "Nenhum planejamento encontrado",
  contestSwitchNoResultsDescription: "Nenhum planejamento corresponde aos filtros informados.",
  planPickerNoDataTitle: "Sem cronogramas disponíveis",
  planPickerNoDataDescription: "Você ainda não possui cronogramas para selecionar.",
  planPickerNoResultsTitle: "Nenhum cronograma encontrado",
  planPickerNoResultsDescription: "Nenhum cronograma corresponde ao texto pesquisado.",
  configRequireCareerSelection: "Escolha uma profissão para ver concursos.",
  configRequireContestSelection: "Selecione um concurso para ver matérias.",
  configCareersNoResults: "Nenhuma profissão encontrada para a busca.",
  configCareersNoData: "Nenhuma profissão encontrada.",
  configContestsNoResults: "Nenhum concurso encontrado para a busca.",
  configContestsNoData: "Nenhum concurso encontrado para esta profissão.",
  configSubjectsNoResults: "Nenhuma matéria encontrada para a busca.",
  configSubjectsNoData: "Nenhuma matéria encontrada para este concurso.",
  dayPlansNoDataTitle: "Nenhum planejamento para este dia",
  dayPlansNoDataDescription: "Crie um planejamento para preencher os horários deste dia.",
  recordSlotNoData: "Nenhum registro neste horário.",
} as const

export const PLAN_COLOR_PALETTE = [
  { value: PLAN_COLOR_VALUES[0], label: "Azul" },
  { value: PLAN_COLOR_VALUES[1], label: "Azul violeta" },
  { value: PLAN_COLOR_VALUES[2], label: "Roxo" },
  { value: PLAN_COLOR_VALUES[3], label: "Azul escuro" },
  { value: PLAN_COLOR_VALUES[4], label: "Verde" },
  { value: PLAN_COLOR_VALUES[5], label: "Amarelo" },
  { value: PLAN_COLOR_VALUES[6], label: "Vermelho" },
  { value: PLAN_COLOR_VALUES[7], label: "Ciano" },
] as const
