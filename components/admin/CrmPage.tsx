"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { io, type Socket } from "socket.io-client"
import type { LucideIcon } from "lucide-react"
import {
  Archive,
  BadgeCheck,
  Circle,
  CircleX,
  Clock3,
  Headset,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
  Trophy,
  UserRound,
  UserCheck,
} from "lucide-react"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import {
  type SupportAck,
  type SupportConversation,
  type SupportConversationStatus,
  type SupportMessage,
  SUPPORT_STATUSES,
  formatRelativeTime,
  getSupportSocketBaseUrl,
} from "@/lib/support"

type ConversationsResponse = {
  data: SupportConversation[]
}

type MessagesResponse = {
  conversation: SupportConversation
  data: SupportMessage[]
  next_cursor: string | null
}

type PatchConversationResponse = {
  item: SupportConversation
}

type AgentJoinResponse = {
  conversation: SupportConversation
}

type AgentSendHttpResponse = {
  message: SupportMessage
  conversation: SupportConversation
}

type DeleteConversationResponse = {
  deleted: boolean
  id: string
}

type ConversationDeletedEvent = {
  id: string
}

type PendingAgentMessage = {
  tempId: string
  conversationId: string
  body: string
}

type QueuedAgentMessage = {
  tempId: string
  conversationId: string
  body: string
}

const AUTH_EVENT = "qs-auth-change"
const TEMP_AGENT_MESSAGE_ID_PREFIX = "tmp-agent-"
const CRM_MESSAGES_PAGE_SIZE = 10
const CRM_SCROLL_BOTTOM_THRESHOLD = 40

type StatusMeta = {
  label: string
  icon: LucideIcon
  columnClass: string
  labelClass: string
}

const STATUS_META: Record<SupportConversationStatus, StatusMeta> = {
  NEW: {
    label: "Novo",
    icon: Circle,
    columnClass: "border-blue-200 bg-blue-50/55 dark:border-blue-400/35 dark:bg-blue-500/20",
    labelClass: "bg-blue-100 text-blue-700 dark:bg-blue-500/25 dark:text-blue-100",
  },
  OPEN: {
    label: "Aberto",
    icon: MessageSquare,
    columnClass: "border-indigo-200 bg-indigo-50/55 dark:border-indigo-400/35 dark:bg-indigo-500/20",
    labelClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-100",
  },
  WAITING: {
    label: "Aguardando",
    icon: Clock3,
    columnClass: "border-amber-200 bg-amber-50/55 dark:border-amber-400/35 dark:bg-amber-500/20",
    labelClass: "bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-100",
  },
  QUALIFIED: {
    label: "Qualificado",
    icon: BadgeCheck,
    columnClass: "border-violet-200 bg-violet-50/55 dark:border-violet-400/35 dark:bg-violet-500/20",
    labelClass: "bg-violet-100 text-violet-700 dark:bg-violet-500/25 dark:text-violet-100",
  },
  WON: {
    label: "Ganho",
    icon: Trophy,
    columnClass: "border-emerald-200 bg-emerald-50/55 dark:border-emerald-400/35 dark:bg-emerald-500/20",
    labelClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-100",
  },
  LOST: {
    label: "Perdido",
    icon: CircleX,
    columnClass: "border-rose-200 bg-rose-50/55 dark:border-rose-400/35 dark:bg-rose-500/20",
    labelClass: "bg-rose-100 text-rose-700 dark:bg-rose-500/25 dark:text-rose-100",
  },
  CLOSED: {
    label: "Fechado",
    icon: Archive,
    columnClass: "border-slate-200 bg-slate-50/65 dark:border-slate-400/35 dark:bg-slate-500/20",
    labelClass: "bg-slate-200 text-slate-700 dark:bg-slate-500/25 dark:text-slate-100",
  },
}

const decodeJwtSub = (token: string): string | null => {
  try {
    const parts = token.split(".")
    if (parts.length < 2) return null
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")
    const payload = JSON.parse(atob(padded)) as { sub?: unknown }
    return typeof payload.sub === "string" ? payload.sub : null
  } catch {
    return null
  }
}

const dedupeMessages = (items: SupportMessage[]) => {
  const seen = new Set<string>()
  const next: SupportMessage[] = []
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    next.push(item)
  }
  return next
}

const mergeLiveMessage = (
  current: SupportMessage[],
  incoming: SupportMessage,
  options?: { replaceId?: string | null },
) => {
  const replaceId = options?.replaceId ?? null
  const replaceIndex = replaceId ? current.findIndex((item) => item.id === replaceId) : -1
  const incomingIndex = current.findIndex((item) => item.id === incoming.id)

  if (incomingIndex >= 0) {
    const next = [...current]
    next[incomingIndex] = incoming
    if (replaceIndex >= 0 && replaceIndex !== incomingIndex) {
      next.splice(replaceIndex, 1)
    }
    return next
  }

  if (replaceIndex >= 0) {
    const next = [...current]
    next[replaceIndex] = incoming
    return next
  }

  return [...current, incoming]
}

const conversationSortValue = (item: SupportConversation) => {
  const raw = item.last_message_at ?? item.created_at
  const millis = Date.parse(raw)
  return Number.isFinite(millis) ? millis : 0
}

const sortConversations = (items: SupportConversation[]) =>
  [...items].sort((left, right) => conversationSortValue(right) - conversationSortValue(left))

const formatClock = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const normalizeSupportText = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

const isBotTriageIntroText = (value: string | null | undefined) => {
  if (!value) return false
  return normalizeSupportText(value).includes("sou o bot de triagem do suporte estudo")
}

const formatConversationPreviewForCrm = (preview: string | null) => {
  if (!preview) return "Sem mensagens ainda."
  if (isBotTriageIntroText(preview)) return "Triagem iniciada. Aguardando mensagem do lead."
  return preview
}

type MessageTimelineEntry =
  | {
      type: "divider"
      key: string
      label: string
    }
  | {
      type: "message"
      key: string
      message: SupportMessage
    }

const dayKey = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const dayLabel = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const diffDays = Math.round((target - today) / 86400000)

  if (diffDays === 0) return "Hoje"
  if (diffDays === -1) return "Ontem"

  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

const buildMessageTimeline = (items: SupportMessage[]): MessageTimelineEntry[] => {
  const timeline: MessageTimelineEntry[] = []
  let previous = ""

  for (const item of items) {
    const current = dayKey(item.created_at)
    if (current && current !== previous) {
      timeline.push({
        type: "divider",
        key: `divider-${current}`,
        label: dayLabel(item.created_at),
      })
      previous = current
    }

    timeline.push({
      type: "message",
      key: item.id,
      message: item,
    })
  }

  return timeline
}

export function CrmPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)
  const [actorId, setActorId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<SupportConversation[]>([])
  const [isLoadingConversations, setIsLoadingConversations] = useState(false)
  const [conversationsError, setConversationsError] = useState<string | null>(null)
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [replyDraft, setReplyDraft] = useState("")
  const [sendError, setSendError] = useState<string | null>(null)
  const [failedMessageIds, setFailedMessageIds] = useState<Set<string>>(new Set())
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [isDeletingConversation, setIsDeletingConversation] = useState(false)

  const socketRef = useRef<Socket | null>(null)
  const messagesRef = useRef<HTMLDivElement | null>(null)
  const isLoadingMessagesRef = useRef(false)
  const skipNextScrollLoadRef = useRef(false)
  const selectedConversationIdRef = useRef<string | null>(null)
  const joinedConversationIdRef = useRef<string | null>(null)
  const pendingAgentMessagesRef = useRef<PendingAgentMessage[]>([])
  const queuedAgentMessagesRef = useRef<QueuedAgentMessage[]>([])
  const isSendingQueuedAgentRef = useRef(false)
  const selectedConversationReloadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const preferredConversationId = searchParams.get("conversation")

  const socketBase = useMemo(() => getSupportSocketBaseUrl(), [])
  const canUse = isHydrated && Boolean(token) && roleId === 5

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId
    if (!selectedConversationReloadTimeoutRef.current) return
    clearTimeout(selectedConversationReloadTimeoutRef.current)
    selectedConversationReloadTimeoutRef.current = null
  }, [selectedConversationId])

  useEffect(
    () => () => {
      if (!selectedConversationReloadTimeoutRef.current) return
      clearTimeout(selectedConversationReloadTimeoutRef.current)
      selectedConversationReloadTimeoutRef.current = null
    },
    [],
  )

  useEffect(() => {
    if (!selectedConversationId) return
    const stillExists = conversations.some((item) => item.id === selectedConversationId)
    if (stillExists) return

    setSelectedConversationId(conversations[0]?.id ?? null)
    setMessages([])
    setNextCursor(null)
    setReplyDraft("")
    setSendError(null)
    setMessagesError(null)
    setFailedMessageIds(new Set())
  }, [conversations, selectedConversationId])

  useEffect(() => {
    if (!preferredConversationId) return
    if (!conversations.some((item) => item.id === preferredConversationId)) return
    if (selectedConversationId === preferredConversationId) return
    setSelectedConversationId(preferredConversationId)
  }, [conversations, preferredConversationId, selectedConversationId])

  const consumePendingAgentMessage = useCallback(
    (incoming: SupportMessage, options?: { preferredTempId?: string }) => {
      let index = -1

      if (options?.preferredTempId) {
        index = pendingAgentMessagesRef.current.findIndex((item) => item.tempId === options.preferredTempId)
      }

      if (index < 0) {
        index = pendingAgentMessagesRef.current.findIndex(
          (item) => item.conversationId === incoming.conversation_id && item.body === incoming.body,
        )
      }

      if (index < 0) {
        index = pendingAgentMessagesRef.current.findIndex(
          (item) => item.conversationId === incoming.conversation_id,
        )
      }

      if (index < 0) return null
      const [matched] = pendingAgentMessagesRef.current.splice(index, 1)
      setFailedMessageIds((prev) => {
        if (!prev.has(matched.tempId)) return prev
        const next = new Set(prev)
        next.delete(matched.tempId)
        return next
      })
      return matched.tempId
    },
    [],
  )

  const syncAuth = useCallback(() => {
    const session = getStoredSession()
    const valid = isSessionValid(session)
    const nextToken = valid ? (session?.accessToken ?? null) : null
    setToken(nextToken)
    setRoleId(nextToken ? getJwtRoleId(nextToken) : null)
    setActorId(nextToken ? decodeJwtSub(nextToken) : null)
    setIsHydrated(true)
  }, [])

  useEffect(() => {
    syncAuth()
    window.addEventListener(AUTH_EVENT, syncAuth as EventListener)
    window.addEventListener("storage", syncAuth)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncAuth as EventListener)
      window.removeEventListener("storage", syncAuth)
    }
  }, [syncAuth])

  useEffect(() => {
    if (!isHydrated || !token || roleId === 5) return
    router.replace("/")
  }, [isHydrated, roleId, router, token])

  useEffect(() => {
    const node = messagesRef.current
    if (!node) return
    node.scrollTop = 0
  }, [selectedConversationId])

  useEffect(() => {
    isLoadingMessagesRef.current = isLoadingMessages
  }, [isLoadingMessages])

  const mergeConversation = useCallback((incoming: SupportConversation) => {
    setConversations((prev) => {
      const index = prev.findIndex((item) => item.id === incoming.id)
      if (index < 0) return sortConversations([incoming, ...prev])
      const next = [...prev]
      next[index] = incoming
      return sortConversations(next)
    })
  }, [])

  const removeConversation = useCallback((conversationId: string) => {
    pendingAgentMessagesRef.current = pendingAgentMessagesRef.current.filter(
      (item) => item.conversationId !== conversationId,
    )
    queuedAgentMessagesRef.current = queuedAgentMessagesRef.current.filter(
      (item) => item.conversationId !== conversationId,
    )
    setConversations((prev) => prev.filter((item) => item.id !== conversationId))
  }, [])

  const scrollMessagesToBottom = useCallback(() => {
    const node = messagesRef.current
    if (!node) return
    skipNextScrollLoadRef.current = true
    requestAnimationFrame(() => {
      node.scrollTop = node.scrollHeight
    })
  }, [])

  const drainQueuedAgentMessages = useCallback(async () => {
    if (isSendingQueuedAgentRef.current) return
    isSendingQueuedAgentRef.current = true

    try {
      while (queuedAgentMessagesRef.current.length > 0) {
        const next = queuedAgentMessagesRef.current[0]
        try {
          const response = await apiFetch<AgentSendHttpResponse>(
            `/admin/crm/conversations/${next.conversationId}/messages`,
            {
              method: "POST",
              body: JSON.stringify({ body: next.body }),
            },
          )
          const matchedTempId =
            consumePendingAgentMessage(response.message, { preferredTempId: next.tempId }) ?? next.tempId

          setMessages((prev) => mergeLiveMessage(prev, response.message, { replaceId: matchedTempId }))
          mergeConversation(response.conversation)
          setSendError(null)
        } catch (error) {
          const pendingIndex = pendingAgentMessagesRef.current.findIndex((item) => item.tempId === next.tempId)
          if (pendingIndex >= 0) {
            pendingAgentMessagesRef.current.splice(pendingIndex, 1)
            setFailedMessageIds((prev) => {
              const updated = new Set(prev)
              updated.add(next.tempId)
              return updated
            })
          }

          const message = error instanceof ApiError ? error.message : "Falha ao enviar resposta."
          setSendError(message)
        } finally {
          queuedAgentMessagesRef.current.shift()
        }
      }
    } finally {
      isSendingQueuedAgentRef.current = false
    }
  }, [consumePendingAgentMessage, mergeConversation])

  const loadConversations = useCallback(async () => {
    if (!canUse) return
    setIsLoadingConversations(true)
    setConversationsError(null)
    try {
      const response = await apiFetch<ConversationsResponse>("/admin/crm/conversations?page=1&page_size=200")
      const list = sortConversations(Array.isArray(response?.data) ? response.data : [])
      setConversations(list)
      if (!selectedConversationIdRef.current && list.length > 0) {
        const preferred = preferredConversationId ? list.find((item) => item.id === preferredConversationId) : null
        setSelectedConversationId(preferred?.id ?? list[0].id)
      }
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Falha ao carregar conversas."
      setConversationsError(message)
    } finally {
      setIsLoadingConversations(false)
    }
  }, [canUse, preferredConversationId])

  const loadMessages = useCallback(
    async (conversationId: string, cursor?: string, append = false) => {
      if (!canUse) return
      isLoadingMessagesRef.current = true
      setIsLoadingMessages(true)
      setMessagesError(null)
      try {
        const query = new URLSearchParams()
        query.set("limit", String(CRM_MESSAGES_PAGE_SIZE))
        if (cursor) query.set("cursor", cursor)

        const response = await apiFetch<MessagesResponse>(
          `/admin/crm/conversations/${conversationId}/messages?${query.toString()}`,
        )

        const incoming = Array.isArray(response?.data) ? response.data : []
        setNextCursor(response?.next_cursor ?? null)
        setMessages((prev) => (append ? dedupeMessages([...incoming, ...prev]) : dedupeMessages(incoming)))
        mergeConversation(response.conversation)
        if (!append) {
          scrollMessagesToBottom()
        }
      } catch (error) {
        const message = error instanceof ApiError ? error.message : "Falha ao carregar mensagens."
        setMessagesError(message)
      } finally {
        isLoadingMessagesRef.current = false
        setIsLoadingMessages(false)
      }
    },
    [canUse, mergeConversation, scrollMessagesToBottom],
  )

  const scheduleSelectedConversationReload = useCallback(
    (conversationId: string, options?: { force?: boolean }) => {
      if (selectedConversationIdRef.current !== conversationId) return
      if (!options?.force && joinedConversationIdRef.current === conversationId) return

      if (selectedConversationReloadTimeoutRef.current) {
        clearTimeout(selectedConversationReloadTimeoutRef.current)
      }

      selectedConversationReloadTimeoutRef.current = setTimeout(() => {
        selectedConversationReloadTimeoutRef.current = null
        if (selectedConversationIdRef.current !== conversationId) return
        if (!options?.force && joinedConversationIdRef.current === conversationId) return
        if (isLoadingMessagesRef.current) return
        void loadMessages(conversationId)
      }, 120)
    },
    [loadMessages],
  )

  const consumePendingAgentMessageRef = useRef(consumePendingAgentMessage)
  const mergeConversationRef = useRef(mergeConversation)
  const removeConversationRef = useRef(removeConversation)
  const scheduleSelectedConversationReloadRef = useRef(scheduleSelectedConversationReload)
  const scrollMessagesToBottomRef = useRef(scrollMessagesToBottom)

  useEffect(() => {
    consumePendingAgentMessageRef.current = consumePendingAgentMessage
    mergeConversationRef.current = mergeConversation
    removeConversationRef.current = removeConversation
    scheduleSelectedConversationReloadRef.current = scheduleSelectedConversationReload
    scrollMessagesToBottomRef.current = scrollMessagesToBottom
  }, [
    consumePendingAgentMessage,
    mergeConversation,
    removeConversation,
    scheduleSelectedConversationReload,
    scrollMessagesToBottom,
  ])

  useEffect(() => {
    void loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (!canUse || !selectedConversationId) return
    void loadMessages(selectedConversationId)
  }, [canUse, loadMessages, selectedConversationId])

  const handleMessagesScroll = useCallback(() => {
    const node = messagesRef.current
    if (!node) return
    if (skipNextScrollLoadRef.current) {
      skipNextScrollLoadRef.current = false
      return
    }
    const distanceToBottom = node.scrollHeight - node.clientHeight - node.scrollTop
    if (distanceToBottom > CRM_SCROLL_BOTTOM_THRESHOLD) return
    if (!selectedConversationIdRef.current) return
    if (!nextCursor || isLoadingMessagesRef.current) return
    void loadMessages(selectedConversationIdRef.current, nextCursor, true)
  }, [loadMessages, nextCursor])

  useEffect(() => {
    const node = messagesRef.current
    if (!node) return
    if (!selectedConversationId || !nextCursor || isLoadingMessagesRef.current) return
    if (node.scrollHeight > node.clientHeight + CRM_SCROLL_BOTTOM_THRESHOLD) return
    void loadMessages(selectedConversationId, nextCursor, true)
  }, [loadMessages, messages, nextCursor, selectedConversationId])

  useEffect(() => {
    if (!canUse || !token || !socketBase) return

    const socket = io(`${socketBase}/support`, {
      auth: { token },
    })
    socketRef.current = socket
    joinedConversationIdRef.current = null

    const onSocketConnect = () => {
      const currentConversationId = selectedConversationIdRef.current
      if (!currentConversationId) return
      scheduleSelectedConversationReloadRef.current(currentConversationId, { force: true })
    }

    const onConversationUpdate = (incoming: SupportConversation) => {
      mergeConversationRef.current(incoming)
      scheduleSelectedConversationReloadRef.current(incoming.id)
    }

    const onMessage = (incoming: SupportMessage) => {
      if (incoming.conversation_id !== selectedConversationIdRef.current) return
      const matchedTempId =
        incoming.sender_type === "agent" ? consumePendingAgentMessageRef.current(incoming) : null
      setMessages((prev) => mergeLiveMessage(prev, incoming, { replaceId: matchedTempId }))
      scrollMessagesToBottomRef.current()
    }

    const onConversationDeleted = (payload: ConversationDeletedEvent) => {
      if (!payload?.id) return
      removeConversationRef.current(payload.id)
    }

    socket.on("connect", onSocketConnect)
    socket.on("support:conversation:update", onConversationUpdate)
    socket.on("support:message", onMessage)
    socket.on("support:conversation:deleted", onConversationDeleted)

    return () => {
      socket.off("connect", onSocketConnect)
      socket.off("support:conversation:update", onConversationUpdate)
      socket.off("support:message", onMessage)
      socket.off("support:conversation:deleted", onConversationDeleted)
      socket.disconnect()
      socketRef.current = null
      joinedConversationIdRef.current = null
    }
  }, [
    canUse,
    socketBase,
    token,
  ])

  useEffect(() => {
    if (!canUse || !selectedConversationId) return
    const currentStatus = conversations.find((item) => item.id === selectedConversationId)?.status
    if (currentStatus === "NEW") return
    const socket = socketRef.current
    if (!socket) return
    if (joinedConversationIdRef.current === selectedConversationId) return

    joinedConversationIdRef.current = selectedConversationId

    socket.emit(
      "support:agent:join",
      { conversation_id: selectedConversationId },
      (response: SupportAck<AgentJoinResponse>) => {
        if (!response?.ok) {
          if (joinedConversationIdRef.current === selectedConversationId) {
            joinedConversationIdRef.current = null
          }
          return
        }
        mergeConversation(response.data.conversation)
      },
    )
  }, [canUse, conversations, mergeConversation, selectedConversationId])

  const patchConversation = useCallback(
    async (
      conversationId: string,
      payload: { status?: SupportConversationStatus; assigned_to?: string | null },
    ) => {
      const response = await apiFetch<PatchConversationResponse>(`/admin/crm/conversations/${conversationId}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      })
      mergeConversation(response.item)
    },
    [mergeConversation],
  )

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>, status: SupportConversationStatus) => {
    event.preventDefault()
    const conversationId = event.dataTransfer.getData("text/plain")
    if (!conversationId) return

    const current = conversations.find((item) => item.id === conversationId)
    if (!current || current.status === status) return

    try {
      await patchConversation(conversationId, { status })
    } catch {
      setConversationsError("Nao foi possivel mover a conversa.")
    }
  }

  const handleAssignToMe = async () => {
    const conversation = conversations.find((item) => item.id === selectedConversationId)
    if (!conversation || !actorId) return
    try {
      await patchConversation(conversation.id, { assigned_to: actorId })
    } catch {
      setMessagesError("Nao foi possivel assumir a conversa.")
    }
  }

  const handleUnassign = async () => {
    const conversation = conversations.find((item) => item.id === selectedConversationId)
    if (!conversation) return
    try {
      await patchConversation(conversation.id, { assigned_to: null })
    } catch {
      setMessagesError("Nao foi possivel remover atribuicao.")
    }
  }

  const handleChangeConversationStatus = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const conversation = conversations.find((item) => item.id === selectedConversationId)
    if (!conversation) return
    const nextStatus = event.target.value as SupportConversationStatus
    if (nextStatus === conversation.status) return

    setIsUpdatingStatus(true)
    setMessagesError(null)
    try {
      await patchConversation(conversation.id, { status: nextStatus })
    } catch {
      setMessagesError("Nao foi possivel atualizar o status.")
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleDeleteConversation = async () => {
    const conversation = conversations.find((item) => item.id === selectedConversationId)
    if (!conversation) return

    const shouldDelete = window.confirm("Tem certeza que deseja apagar este ticket? Essa acao nao pode ser desfeita.")
    if (!shouldDelete) return

    setIsDeletingConversation(true)
    setMessagesError(null)
    try {
      await apiFetch<DeleteConversationResponse>(`/admin/crm/conversations/${conversation.id}`, {
        method: "DELETE",
      })
      removeConversation(conversation.id)
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Nao foi possivel apagar o ticket."
      setMessagesError(message)
    } finally {
      setIsDeletingConversation(false)
    }
  }

  const handleSendReply = () => {
    const body = replyDraft.trim()
    if (!body || !selectedConversationId) return

    const tempId = `${TEMP_AGENT_MESSAGE_ID_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const optimisticMessage: SupportMessage = {
      id: tempId,
      conversation_id: selectedConversationId,
      sender_type: "agent",
      sender_lead_id: null,
      sender_user_id: actorId,
      body,
      created_at: new Date().toISOString(),
    }

    pendingAgentMessagesRef.current.push({
      tempId,
      conversationId: selectedConversationId,
      body,
    })

    setSendError(null)
    setFailedMessageIds((prev) => {
      if (!prev.has(tempId)) return prev
      const next = new Set(prev)
      next.delete(tempId)
      return next
    })
    setReplyDraft("")
    setMessages((prev) => mergeLiveMessage(prev, optimisticMessage))
    scrollMessagesToBottom()

    queuedAgentMessagesRef.current.push({
      tempId,
      conversationId: selectedConversationId,
      body,
    })
    void drainQueuedAgentMessages()
  }

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  )

  const grouped = useMemo(
    () =>
      SUPPORT_STATUSES.map((status) => ({
        status,
        items: conversations.filter((item) => item.status === status),
      })),
    [conversations],
  )
  const showCentralLoader = isLoadingConversations
  const visibleMessages = useMemo(
    () => messages.filter((item) => !(item.sender_type === "system" && isBotTriageIntroText(item.body))),
    [messages],
  )
  const messageTimeline = useMemo(() => buildMessageTimeline(visibleMessages), [visibleMessages])

  if (!isHydrated) {
    return (
      <main className="w-full px-3 py-6 sm:px-4 lg:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">Carregando CRM...</div>
      </main>
    )
  }

  if (!token) {
    return (
      <main className="w-full px-3 py-6 sm:px-4 lg:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
          Faca login para acessar o CRM.
        </div>
      </main>
    )
  }

  if (roleId !== 5) {
    return (
      <main className="w-full px-3 py-6 sm:px-4 lg:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
          Carregando...
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh w-full flex-col px-3 py-4 sm:px-4 lg:overflow-hidden lg:px-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted">Kanban de atendimento e chat de suporte em tempo real.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadConversations()}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text transition hover:bg-[color:var(--ds-surface-2)] sm:w-auto"
        >
          {isLoadingConversations ? <Loader2 className="h-4 w-4 animate-spin" /> : <Headset className="h-4 w-4" />}
          Atualizar
        </button>
      </div>

      {conversationsError ? (
        <div className="mb-4 rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-sm text-[color:var(--danger-color)]">
          {conversationsError}
        </div>
      ) : null}

      <div className="relative grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,2.45fr)_minmax(280px,0.65fr)]">
        {showCentralLoader ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-[color:var(--ds-surface)]/80 backdrop-blur-sm">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-ui font-medium text-text shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin text-brand-blue" />
              Carregando dados do CRM...
            </div>
          </div>
        ) : null}
        <section className="overflow-hidden rounded-2xl border border-border bg-surface lg:h-full lg:min-h-0">
          <div className="overflow-x-auto p-2 sm:p-3 lg:h-full">
            <div className="flex min-w-full gap-2 sm:gap-3 lg:h-full">
              {grouped.map((column) => (
                <div
                  key={column.status}
                  className={[
                    "min-h-[440px] w-[86vw] max-w-[320px] shrink-0 rounded-xl border p-2 sm:w-[280px] sm:max-w-none lg:flex lg:h-full lg:min-h-0 lg:w-[240px] lg:flex-col",
                    STATUS_META[column.status].columnClass,
                  ].join(" ")}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => void handleDrop(event, column.status)}
                >
                  {(() => {
                    const meta = STATUS_META[column.status]
                    const StatusIcon = meta.icon
                    return (
                  <div className="mb-2 flex items-center justify-between px-1">
                        <span
                          className={[
                            "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold uppercase tracking-wide",
                            meta.labelClass,
                          ].join(" ")}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {meta.label}
                        </span>
                    <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-text">
                      {column.items.length}
                    </span>
                  </div>
                    )
                  })()}

                  <div className="space-y-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
                    {column.items.map((conversation) => (
                      <button
                        key={conversation.id}
                        type="button"
                        draggable
                        onDragStart={(event) => event.dataTransfer.setData("text/plain", conversation.id)}
                        onClick={() => setSelectedConversationId(conversation.id)}
                        className={[
                          "w-full rounded-xl border px-3 py-2 text-left transition",
                          selectedConversationId === conversation.id
                            ? "border-brand-blue bg-brand-blue/10"
                            : "border-border bg-surface hover:border-brand-blue/30",
                        ].join(" ")}
                      >
                        <div className="truncate text-sm font-semibold text-text">
                          {conversation.lead.name || conversation.lead.email || "Lead sem identificacao"}
                        </div>
                        {conversation.lead.email ? <div className="truncate text-xs text-muted">{conversation.lead.email}</div> : null}
                        <div className="mt-2 line-clamp-2 min-h-[34px] text-xs text-muted">
                          {formatConversationPreviewForCrm(conversation.last_message_preview)}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                          <span>{formatRelativeTime(conversation.last_message_at)}</span>
                          {conversation.unread_agent_count > 0 ? (
                            <span className="rounded-full bg-brand-blue px-2 py-0.5 text-white">
                              {conversation.unread_agent_count}
                            </span>
                          ) : null}
                        </div>
                        {conversation.assigned_name || conversation.assigned_email ? (
                          <div className="mt-1 truncate text-[11px] text-muted">
                            Atendimento: {conversation.assigned_name || conversation.assigned_email}
                          </div>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:h-full lg:min-h-0">
          <div className="shrink-0 border-b border-border bg-[color:var(--ds-surface-2)] px-4 py-3">
            <div className="text-body font-bold leading-5 text-text">Conversa</div>
            <div className="mt-1 text-ui text-muted">
              {selectedConversation
                ? selectedConversation.lead.name || selectedConversation.lead.email || selectedConversation.lead.id
                : "Selecione uma conversa no kanban"}
            </div>
          </div>

          {selectedConversation ? (
            <>
              <div className="shrink-0 border-b border-border bg-[color:var(--ds-surface-2)] px-4 py-2">
                <div className="mb-2 text-ui text-muted">
                  Atribuido para: {selectedConversation.assigned_name || selectedConversation.assigned_email || "Ninguem"}
                </div>
                <div className="mb-2 space-y-2">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
                    <label htmlFor="crm-status-select" className="text-ui font-medium text-muted">
                      Status
                    </label>
                    <select
                      id="crm-status-select"
                      value={selectedConversation.status}
                      onChange={(event) => void handleChangeConversationStatus(event)}
                      disabled={isUpdatingStatus || isDeletingConversation}
                      className="h-10 w-full min-w-0 rounded-full border border-border bg-surface px-3 text-ui text-text outline-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {SUPPORT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {STATUS_META[status].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation()}
                    disabled={isDeletingConversation || isUpdatingStatus}
                    className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-full border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/12 px-4 text-ui font-medium text-[color:var(--danger-color)] transition hover:bg-[color:var(--danger-color)]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--danger-color)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{isDeletingConversation ? "Apagando..." : "Apagar ticket"}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleAssignToMe()}
                    disabled={isDeletingConversation || isUpdatingStatus}
                    className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-full border border-border bg-surface px-4 text-ui font-medium text-text transition hover:bg-[color:var(--ds-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Assumir
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUnassign()}
                    disabled={isDeletingConversation || isUpdatingStatus}
                    className="h-10 w-full rounded-full border border-border bg-surface px-4 text-ui font-medium text-text transition hover:bg-[color:var(--ds-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Desatribuir
                  </button>
                </div>
              </div>

              <div
                ref={messagesRef}
                onScroll={handleMessagesScroll}
                className="min-h-[260px] max-h-[60vh] flex-1 space-y-4 overflow-y-auto bg-[color:var(--ds-bg)] px-4 py-4 lg:min-h-0"
              >
                {isLoadingMessages ? <div className="text-ui text-muted">Carregando mensagens...</div> : null}
                {messagesError ? <div className="text-ui text-[color:var(--danger-color)]">{messagesError}</div> : null}
                {!messageTimeline.length && !isLoadingMessages ? (
                  <div className="rounded-xl border border-dashed border-border bg-transparent px-3 py-3 text-ui text-muted">
                    Ainda nao ha mensagens nesta conversa.
                  </div>
                ) : (
                  messageTimeline.map((entry) => {
                    if (entry.type === "divider") {
                      return (
                        <div key={entry.key} className="flex items-center gap-2 py-1">
                          <span className="h-px flex-1 bg-border" />
                          <span className="text-micro font-medium uppercase tracking-wide text-muted">
                            {entry.label}
                          </span>
                          <span className="h-px flex-1 bg-border" />
                        </div>
                      )
                    }

                    const message = entry.message
                    if (message.sender_type === "system") {
                      return (
                        <div
                          key={entry.key}
                          className="w-full rounded-xl border border-dashed border-border bg-transparent px-3 py-2 text-center text-ui text-muted"
                        >
                          {message.body}
                        </div>
                      )
                    }

                    const isAgent = message.sender_type === "agent"
                    const isPendingAgentMessage =
                      isAgent &&
                      message.id.startsWith(TEMP_AGENT_MESSAGE_ID_PREFIX) &&
                      !failedMessageIds.has(message.id)
                    const isFailedAgentMessage = isAgent && failedMessageIds.has(message.id)
                    const leadLabel =
                      selectedConversation.lead.name || selectedConversation.lead.email || "Cliente"

                    if (isAgent) {
                      return (
                        <div key={entry.key} className="flex justify-end">
                          <div
                            className={[
                              "max-w-[58%] rounded-2xl px-3 py-2 text-ui",
                              isFailedAgentMessage
                                ? "border border-[color:var(--danger-color)]/35 bg-[color:var(--danger-color)]/12 text-[color:var(--danger-color)]"
                                : "bg-[color:var(--ds-surface-2)] text-text",
                            ].join(" ")}
                          >
                            <div className="whitespace-pre-wrap break-words">{message.body}</div>
                            <div className="mt-1 text-micro text-muted">
                              {formatClock(message.created_at)}
                              {isPendingAgentMessage ? " - enviando..." : ""}
                              {isFailedAgentMessage ? " - falha no envio" : ""}
                            </div>
                          </div>
                        </div>
                      )
                    }

                    return (
                      <div key={entry.key} className="max-w-[88%]">
                        <div className="mb-1 flex items-center gap-1 text-sm font-semibold text-text">
                          <UserRound className="h-4 w-4 text-brand-purpleVibrant" />
                          <span>{leadLabel}</span>
                        </div>
                        <div className="whitespace-pre-wrap break-words text-ui text-text">{message.body}</div>
                        <div className="mt-1 text-micro text-muted">{formatClock(message.created_at)}</div>
                      </div>
                    )
                  })
                )}
                {nextCursor ? (
                  <div className="mx-auto mt-2 text-center text-micro text-muted">
                    Role para baixo para carregar mais mensagens
                  </div>
                ) : null}
              </div>

              <div className="shrink-0 border-t border-border bg-surface px-3 pb-3 pt-0">
                {sendError ? <div className="mb-2 text-ui text-[color:var(--danger-color)]">{sendError}</div> : null}

                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    handleSendReply()
                  }}
                  className="flex items-center gap-2 rounded-[24px] border border-border bg-[color:var(--ds-surface-2)] px-3 py-2"
                >
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(event) => setReplyDraft(event.target.value)}
                    placeholder="Responder lead..."
                    className="h-9 w-full min-w-0 border-none bg-transparent px-1 text-sm text-text outline-none placeholder:text-muted"
                  />
                  <button
                    type="submit"
                    disabled={!replyDraft.trim()}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted transition hover:bg-[color:var(--ds-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Enviar resposta"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center px-4 py-6 text-center text-sm text-muted">
              Selecione um card para abrir a conversa.
            </div>
          )}
        </aside>
      </div>
    </main>
  )
}
