const decodeBase64Url = (value: string) => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/")
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=")
  return Buffer.from(padded, "base64").toString("utf8")
}

type JwtPayload = Record<string, unknown>

const parseJwtPayload = (token: string): JwtPayload | null => {
  const parts = token.split(".")
  if (parts.length < 2) return null
  try {
    const payload = decodeBase64Url(parts[1] ?? "")
    return JSON.parse(payload) as JwtPayload
  } catch {
    return null
  }
}

const toNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const toNonEmptyString = (value: unknown) => {
  if (value === null || value === undefined) return null
  const normalized = String(value).trim()
  return normalized.length ? normalized : null
}

export const getJwtRoleId = (token: string) => {
  if (!token || token === "legacy") return null
  const payload = parseJwtPayload(token)
  if (!payload) return null

  return (
    toNumber(payload.roleId) ??
    toNumber(payload.role_id) ??
    toNumber(payload.role) ??
    toNumber(payload.perfilId) ??
    null
  )
}

export const getJwtExpirationMs = (token: string) => {
  if (!token || token === "legacy") return null
  const payload = parseJwtPayload(token)
  if (!payload) return null
  const expSeconds = toNumber(payload.exp)
  if (expSeconds === null) return null
  return expSeconds * 1000
}

export const getJwtSubject = (token: string) => {
  if (!token || token === "legacy") return null
  const payload = parseJwtPayload(token)
  if (!payload) return null
  return toNonEmptyString(payload.sub)
}
