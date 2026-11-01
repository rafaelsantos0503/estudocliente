const stripLeadingSlash = (value: string) => value.replace(/^\/+/, "")

const isHttpUrl = (value: string) => /^https?:\/\//i.test(value)

const toThumbKey = (value: string) => {
  if (/-thumb\.webp$/i.test(value)) return value
  if (/-full\.webp$/i.test(value)) return value.replace(/-full\.webp$/i, "-thumb.webp")
  return value
}

const extractKeyFromUrl = (value: string) => {
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (host.includes("amazonaws.com") || host.includes("cloudfront.net")) {
      return stripLeadingSlash(url.pathname)
    }
  } catch {
    return null
  }
  return null
}

export const resolveImageUrl = (value?: string | null) => {
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (isHttpUrl(trimmed)) return trimmed
  return trimmed
}

export const resolveImageKey = (value?: string | null) => {
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (isHttpUrl(trimmed)) {
    const key = extractKeyFromUrl(trimmed)
    return key ?? trimmed
  }
  return stripLeadingSlash(trimmed)
}

export const resolveImageThumbUrl = (value?: string | null) => {
  if (!value) return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (isHttpUrl(trimmed)) {
    try {
      const url = new URL(trimmed)
      url.pathname = `/${toThumbKey(stripLeadingSlash(url.pathname))}`
      return url.toString()
    } catch {
      return trimmed
    }
  }
  return toThumbKey(stripLeadingSlash(trimmed))
}
