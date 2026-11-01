const ACHIEVEMENT_ICON_BY_KEY: Record<string, string> = {
  flag_first_step: "\u{1F6A9}",
  dezena_honra: "\u{1F51F}",
  meio_cento: "\u{1F3AF}",
  batismo_fogo: "\u{1F525}",
  ritmo_inicial: "\u{1F56F}\u{FE0F}",
  media_corte: "\u{1F4C8}",
  explorador_editais: "\u{1F5FA}\u{FE0F}",
  autoconhecimento: "\u{1F4CB}",
  centuriao: "\u{1F6E1}\u{FE0F}",
  canteiro_obras: "\u{1F3D7}\u{FE0F}",
  milionario_ideias: "\u{1F4B0}",
  dicionario_vivo: "\u{1F9E0}",
  maratonista_curto: "\u{1F3C3}",
  veterano_provas: "\u{1F396}\u{FE0F}",
  estrategista_supremo: "\u{265F}\u{FE0F}",
  habito_formado: "\u{1F501}",
  inabalavel: "\u{2744}\u{FE0F}",
  lei_constancia: "\u{23F3}",
  mira_elite: "\u{1F3F9}",
  precisao_cirurgica: "\u{1F489}",
  semana_perfeita: "\u{2705}",
  mes_ferro: "\u{1F6E0}\u{FE0F}",
  polimata: "\u{1F4DA}",
  olimpo_estudos: "\u{1F3DB}\u{FE0F}",
  memoria_elefante: "\u{1F418}",
}

const ACHIEVEMENT_ICON_KEY_BY_CODE: Record<string, string> = {
  FIRST_QUESTION: "flag_first_step",
  CORRECT_10: "dezena_honra",
  CORRECT_50: "meio_cento",
  SIMULATION_1: "batismo_fogo",
  STREAK_3: "ritmo_inicial",
  ACCURACY_70: "media_corte",
  BOARDS_5: "explorador_editais",
  REPORT_1: "autoconhecimento",
  CORRECT_100: "centuriao",
  CORRECT_500: "canteiro_obras",
  CORRECT_1000: "milionario_ideias",
  CORRECT_2000: "dicionario_vivo",
  SIMULATION_5: "maratonista_curto",
  SIMULATION_10: "veterano_provas",
  SIMULATION_20: "estrategista_supremo",
  STREAK_7: "habito_formado",
  STREAK_14: "inabalavel",
  STREAK_30: "lei_constancia",
  ACCURACY_80: "mira_elite",
  ACCURACY_90: "precisao_cirurgica",
  DAILY_GOAL_7: "semana_perfeita",
  WEEKLY_GOAL_4: "mes_ferro",
  SUBJECTS_10: "polimata",
  RANK_TOP_10: "olimpo_estudos",
  REVIEW_ZERO: "memoria_elefante",
}

const normalizeText = (value?: string | null) => (typeof value === "string" ? value.trim() : "")

export const getAchievementIconGlyph = (iconKey?: string | null, code?: string | null): string | null => {
  const normalizedIconKey = normalizeText(iconKey).toLowerCase()
  if (normalizedIconKey && ACHIEVEMENT_ICON_BY_KEY[normalizedIconKey]) {
    return ACHIEVEMENT_ICON_BY_KEY[normalizedIconKey]
  }

  const normalizedCode = normalizeText(code).toUpperCase()
  if (!normalizedCode) return null
  const fallbackIconKey = ACHIEVEMENT_ICON_KEY_BY_CODE[normalizedCode]
  if (!fallbackIconKey) return null
  return ACHIEVEMENT_ICON_BY_KEY[fallbackIconKey] ?? null
}
