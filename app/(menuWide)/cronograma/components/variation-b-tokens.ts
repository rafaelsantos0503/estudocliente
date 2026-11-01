export const VARIATION_B_BG_ELEVATED = "var(--bg-elevated)"

export const VARIATION_B_LABEL = "var(--label)"
export const VARIATION_B_LABEL_SECONDARY = "var(--label-secondary)"
export const VARIATION_B_LABEL_TERTIARY = "var(--label-tertiary)"
export const VARIATION_B_LABEL_QUATERNARY = "var(--label-quaternary)"

export const VARIATION_B_FILL_QUATERNARY = "var(--fill-quaternary)"
export const VARIATION_B_ACCENT = "var(--accent)"
export const VARIATION_B_SELECTED_BORDER = "var(--accent-outline)"

export const VARIATION_B_SHADOW_1 = "var(--shadow-1)"

type VariationBChipTone = {
  dot: string
  soft: string
}

const VARIATION_B_TONES = {
  purple: {
    dot: "var(--accent)",
    soft: "var(--accent-soft)",
  },
  green: {
    dot: "var(--green)",
    soft: "var(--green-soft)",
  },
  orange: {
    dot: "var(--orange)",
    soft: "var(--orange-soft)",
  },
  blue: {
    dot: "var(--blue)",
    soft: "var(--blue-soft)",
  },
  pink: {
    dot: "var(--pink)",
    soft: "var(--pink-soft)",
  },
  neutral: {
    dot: VARIATION_B_LABEL_TERTIARY,
    soft: VARIATION_B_FILL_QUATERNARY,
  },
} satisfies Record<string, VariationBChipTone>

const normalizeSubjectKey = (value?: string | null) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

const SUBJECT_TONE_MAP: Array<{ matches: string[]; tone: VariationBChipTone }> = [
  { matches: ["legislacao do sus", "sus - quiz"], tone: VARIATION_B_TONES.green },
  { matches: ["legislacao especifica", "oxigenoterapia"], tone: VARIATION_B_TONES.orange },
  { matches: ["sessao de questoes"], tone: VARIATION_B_TONES.pink },
  { matches: ["dentistica"], tone: VARIATION_B_TONES.blue },
  { matches: ["periodontia"], tone: VARIATION_B_TONES.purple },
  { matches: ["saude do idoso"], tone: VARIATION_B_TONES.green },
]

const hexToHue = (hex?: string | null) => {
  const raw = (hex ?? "").trim()
  if (!raw.startsWith("#")) return null
  const value = raw.slice(1)
  const expanded =
    value.length === 3
      ? value
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : value
  if (!/^[0-9A-Fa-f]{6}$/.test(expanded)) return null

  const r = Number.parseInt(expanded.slice(0, 2), 16) / 255
  const g = Number.parseInt(expanded.slice(2, 4), 16) / 255
  const b = Number.parseInt(expanded.slice(4, 6), 16) / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min

  if (delta === 0) return 0

  let hue = 0
  if (max === r) hue = ((g - b) / delta) % 6
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4

  const normalized = hue * 60
  return normalized < 0 ? normalized + 360 : normalized
}

const toneFromHue = (hue: number): VariationBChipTone => {
  if (hue >= 80 && hue < 170) return VARIATION_B_TONES.green
  if (hue >= 170 && hue < 260) return VARIATION_B_TONES.blue
  if (hue >= 260 && hue < 330) return VARIATION_B_TONES.purple
  if (hue >= 330 || hue < 20) return VARIATION_B_TONES.pink
  return VARIATION_B_TONES.orange
}

export const resolveVariationBChipTone = (
  subjectLabel?: string | null,
  subjectColor?: string | null,
): VariationBChipTone => {
  const subjectKey = normalizeSubjectKey(subjectLabel)
  for (const entry of SUBJECT_TONE_MAP) {
    if (entry.matches.some((match) => subjectKey.includes(match))) {
      return entry.tone
    }
  }

  const hue = hexToHue(subjectColor)
  if (hue !== null) {
    return toneFromHue(hue)
  }

  return VARIATION_B_TONES.neutral
}
