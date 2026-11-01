import { PLAN_COLOR_VALUES } from "../cronograma-constants"
import { assignDistinctSubjectColors, normalizeHexColor } from "./cronograma-colors"
import { sanitizeAutoSubjectName } from "./cronograma-helpers"
import { formatDateInput } from "./cronograma-dates"
import { createClientId, normalizeSubjectName, normalizeOptionalId } from "./cronograma-misc"
import type {
  CronogramaItem,
  CronogramaPlan,
  StudyPlan,
  StudyPlanBuildMode,
  StudyPlanGoal,
  StudyPlanGoalType,
  StudyPlanSubject,
} from "../types/domain"
import type { SaveStudyPlanPayload } from "../types/api"
import type { StudyPlanSubjectColorLink, SubjectOption } from "../types/ui"

export const createEmptyStudyGoal = (): StudyPlanGoal => ({
  id: createClientId(),
  type: "questoes",
  target: "",
  start_time: "",
  end_time: "",
  cycle: "daily",
  cycle_days: [1, 2, 3, 4, 5],
  limit_to_exam_date: false,
})

export const createStudySubjectPlan = (subject: SubjectOption, color: string): StudyPlanSubject => ({
  id: subject.id,
  name: subject.name,
  color: normalizeHexColor(color) ?? PLAN_COLOR_VALUES[0],
  goals: [createEmptyStudyGoal()],
})

export const mapCronogramaTypeToStudyGoal = (value?: string | null): StudyPlanGoalType => {
  const normalized = (value ?? "").toLowerCase()
  if (normalized === "questoes") return "questoes"
  if (normalized === "simulado") return "provas"
  if (normalized === "revisao") return "revisoes"
  if (normalized === "resumo" || normalized === "teoria") return "estudo"
  return "estudo"
}

export const mapStudyGoalToCronogramaType = (value: StudyPlanGoalType): CronogramaItem["type"] => {
  if (value === "questoes") return "questoes"
  if (value === "provas") return "simulado"
  if (value === "revisoes") return "revisao"
  if (value === "estudo") return "teoria"
  return "livre"
}

export const isQuestionDrivenPlan = (item: CronogramaItem) => {
  const mapped = mapCronogramaTypeToStudyGoal(item.type)
  return mapped === "questoes" || mapped === "provas" || mapped === "revisoes"
}

export const buildStudyPlanFromItems = (
  plan: CronogramaPlan | null,
  items: CronogramaItem[],
): StudyPlan | null => {
  if (!items.length) return null
  const subjectsMap = new Map<string, StudyPlanSubject>()
  items.forEach((item, index) => {
    const subjectName = item.subject?.trim() || "Sem matéria"
    const key = `${subjectName}-${index}`
    const existing = subjectsMap.get(subjectName)
    if (!existing) {
      subjectsMap.set(subjectName, {
        id: key,
        name: subjectName,
        color: normalizeHexColor(item.color) ?? "",
        goals: [],
      })
    } else if (!normalizeHexColor(existing.color)) {
      const nextColor = normalizeHexColor(item.color)
      if (nextColor) {
        existing.color = nextColor
      }
    }
    const target = item.target_questions ? String(item.target_questions) : ""
    subjectsMap.get(subjectName)?.goals.push({
      id: item.id || createClientId(),
      type: mapCronogramaTypeToStudyGoal(item.type),
      target,
      start_time: item.start_time ?? "",
      end_time: item.end_time ?? "",
      cycle: (plan?.cycle ?? "daily") as StudyPlanGoal["cycle"],
      cycle_days: plan?.cycle_days?.length ? plan.cycle_days : [1, 2, 3, 4, 5],
      limit_to_exam_date: false,
    })
  })
  const subjects = Array.from(subjectsMap.values())
  const resolvedColors = assignDistinctSubjectColors(
    subjects.map((subject) => ({
      id: subject.id,
      color: subject.color,
    })),
  )
  return {
    id: plan?.id ?? createClientId(),
    name: plan?.name ?? "Plano de estudos",
    updated_at: plan?.updated_at ?? new Date().toISOString(),
    subjects: subjects.map((subject) => ({
      ...subject,
      color: resolvedColors.get(subject.id) ?? PLAN_COLOR_VALUES[0],
    })),
    career_id: plan?.career_id ?? null,
    contest_id: plan?.contest_id ?? null,
    career_name: plan?.career_name ?? null,
    contest_name: plan?.contest_name ?? null,
    career_image_url: plan?.career_image_url ?? null,
    contest_image_url: plan?.contest_image_url ?? null,
    contest_exam_date: null,
    contest_board_name: null,
  }
}

export const normalizeStudyPlanSubjectPalette = (studyPlan: StudyPlan): StudyPlan => {
  const subjects = Array.isArray(studyPlan.subjects) ? studyPlan.subjects : []
  if (!subjects.length) return studyPlan

  const resolvedColors = assignDistinctSubjectColors(
    subjects.map((subject) => ({
      id: subject.id,
      color: subject.color,
    })),
  )

  const normalizedSubjects = subjects.map((subject) => ({
    ...subject,
    color: resolvedColors.get(subject.id) ?? normalizeHexColor(subject.color) ?? PLAN_COLOR_VALUES[0],
  }))

  const colorBySubjectId = new Map(normalizedSubjects.map((subject) => [subject.id, subject.color]))
  const colorBySubjectName = new Map(
    normalizedSubjects
      .map((subject) => [normalizeSubjectName(subject.name), subject.color] as const)
      .filter(([key]) => Boolean(key)),
  )

  const resolveColor = (
    subjectId?: string | null,
    subjectName?: string | null,
    explicitColor?: string | null,
  ) => {
    const fromId = subjectId ? colorBySubjectId.get(subjectId) : undefined
    if (fromId) return fromId
    const subjectKey = normalizeSubjectName(subjectName)
    if (subjectKey) {
      const fromName = colorBySubjectName.get(subjectKey)
      if (fromName) return fromName
    }
    const fromExplicit = normalizeHexColor(explicitColor)
    if (fromExplicit) return fromExplicit
    return null
  }

  return {
    ...studyPlan,
    subjects: normalizedSubjects,
    sessions: Array.isArray(studyPlan.sessions)
      ? studyPlan.sessions.map((session) => ({
          ...session,
          subject_color:
            resolveColor(session.subject_id, session.subject_name, session.subject_color) ??
            session.subject_color ??
            null,
        }))
      : studyPlan.sessions,
    auto_subjects: Array.isArray(studyPlan.auto_subjects)
      ? studyPlan.auto_subjects.map((subject) => ({
          ...subject,
          color: resolveColor(subject.id, subject.name, subject.color),
        }))
      : studyPlan.auto_subjects,
    rotation_subjects: Array.isArray(studyPlan.rotation_subjects)
      ? studyPlan.rotation_subjects.map((subject) => ({
          ...subject,
          color: resolveColor(subject.id, subject.name, subject.color) ?? PLAN_COLOR_VALUES[0],
        }))
      : studyPlan.rotation_subjects,
  }
}

export const buildPlannedItemsFromSessions = (studyPlan: StudyPlan, date: Date): CronogramaItem[] => {
  const sessions = Array.isArray(studyPlan.sessions) ? studyPlan.sessions : []
  if (!sessions.length) return []
  const dayOfWeek = date.getDay()
  const daySessions = sessions
    .filter((session) => Number(session.day_of_week) === dayOfWeek)
    .slice()
    .sort((left, right) => {
      const leftOrder = Number.isFinite(left.order) ? left.order : Number.MAX_SAFE_INTEGER
      const rightOrder = Number.isFinite(right.order) ? right.order : Number.MAX_SAFE_INTEGER
      if (leftOrder !== rightOrder) return leftOrder - rightOrder
      return left.start_time.localeCompare(right.start_time)
    })

  const items: CronogramaItem[] = []
  daySessions.forEach((session, index) => {
    const itemKey = `${session.id}-${index}-${formatDateInput(date)}`
    const subjectName = session.subject_name?.trim() || "Sessão de estudo"
    const subjectColor = normalizeHexColor(session.subject_color) ?? undefined
    items.push({
      id: `session-study-${itemKey}`,
      day_of_week: dayOfWeek,
      start_time: session.start_time,
      end_time: session.end_time,
      label: subjectName,
      type: "teoria",
      subject: subjectName,
      subject_id: session.subject_id,
      career_id: studyPlan.career_id ?? null,
      contest_id: studyPlan.contest_id ?? null,
      color: subjectColor,
      target_questions: undefined,
      is_optional: false,
      session_type: session.session_type ?? undefined,
      interval_weeks: session.interval_weeks ?? undefined,
    })

    if (Number.isFinite(Number(session.questions_target)) && Number(session.questions_target) > 0) {
      items.push({
        id: `session-questions-${itemKey}`,
        day_of_week: dayOfWeek,
        start_time: session.start_time,
        end_time: session.end_time,
        label: `${subjectName} - Questões`,
        type: "questoes",
        subject: subjectName,
        subject_id: session.subject_id,
        career_id: studyPlan.career_id ?? null,
        contest_id: studyPlan.contest_id ?? null,
        color: subjectColor,
        target_questions: Number(session.questions_target),
        is_optional: false,
        session_type: session.session_type ?? undefined,
        interval_weeks: session.interval_weeks ?? undefined,
      })
    }
  })

  return items
}

export const pickStudyPlanByContext = (
  source: StudyPlan[],
  context: {
    preferredId?: string | null
    contestId?: string | null
    careerId?: string | null
  },
): StudyPlan | null => {
  if (!source.length) return null

  const preferredId = normalizeOptionalId(context.preferredId)
  if (preferredId) {
    const exactById = source.find((entry) => entry.id === preferredId)
    if (exactById) return exactById
  }

  const contestId = normalizeOptionalId(context.contestId)
  const careerId = normalizeOptionalId(context.careerId)

  if (contestId || careerId) {
    const exactContext = source.find(
      (entry) =>
        normalizeOptionalId(entry.contest_id) === contestId &&
        normalizeOptionalId(entry.career_id) === careerId,
    )
    if (exactContext) return exactContext

    if (contestId) {
      const contestMatch = source.find(
        (entry) => normalizeOptionalId(entry.contest_id) === contestId,
      )
      if (contestMatch) return contestMatch
    }

    if (careerId) {
      const careerMatch = source.find((entry) => normalizeOptionalId(entry.career_id) === careerId)
      if (careerMatch) return careerMatch
    }
  }

  return source[0] ?? null
}

export const resolveStudyPlanSubjectForItem = (
  studyPlan: StudyPlan | null,
  item: Pick<CronogramaItem, "subject_id" | "subject" | "label">,
): StudyPlanSubjectColorLink | null => {
  if (!studyPlan) return null

  const subjectId = item.subject_id?.trim()
  if (subjectId) {
    const match = studyPlan.subjects.find((subject) => subject.id?.trim() === subjectId)
    if (match) {
      return {
        planId: studyPlan.id,
        subjectId: match.id,
        subjectName: match.name,
        color: normalizeHexColor(match.color) ?? PLAN_COLOR_VALUES[0],
      }
    }
  }

  const extractSubjectFromLabel = (label?: string | null) => {
    if (!label) return ""
    const [raw] = label.split(" \u2022 ")
    return raw?.trim() ?? ""
  }

  const normalizedSubject = normalizeSubjectName(
    item.subject || extractSubjectFromLabel(item.label),
  )
  if (!normalizedSubject) return null

  const matchByName = studyPlan.subjects.find(
    (subject) => normalizeSubjectName(subject.name) === normalizedSubject,
  )
  if (!matchByName) return null

  return {
    planId: studyPlan.id,
    subjectId: matchByName.id,
    subjectName: matchByName.name,
    color: normalizeHexColor(matchByName.color) ?? PLAN_COLOR_VALUES[0],
  }
}

export const applySubjectColorToStudyPlan = (
  planEntry: StudyPlan,
  subjectId: string,
  color: string,
): StudyPlan => {
  const normalizedColor = normalizeHexColor(color) ?? PLAN_COLOR_VALUES[0]

  return {
    ...planEntry,
    subjects: planEntry.subjects.map((subject) =>
      subject.id === subjectId ? { ...subject, color: normalizedColor } : subject,
    ),
    auto_subjects: Array.isArray(planEntry.auto_subjects)
      ? planEntry.auto_subjects.map((subject) =>
          subject.id === subjectId ? { ...subject, color: normalizedColor } : subject,
        )
      : planEntry.auto_subjects,
    sessions: Array.isArray(planEntry.sessions)
      ? planEntry.sessions.map((session) =>
          session.subject_id === subjectId
            ? { ...session, subject_color: normalizedColor }
            : session,
        )
      : planEntry.sessions,
    rotation_subjects: Array.isArray(planEntry.rotation_subjects)
      ? planEntry.rotation_subjects.map((subject) =>
          subject.id === subjectId ? { ...subject, color: normalizedColor } : subject,
        )
      : planEntry.rotation_subjects,
  }
}

export const applySubjectColorToStudyPlans = (
  sourcePlans: StudyPlan[],
  planId: string,
  subjectId: string,
  color: string,
) =>
  sourcePlans.map((planEntry) =>
    planEntry.id === planId ? applySubjectColorToStudyPlan(planEntry, subjectId, color) : planEntry,
  )

export const buildStudyPlanColorUpdatePayload = (planEntry: StudyPlan): SaveStudyPlanPayload => {
  const buildMode: StudyPlanBuildMode =
    planEntry.build_mode === "automatic" ? "automatic" : "manual"
  const normalizedSubjects = planEntry.subjects.map((subject) => ({
    ...subject,
    color: normalizeHexColor(subject.color) ?? PLAN_COLOR_VALUES[0],
  }))

  const payload: SaveStudyPlanPayload = {
    id: planEntry.id,
    name: planEntry.name,
    career_id: planEntry.career_id ?? null,
    contest_id: planEntry.contest_id ?? null,
    build_mode: buildMode,
    subjects: normalizedSubjects,
  }

  if (buildMode === "automatic") {
    const autoSubjectsBase =
      Array.isArray(planEntry.auto_subjects) && planEntry.auto_subjects.length
        ? planEntry.auto_subjects
        : normalizedSubjects.map((subject) => ({
            id: subject.id,
            name: subject.name,
            color: subject.color,
            difficulty: subject.difficulty,
            weight: subject.weight,
          }))

    payload.auto_subjects = autoSubjectsBase.map((subject) => ({
      ...subject,
      name: sanitizeAutoSubjectName(subject.name),
      color: normalizeHexColor(subject.color) ?? null,
    }))

    if (planEntry.auto_config) {
      payload.auto_config = planEntry.auto_config
    }
  }

  return payload
}
