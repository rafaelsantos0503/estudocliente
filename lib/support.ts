import { env } from "@/lib/env"

export const SUPPORT_TOKEN_STORAGE_KEY = "qs-support-token-v1"

export const SUPPORT_STATUSES = [
  "NEW",
  "OPEN",
  "WAITING",
  "QUALIFIED",
  "WON",
  "LOST",
  "CLOSED",
] as const

export type SupportConversationStatus = (typeof SUPPORT_STATUSES)[number]

export type SupportConversation = {
  id: string
  lead_id: string
  status: SupportConversationStatus
  assigned_to: string | null
  assigned_name: string | null
  assigned_email: string | null
  bot_state: {
    stage?: "main_menu" | "triage_menu" | "handoff_requested" | "human" | "idle"
    last_choice_id?: string
    triage_topic?: string | null
    faq_topic?: string | null
    handoff_requested_at?: string | null
    updated_at?: string
    [key: string]: unknown
  }
  last_message_at: string | null
  last_message_preview: string | null
  unread_agent_count: number
  created_at: string
  updated_at: string
  lead: {
    id: string
    name: string | null
    email: string | null
  }
}

export type SupportMessage = {
  id: string
  conversation_id: string
  sender_type: "lead" | "agent" | "system"
  sender_lead_id: string | null
  sender_user_id: string | null
  body: string
  created_at: string
}

export type SupportBotOption = {
  id: string
  label: string
  description: string
}

export type SupportBotState = {
  stage: "main_menu" | "triage_menu" | "handoff_requested" | "human" | "idle"
  options: SupportBotOption[]
}

export type SupportAgentStatus = {
  conversation_id: string
  online: boolean
  assigned_to: string | null
  assigned_email: string | null
  assigned_name: string | null
}

export type SupportAckSuccess<T> = {
  ok: true
  data: T
}

export type SupportAckFailure = {
  ok: false
  error: {
    code: string
    message: string
  }
}

export type SupportAck<T> = SupportAckSuccess<T> | SupportAckFailure

export const getSupportSocketBaseUrl = () => {
  const apiBase = (env.NEXT_PUBLIC_NODE_API_URL ?? "").replace(/\/$/, "")
  if (!apiBase) return ""
  return apiBase.replace(/\/functions\/v1$/i, "")
}

export const readSupportToken = () => {
  if (typeof window === "undefined") return null
  const token = window.localStorage.getItem(SUPPORT_TOKEN_STORAGE_KEY)
  if (!token) return null
  const trimmed = token.trim()
  return trimmed.length ? trimmed : null
}

export const writeSupportToken = (token: string) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(SUPPORT_TOKEN_STORAGE_KEY, token)
}

export const formatRelativeTime = (value: string | null) => {
  if (!value) return "agora"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "agora"

  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return "agora"
  if (diffMin < 60) return `${diffMin}m`

  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours}h`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d`

  return date.toLocaleDateString("pt-BR")
}
