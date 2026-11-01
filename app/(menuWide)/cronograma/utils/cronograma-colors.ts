import { PLAN_COLOR_VALUES, SUBJECT_AUTO_COLOR_SEED_VALUES } from "../cronograma-constants"

export const normalizeColor = (value?: string | null) => (value ?? "").trim().toLowerCase()

export const normalizeHexColor = (value?: string | null) => {
  const raw = (value ?? "").trim()
  if (!raw) return null
  const withoutHash = raw.startsWith("#") ? raw.slice(1) : raw
  const expanded =
    withoutHash.length === 3
      ? withoutHash
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : withoutHash
  if (!/^[0-9A-Fa-f]{6}$/.test(expanded)) return null
  return `#${expanded.toUpperCase()}`
}

export const hexToRgba = (hex: string, alpha: number, fallback?: string) => {
  const raw = hex.trim().replace("#", "")
  const sanitized =
    raw.length === 3
      ? raw
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : raw
  if (sanitized.length !== 6) return fallback ?? `rgba(79,107,255,${alpha})`
  const r = Number.parseInt(sanitized.slice(0, 2), 16)
  const g = Number.parseInt(sanitized.slice(2, 4), 16)
  const b = Number.parseInt(sanitized.slice(4, 6), 16)
  if ([r, g, b].some((value) => Number.isNaN(value))) return fallback ?? `rgba(79,107,255,${alpha})`
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export const getNextPlanColor = (usedColors: string[]) => {
  const used = new Set(usedColors.map((color) => normalizeColor(color)).filter(Boolean))
  const available = PLAN_COLOR_VALUES.find((color) => !used.has(normalizeColor(color)))
  return available ?? PLAN_COLOR_VALUES[0]
}

export type RgbColor = { r: number; g: number; b: number }

export const hexToRgb = (hex: string): RgbColor | null => {
  const normalized = normalizeHexColor(hex)
  if (!normalized) return null
  const value = normalized.slice(1)
  const r = Number.parseInt(value.slice(0, 2), 16)
  const g = Number.parseInt(value.slice(2, 4), 16)
  const b = Number.parseInt(value.slice(4, 6), 16)
  if ([r, g, b].some((entry) => Number.isNaN(entry))) return null
  return { r, g, b }
}

export const hslToHex = (hue: number, saturation: number, lightness: number) => {
  const normalizedHue = ((hue % 360) + 360) % 360
  const normalizedSaturation = Math.min(100, Math.max(0, saturation)) / 100
  const normalizedLightness = Math.min(100, Math.max(0, lightness)) / 100
  const chroma = (1 - Math.abs(2 * normalizedLightness - 1)) * normalizedSaturation
  const section = normalizedHue / 60
  const x = chroma * (1 - Math.abs((section % 2) - 1))
  const match = normalizedLightness - chroma / 2
  let red = 0
  let green = 0
  let blue = 0

  if (section >= 0 && section < 1) {
    red = chroma
    green = x
  } else if (section < 2) {
    red = x
    green = chroma
  } else if (section < 3) {
    green = chroma
    blue = x
  } else if (section < 4) {
    green = x
    blue = chroma
  } else if (section < 5) {
    red = x
    blue = chroma
  } else {
    red = chroma
    blue = x
  }

  const toHex = (value: number) =>
    Math.round((value + match) * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase()

  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`
}

export const colorDistanceScore = (left: RgbColor, right: RgbColor) => {
  const red = left.r - right.r
  const green = left.g - right.g
  const blue = left.b - right.b
  return red * red + green * green + blue * blue
}

export const buildSubjectColorCandidates = (count: number) => {
  const candidates = new Set<string>(
    SUBJECT_AUTO_COLOR_SEED_VALUES.map((color) => normalizeHexColor(color) ?? color),
  )
  const targetSize = Math.max(24, count * 3)
  let index = 0
  while (candidates.size < targetSize) {
    const hue = (index * 137.508 + 27) % 360
    const saturation = 70 + (index % 3) * 8
    const lightness = 42 + (index % 2) * 8
    candidates.add(hslToHex(hue, saturation, lightness))
    index += 1
  }
  return Array.from(candidates)
}

export const assignDistinctSubjectColors = (subjects: Array<{ id: string; color?: string | null }>) => {
  const resolved = new Map<string, string>()
  const used = new Set<string>()
  const usedRgb: RgbColor[] = []

  for (const subject of subjects) {
    const explicitColor = normalizeHexColor(subject.color)
    if (!explicitColor || used.has(explicitColor)) continue
    resolved.set(subject.id, explicitColor)
    used.add(explicitColor)
    const rgb = hexToRgb(explicitColor)
    if (rgb) usedRgb.push(rgb)
  }

  const candidates = buildSubjectColorCandidates(subjects.length + used.size + 6)
  for (const subject of subjects) {
    if (resolved.has(subject.id)) continue
    let bestColor: string | null = null
    let bestScore = -1

    for (const candidate of candidates) {
      const normalizedCandidate = normalizeHexColor(candidate)
      if (!normalizedCandidate || used.has(normalizedCandidate)) continue
      const candidateRgb = hexToRgb(normalizedCandidate)
      if (!candidateRgb) continue
      const score = usedRgb.length
        ? usedRgb.reduce(
            (minDistance, existingRgb) =>
              Math.min(minDistance, colorDistanceScore(candidateRgb, existingRgb)),
            Number.POSITIVE_INFINITY,
          )
        : Number.POSITIVE_INFINITY
      if (score > bestScore) {
        bestScore = score
        bestColor = normalizedCandidate
      }
    }

    const fallbackColor =
      bestColor ?? normalizeHexColor(getNextPlanColor(Array.from(used))) ?? PLAN_COLOR_VALUES[0]

    resolved.set(subject.id, fallbackColor)
    used.add(fallbackColor)
    const rgb = hexToRgb(fallbackColor)
    if (rgb) usedRgb.push(rgb)
  }

  return resolved
}

export const getAccentGradientStyle = (color?: string | null) => {
  if (!color) return undefined
  return {
    background: `linear-gradient(135deg, ${hexToRgba(color, 0.95, color)}, ${hexToRgba(color, 0.78, color)})`,
    borderColor: hexToRgba(color, 0.55, color),
  }
}
