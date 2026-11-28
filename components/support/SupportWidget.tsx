"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { io, type Socket } from "socket.io-client"
import {
  Bot,
  ChevronDown,
  Headset,
  Loader2,
  Send,
  Smile,
  Trash2,
  UserRound,
} from "lucide-react"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import { PAYMENTS_ENABLED } from "@/lib/features"
import {
  type SupportAck,
  type SupportAgentStatus,
  type SupportBotState,
  type SupportConversation,
  type SupportMessage,
  getSupportSocketBaseUrl,
  readSupportToken,
  writeSupportToken,
} from "@/lib/support"

const AUTH_EVENT = "qs-auth-change"
const SUPPORT_OPEN_EVENT = "qs-support-open"
const SUPERADMIN_ROLE_ID = 5
const USER_PROFILE_KEY = "qs_user_profile_v1"
const TEMP_LEAD_MESSAGE_ID_PREFIX = "tmp-lead-"
const SUPPORT_HISTORY_PAGE_SIZE = 10
const SUPPORT_SCROLL_TOP_THRESHOLD = 40

type SupportInitResponse = {
  token: string
  conversation: SupportConversation
  messages: SupportMessage[]
  bot: SupportBotState
  agent_status: SupportAgentStatus
  next_cursor: string | null
}

type SupportSendResponse = {
  message: SupportMessage
  conversation: SupportConversation
  bot: SupportBotState
}

type SupportChoiceResponse = {
  lead_message: SupportMessage
  bot_message: SupportMessage
  conversation: SupportConversation
  bot: SupportBotState
}

type SupportClearResponse = {
  conversation: SupportConversation
  bot: SupportBotState
}

type SupportListMessagesResponse = {
  conversation: SupportConversation
  data: SupportMessage[]
  next_cursor: string | null
}

type SupportConversationDeletedEvent = {
  id: string
}

type SupportRequestError = Error & {
  status?: number
  code?: string
}

type PendingLeadMessage = {
  tempId: string
  conversationId: string
  body: string
}

type QueuedLeadMessage = {
  tempId: string
  token: string
  body: string
  recoveryAttempted?: boolean
}

type StoredProfile = {
  nomeCompleto?: string
  email?: string
}

type TimelineEntry =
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

const DEFAULT_QUICK_CHOICES: SupportBotState["options"] = [
  {
    id: "faq_planos",
    label: "Planos e assinatura",
    description: "Dúvidas de plano, mudança, cancelamento e renovação.",
  },
  {
    id: "faq_trial",
    label: "Teste grátis",
    description: "Acesso inicial, onboarding e primeiro login.",
  },
  {
    id: "faq_pagamento",
    label: "Pagamento",
    description: "Recorrência, boleto/cartão e confirmação de cobrança.",
  },
  {
    id: "triagem_tecnica",
    label: "Problema técnico",
    description: "Erro no app, lentidão, travamento ou falha de acesso.",
  },
  {
    id: "falar_humano",
    label: "Falar com atendente",
    description: "Pedir atendimento humano agora.",
  },
]

const PAYMENT_QUICK_OPTION_IDS = new Set(["faq_planos", "faq_trial"])
const CANONICAL_QUICK_OPTION_BY_ID = new Map(DEFAULT_QUICK_CHOICES.map((option) => [option.id, option]))

const applyCanonicalQuickOptionCopy = (
  options: SupportBotState["options"],
): SupportBotState["options"] =>
  options.map((option) => {
    const canonical = CANONICAL_QUICK_OPTION_BY_ID.get(option.id)
    if (!canonical) return option
    return {
      ...option,
      label: canonical.label,
      description: canonical.description,
    }
  })

const parseJson = <T,>(value: string | null): T | null => {
  if (!value) return null
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

const getAuthToken = () => {
  const session = getStoredSession()
  if (!isSessionValid(session)) return null
  return session?.accessToken ?? null
}

const getRoleId = () => {
  const token = getAuthToken()
  return token ? getJwtRoleId(token) : null
}

const getVisitorData = (): { name?: string; email?: string } | undefined => {
  if (typeof window === "undefined") return undefined
  const profile = parseJson<StoredProfile>(window.localStorage.getItem(USER_PROFILE_KEY))
  if (!profile) return undefined

  const name = profile.nomeCompleto?.trim()
  const email = profile.email?.trim().toLowerCase()
  if (!name && !email) return undefined

  return {
    name: name || undefined,
    email: email || undefined,
  }
}

const formatClock = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })
}

const getDayKey = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

const getDayLabel = (value: string) => {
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

const buildTimeline = (messages: SupportMessage[]): TimelineEntry[] => {
  const entries: TimelineEntry[] = []
  let previousDay = ""

  for (const message of messages) {
    const currentDay = getDayKey(message.created_at)
    if (currentDay && currentDay !== previousDay) {
      entries.push({
        type: "divider",
        key: `divider-${currentDay}`,
        label: getDayLabel(message.created_at),
      })
      previousDay = currentDay
    }

    entries.push({
      type: "message",
      key: message.id,
      message,
    })
  }

  return entries
}

const normalizeSupportText = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

const isSupportTriageIntroMessage = (message: SupportMessage) =>
  message.sender_type === "system" &&
  normalizeSupportText(message.body).includes("sou o bot de triagem do suporte estudo")

const isSupportInternalAuditMessage = (message: SupportMessage) =>
  message.sender_type === "system" &&
  normalizeSupportText(message.body).includes("historico limpo pelo cliente")

const mergeMessage = (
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

const mergeMessages = (
  current: SupportMessage[],
  incoming: SupportMessage[],
  options?: { prepend?: boolean },
) => {
  if (!incoming.length) return current
  const existingIds = new Set(current.map((item) => item.id))
  const uniqueIncoming = incoming.filter((item) => !existingIds.has(item.id))
  if (!uniqueIncoming.length) return current
  return options?.prepend ? [...uniqueIncoming, ...current] : [...current, ...uniqueIncoming]
}

const getBotPromptLabel = (botState: SupportBotState | null) => {
  if (!botState) return "Como posso te ajudar hoje?"
  if (botState.stage === "triage_menu") return "Me diga qual problema técnico você está enfrentando"
  if (botState.stage === "main_menu") return "Como posso te ajudar hoje?"
  return "Escolha uma opcao para continuar"
}

const getSupportLabelForMessage = (
  message: SupportMessage,
  conversation: SupportConversation | null,
  agentStatus: SupportAgentStatus | null,
) => {
  if (message.sender_type === "system") {
    return {
      title: "Assistente Virtual",
      icon: Bot,
    }
  }

  if (message.sender_type === "agent") {
    const assigned = agentStatus?.assigned_name || conversation?.assigned_name || "Atendente"
    return {
      title: assigned,
      icon: Headset,
    }
  }

  return {
    title: "Voce",
    icon: UserRound,
  }
}

export function SupportWidget() {
  const [isBrowserReady, setIsBrowserReady] = useState(false)
  const [isSuperuser, setIsSuperuser] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [conversation, setConversation] = useState<SupportConversation | null>(null)
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [draft, setDraft] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [botState, setBotState] = useState<SupportBotState | null>(null)
  const [agentStatus, setAgentStatus] = useState<SupportAgentStatus | null>(null)
  const [isSendingChoice, setIsSendingChoice] = useState(false)
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false)
  const [isInitializing, setIsInitializing] = useState(false)
  const [isBotTyping, setIsBotTyping] = useState(false)
  const [hideQuickChoices, setHideQuickChoices] = useState(false)
  const [isBotInteractionLockedByText, setIsBotInteractionLockedByText] = useState(false)
  const [isClearingChat, setIsClearingChat] = useState(false)
  const [failedMessageIds, setFailedMessageIds] = useState<Set<string>>(new Set())
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)

  const socketRef = useRef<Socket | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const botTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const notificationAudioContextRef = useRef<AudioContext | null>(null)
  const historyScrollRestoreRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null)
  const isLoadingHistoryRef = useRef(false)
  const pendingLeadMessagesRef = useRef<PendingLeadMessage[]>([])
  const queuedLeadMessagesRef = useRef<QueuedLeadMessage[]>([])
  const isSendingQueuedLeadRef = useRef(false)

  const scrollChatToBottom = useCallback(() => {
    const list = listRef.current
    if (!list) return
    requestAnimationFrame(() => {
      list.scrollTop = list.scrollHeight
    })
  }, [])

  const socketBase = useMemo(() => getSupportSocketBaseUrl(), [])
  const supportApiBase = useMemo(() => (socketBase ? `${socketBase}/functions/v1` : ""), [socketBase])
  const visibleMessages = useMemo(
    () =>
      messages.filter(
        (message) => !isSupportTriageIntroMessage(message) && !isSupportInternalAuditMessage(message),
      ),
    [messages],
  )
  const timeline = useMemo(() => buildTimeline(visibleMessages), [visibleMessages])
  const hasHumanMessages = useMemo(
    () => messages.some((message) => message.sender_type === "lead" || message.sender_type === "agent"),
    [messages],
  )
  const showInitialState = !hasHumanMessages

  const postSupportHttp = useCallback(
    async <T,>(path: string, payload: unknown): Promise<T> => {
      if (!supportApiBase) {
        throw new Error("Configuracao de suporte indisponivel.")
      }

      const response = await fetch(`${supportApiBase}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })

      const raw = await response.text()
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
      if (!response.ok) {
        const err = parsed as {
          error?: { code?: string; message?: string }
          message?: string
        }
        const requestError = new Error(
          err.error?.message ?? err.message ?? "Falha ao comunicar com o suporte.",
        ) as SupportRequestError
        requestError.status = response.status
        requestError.code = err.error?.code
        throw requestError
      }

      return parsed as T
    },
    [supportApiBase],
  )

  const applyInitializedSession = useCallback((session: SupportInitResponse) => {
    writeSupportToken(session.token)
    setConversation(session.conversation)
    setMessages(Array.isArray(session.messages) ? session.messages : [])
    setBotState(session.bot ?? null)
    setAgentStatus(session.agent_status ?? null)
    setNextCursor(session.next_cursor ?? null)
    setHideQuickChoices(false)
    setIsBotInteractionLockedByText(false)
    setIsReady(true)
    setError(null)
  }, [])

  const consumePendingLeadMessage = useCallback(
    (incoming: SupportMessage, options?: { preferredTempId?: string }) => {
      let index = -1

      if (options?.preferredTempId) {
        index = pendingLeadMessagesRef.current.findIndex((item) => item.tempId === options.preferredTempId)
      }

      if (index < 0) {
        index = pendingLeadMessagesRef.current.findIndex(
          (item) => item.conversationId === incoming.conversation_id && item.body === incoming.body,
        )
      }

      if (index < 0) {
        index = pendingLeadMessagesRef.current.findIndex((item) => item.conversationId === incoming.conversation_id)
      }

      if (index < 0) return null
      const [matched] = pendingLeadMessagesRef.current.splice(index, 1)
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

  const stopBotTyping = () => {
    if (botTypingTimeoutRef.current) {
      clearTimeout(botTypingTimeoutRef.current)
      botTypingTimeoutRef.current = null
    }
    setIsBotTyping(false)
  }

  const startBotTyping = () => {
    if (botTypingTimeoutRef.current) {
      clearTimeout(botTypingTimeoutRef.current)
      botTypingTimeoutRef.current = null
    }
    setIsBotTyping(true)
    botTypingTimeoutRef.current = setTimeout(() => {
      botTypingTimeoutRef.current = null
      setIsBotTyping(false)
    }, 8000)
  }

  const playSupportNotificationSound = useCallback(() => {
    if (typeof window === "undefined") return

    try {
      const AudioContextCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return

      if (!notificationAudioContextRef.current) {
        notificationAudioContextRef.current = new AudioContextCtor()
      }

      const context = notificationAudioContextRef.current
      if (!context) return
      if (context.state === "suspended") {
        void context.resume()
      }

      const startAt = context.currentTime
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.exponentialRampToValueAtTime(0.06, startAt + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.2)

      const oscillator = context.createOscillator()
      oscillator.type = "sine"
      oscillator.frequency.setValueAtTime(940, startAt)
      oscillator.connect(gain)
      gain.connect(context.destination)

      oscillator.start(startAt)
      oscillator.stop(startAt + 0.22)
    } catch {
      // no-op
    }
  }, [])

  const isRecoverableSupportSessionError = (error: unknown) => {
    if (!(error instanceof Error)) return false
    const requestError = error as SupportRequestError
    if (requestError.status === 401 || requestError.status === 403 || requestError.status === 404) {
      return true
    }

    const code = requestError.code?.toUpperCase()
    if (code === "UNAUTHENTICATED" || code === "FORBIDDEN" || code === "NOT_FOUND") {
      return true
    }

    const normalizedMessage = normalizeSupportText(requestError.message)
    return (
      normalizedMessage.includes("token de suporte invalido") ||
      normalizedMessage.includes("conversa nao encontrada") ||
      normalizedMessage.includes("conversa nao pertence ao lead")
    )
  }

  const reinitializeSupportSession = useCallback(async () => {
    const existingToken = readSupportToken() ?? undefined
    const visitor = getVisitorData()
    const socket = socketRef.current

    if (socket?.connected) {
      const session = await new Promise<SupportInitResponse>((resolve, reject) => {
        socket.emit(
          "support:init",
          {
            token: existingToken,
            visitor,
          },
          (response: SupportAck<SupportInitResponse>) => {
            if (!response?.ok) {
              reject(new Error(response?.error?.message ?? "Falha ao reiniciar atendimento."))
              return
            }
            resolve(response.data)
          },
        )
      })

      applyInitializedSession(session)
      return session.token
    }

    const session = await postSupportHttp<SupportInitResponse>("/support/init", {
      token: existingToken,
      visitor,
    })
    applyInitializedSession(session)
    return session.token
  }, [applyInitializedSession, postSupportHttp])

  const drainQueuedLeadMessages = useCallback(async () => {
    if (isSendingQueuedLeadRef.current) return
    isSendingQueuedLeadRef.current = true

    try {
      while (queuedLeadMessagesRef.current.length > 0) {
        const next = queuedLeadMessagesRef.current[0]
        let shouldShiftQueue = true
        try {
          const response = await postSupportHttp<SupportSendResponse>("/support/message", {
            token: next.token,
            body: next.body,
          })
          setConversation(response.conversation)
          setBotState(response.bot)

          const matchedTempId =
            consumePendingLeadMessage(response.message, { preferredTempId: next.tempId }) ?? next.tempId

          setMessages((prev) => mergeMessage(prev, response.message, { replaceId: matchedTempId }))

          if (response.message.sender_type === "lead") {
            stopBotTyping()
          }
        } catch (requestError) {
          if (!next.recoveryAttempted && isRecoverableSupportSessionError(requestError)) {
            try {
              const recoveredToken = await reinitializeSupportSession()
              queuedLeadMessagesRef.current[0] = {
                ...next,
                token: recoveredToken,
                recoveryAttempted: true,
              }
              shouldShiftQueue = false
              continue
            } catch {
              // no-op
            }
          }

          const pendingIndex = pendingLeadMessagesRef.current.findIndex((item) => item.tempId === next.tempId)
          if (pendingIndex >= 0) {
            pendingLeadMessagesRef.current.splice(pendingIndex, 1)
            setFailedMessageIds((prev) => {
              const nextFailed = new Set(prev)
              nextFailed.add(next.tempId)
              return nextFailed
            })
          }

          setError(requestError instanceof Error ? requestError.message : "Nao foi possivel enviar a mensagem.")
          stopBotTyping()
        } finally {
          if (shouldShiftQueue) {
            queuedLeadMessagesRef.current.shift()
          }
        }
      }
    } finally {
      isSendingQueuedLeadRef.current = false
    }
  }, [
    consumePendingLeadMessage,
    postSupportHttp,
    reinitializeSupportSession,
    stopBotTyping,
  ])

  const loadOlderMessages = useCallback(async () => {
    if (!isReady || !conversation?.id || !nextCursor) return
    if (isLoadingHistoryRef.current) return
    const token = readSupportToken()
    if (!token) return

    const list = listRef.current
    if (list) {
      historyScrollRestoreRef.current = {
        scrollTop: list.scrollTop,
        scrollHeight: list.scrollHeight,
      }
    }

    isLoadingHistoryRef.current = true
    setIsLoadingHistory(true)
    try {
      const response = await postSupportHttp<SupportListMessagesResponse>("/support/messages", {
        token,
        cursor: nextCursor,
        limit: SUPPORT_HISTORY_PAGE_SIZE,
      })
      setConversation(response.conversation)
      setNextCursor(response.next_cursor ?? null)
      setMessages((prev) =>
        mergeMessages(prev, Array.isArray(response.data) ? response.data : [], { prepend: true }),
      )
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Nao foi possivel carregar o historico.")
      historyScrollRestoreRef.current = null
    } finally {
      isLoadingHistoryRef.current = false
      setIsLoadingHistory(false)
    }
  }, [conversation?.id, isReady, nextCursor, postSupportHttp])

  const handleMessagesScroll = useCallback(() => {
    const list = listRef.current
    if (!list) return
    if (list.scrollTop > SUPPORT_SCROLL_TOP_THRESHOLD) return
    if (!nextCursor || isLoadingHistoryRef.current) return
    void loadOlderMessages()
  }, [loadOlderMessages, nextCursor])

  useEffect(() => {
    setIsBrowserReady(true)
  }, [])

  useEffect(() => {
    const syncRole = () => {
      setIsSuperuser(getRoleId() === SUPERADMIN_ROLE_ID)
    }

    syncRole()
    window.addEventListener(AUTH_EVENT, syncRole as EventListener)
    window.addEventListener("storage", syncRole)
    return () => {
      window.removeEventListener(AUTH_EVENT, syncRole as EventListener)
      window.removeEventListener("storage", syncRole)
    }
  }, [])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const restore = historyScrollRestoreRef.current
    if (restore) {
      list.scrollTop = Math.max(0, list.scrollHeight - restore.scrollHeight + restore.scrollTop)
      historyScrollRestoreRef.current = null
      return
    }
    list.scrollTop = list.scrollHeight
  }, [visibleMessages, isOpen, botState, showInitialState])

  useEffect(() => {
    const handleOpenSupport = () => {
      setIsOpen(true)
    }

    window.addEventListener(SUPPORT_OPEN_EVENT, handleOpenSupport as EventListener)
    return () => {
      window.removeEventListener(SUPPORT_OPEN_EVENT, handleOpenSupport as EventListener)
    }
  }, [])

  useEffect(
    () => () => {
      if (botTypingTimeoutRef.current) {
        clearTimeout(botTypingTimeoutRef.current)
        botTypingTimeoutRef.current = null
      }
      if (notificationAudioContextRef.current) {
        void notificationAudioContextRef.current.close()
        notificationAudioContextRef.current = null
      }
    },
    [],
  )

  useEffect(() => {
    if (isSuperuser) return
    if (!isOpen) return
    if (!socketBase) {
      setError("Configuracao de suporte indisponivel.")
      return
    }

    setError(null)
    setIsReady(false)
    setIsInitializing(true)
    stopBotTyping()

    const authToken = getAuthToken()
    const socket = io(`${socketBase}/support`, {
      auth: authToken ? { token: authToken } : {},
    })
    socketRef.current = socket

    const runInit = () => {
      const initToken = readSupportToken() ?? undefined
      socket.emit(
        "support:init",
        {
          token: initToken,
          visitor: getVisitorData(),
        },
        (response: SupportAck<SupportInitResponse>) => {
          if (!response?.ok) {
            setError(response?.error?.message ?? "Falha ao iniciar suporte.")
            setNextCursor(null)
            setIsInitializing(false)
            return
          }

          applyInitializedSession(response.data)
          setIsInitializing(false)
        },
      )
    }

    const handleMessage = (incoming: SupportMessage) => {
      const matchedTempId = incoming.sender_type === "lead" ? consumePendingLeadMessage(incoming) : null
      setMessages((prev) => mergeMessage(prev, incoming, { replaceId: matchedTempId }))
      scrollChatToBottom()

      if (incoming.sender_type === "agent" && !isOpen) {
        playSupportNotificationSound()
      }

      if (incoming.sender_type !== "lead") {
        stopBotTyping()
      }
    }

    const handleConversation = (incoming: SupportConversation) => {
      setConversation((prev) => {
        if (!prev) return incoming
        if (prev.id !== incoming.id) return prev
        return incoming
      })
    }

    const handleBotState = (incoming: SupportBotState) => {
      setBotState(incoming)
      setHideQuickChoices(false)
    }

    const handleAgentStatus = (incoming: SupportAgentStatus) => {
      setAgentStatus(incoming)
    }

    const handleConversationDeleted = (_payload: SupportConversationDeletedEvent) => {
      stopBotTyping()
      setIsReady(false)
      void reinitializeSupportSession().catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Falha ao reinicializar atendimento apos apagar o ticket.",
        )
      })
    }

    socket.on("connect", runInit)
    socket.on("support:message", handleMessage)
    socket.on("support:conversation:update", handleConversation)
    socket.on("support:bot:update", handleBotState)
    socket.on("support:agent:status", handleAgentStatus)
    socket.on("support:conversation:deleted", handleConversationDeleted)
    socket.on("disconnect", () => {
      setIsReady(false)
      setIsClearingChat(false)
    })
    socket.on("connect_error", () => {
      setError("Nao foi possivel conectar ao chat.")
      setIsInitializing(false)
      setIsClearingChat(false)
      stopBotTyping()
    })

    return () => {
      socket.off("support:message", handleMessage)
      socket.off("support:conversation:update", handleConversation)
      socket.off("support:bot:update", handleBotState)
      socket.off("support:agent:status", handleAgentStatus)
      socket.off("support:conversation:deleted", handleConversationDeleted)
      socket.disconnect()
      socketRef.current = null
      setIsReady(false)
      setIsSendingChoice(false)
      setIsInitializing(false)
      setIsClearingChat(false)
      setIsLoadingHistory(false)
      setNextCursor(null)
      pendingLeadMessagesRef.current = []
      historyScrollRestoreRef.current = null
      isLoadingHistoryRef.current = false
      queuedLeadMessagesRef.current = []
      isSendingQueuedLeadRef.current = false
      setFailedMessageIds(new Set())
      stopBotTyping()
    }
  }, [
    applyInitializedSession,
    consumePendingLeadMessage,
    isOpen,
    isSuperuser,
    playSupportNotificationSound,
    reinitializeSupportSession,
    scrollChatToBottom,
    socketBase,
  ])

  const handleSend = () => {
    const body = draft.trim()
    if (!body) return

    if (!isReady) return
    const token = readSupportToken()
    if (!token) {
      setError("Sessao do suporte invalida. Reabra o chat para continuar.")
      return
    }
    if (!conversation?.id) {
      setError("Conversa do suporte indisponivel. Reabra o chat para continuar.")
      return
    }

    const tempId = `${TEMP_LEAD_MESSAGE_ID_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const optimisticMessage: SupportMessage = {
      id: tempId,
      conversation_id: conversation.id,
      sender_type: "lead",
      sender_lead_id: conversation.lead_id,
      sender_user_id: null,
      body,
      created_at: new Date().toISOString(),
    }

    pendingLeadMessagesRef.current.push({
      tempId,
      conversationId: optimisticMessage.conversation_id,
      body,
    })

    setError(null)
    stopBotTyping()
    setHideQuickChoices(true)
    setIsBotInteractionLockedByText(true)
    setDraft("")
    setFailedMessageIds((prev) => {
      if (!prev.has(tempId)) return prev
      const next = new Set(prev)
      next.delete(tempId)
      return next
    })
    setMessages((prev) => mergeMessage(prev, optimisticMessage))
    scrollChatToBottom()

    queuedLeadMessagesRef.current.push({
      tempId,
      token,
      body,
      recoveryAttempted: false,
    })
    void drainQueuedLeadMessages()
  }

  const handleChoice = (choiceId: string) => {
    if (!isReady) return
    const token = readSupportToken()
    if (!token) {
      setError("Sessao do suporte invalida. Reabra o chat para continuar.")
      return
    }

    const isHandoffChoice = choiceId === "falar_humano"
    setError(null)
    setIsBotInteractionLockedByText(false)
    setHideQuickChoices(isHandoffChoice)
    setIsSendingChoice(true)
    startBotTyping()
    void postSupportHttp<SupportChoiceResponse>("/support/choice", { token, choice_id: choiceId })
      .then((response) => {
        setIsSendingChoice(false)
        setConversation(response.conversation)
        setBotState(response.bot)

        if (!socketRef.current?.connected) {
          setMessages((prev) => mergeMessage(mergeMessage(prev, response.lead_message), response.bot_message))
          stopBotTyping()
        }
      })
      .catch((requestError) => {
        setIsSendingChoice(false)
        setError(requestError instanceof Error ? requestError.message : "Nao foi possivel processar a opcao.")
        stopBotTyping()
      })
  }

  const confirmClearChat = () => {
    if (!isReady || !conversation) {
      setIsClearDialogOpen(false)
      return
    }
    const token = readSupportToken()
    if (!token) {
      setIsClearDialogOpen(false)
      setError("Sessao do suporte invalida. Reabra o chat para continuar.")
      return
    }

    setIsClearDialogOpen(false)
    setIsClearingChat(true)
    setError(null)
    stopBotTyping()

    void postSupportHttp<SupportClearResponse>("/support/clear", { token })
      .then((response) => {
        setIsClearingChat(false)
        setConversation(response.conversation)
        setBotState(response.bot)
        setMessages([])
        setNextCursor(null)
        setIsLoadingHistory(false)
        pendingLeadMessagesRef.current = []
        historyScrollRestoreRef.current = null
        isLoadingHistoryRef.current = false
        setFailedMessageIds(new Set())
        setDraft("")
        setHideQuickChoices(false)
        setIsBotInteractionLockedByText(false)
      })
      .catch((requestError) => {
        setIsClearingChat(false)
        setError(requestError instanceof Error ? requestError.message : "Nao foi possivel limpar o chat.")
      })
  }

  const currentOptions = botState?.options ?? []
  const quickOptions = (
    currentOptions.length > 0 ? applyCanonicalQuickOptionCopy(currentOptions) : DEFAULT_QUICK_CHOICES
  ).filter((option) => PAYMENTS_ENABLED || !PAYMENT_QUICK_OPTION_IDS.has(option.id))
  const canShowQuickChoices =
    !botState || botState.stage === "main_menu" || botState.stage === "triage_menu"
  const showChoices =
    quickOptions.length > 0 &&
    !hideQuickChoices &&
    !isBotInteractionLockedByText &&
    canShowQuickChoices
  const canClearChat = Boolean(!isInitializing && !isClearingChat && isReady && conversation)

  if (isSuperuser || !isBrowserReady || typeof document === "undefined") return null

  const widgetNode = (
    <>
      <div className="fixed bottom-6 right-6 z-[11000] flex w-[min(390px,calc(100vw-24px))] flex-col items-end gap-3 pointer-events-none">
        {isOpen ? (
          <section className="pointer-events-auto h-[min(760px,82vh)] w-full overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_24px_60px_rgba(15,23,42,0.28)]">
            <div className="relative flex h-full min-h-0 flex-col">
          <header className="shrink-0 flex items-center justify-between bg-[color:var(--ds-surface-2)] px-4 py-3">
            <div>
              <div className="text-body font-bold leading-5 text-text">Suporte Estudo</div>
              <div className="mt-1 text-micro text-muted">
                O atendimento de tickets pode levar algumas horas ou dias, conforme a demanda.
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsClearDialogOpen(true)}
                disabled={!canClearChat}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text transition hover:bg-[color:var(--ds-surface-2)]"
                aria-label="Limpar chat"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text transition hover:bg-[color:var(--ds-surface-2)]"
                aria-label="Minimizar atendimento"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </header>

            <div
              ref={listRef}
              onScroll={handleMessagesScroll}
              className="support-scroll min-h-0 flex-1 overflow-y-auto bg-surface px-4 py-4"
            >
              {isInitializing ? (
                <div className="flex min-h-full items-center justify-center">
                  <div className="flex flex-col items-center gap-3 text-muted">
                    <Loader2 className="h-6 w-6 animate-spin text-[color:var(--ds-primary)]" />
                    <span className="text-sm font-medium">Carregando atendimento...</span>
                  </div>
                </div>
              ) : showInitialState ? (
              <div className="flex min-h-full flex-col">
                <div className="mx-auto mt-12 mb-6 text-center">
                  <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--ds-surface-2)] text-[color:var(--ds-primary)]">
                    <Smile className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-4xl font-semibold text-text">Olá</h3>
                  <p className="mt-2 text-h3 text-text">Como posso te ajudar hoje?</p>
                </div>

                {showChoices ? (
                  <div className="mt-auto rounded-xl border border-border bg-transparent">
                    {quickOptions.map((option, index) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleChoice(option.id)}
                        disabled={!isReady || isSendingChoice}
                        className={[
                          "flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-text transition hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60",
                          index < quickOptions.length - 1 ? "border-b border-border" : "",
                        ].join(" ")}
                      >
                        <span className="text-sm text-muted">{">"}</span>
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                {isLoadingHistory ? (
                  <div className="flex items-center justify-center py-1 text-micro text-muted">
                    Carregando historico...
                  </div>
                ) : null}
                {timeline.map((entry) => {
                  if (entry.type === "divider") {
                    return (
                      <div key={entry.key} className="flex items-center gap-2 py-1">
                        <span className="h-px flex-1 bg-border" />
                        <span className="text-micro font-medium uppercase tracking-wide text-muted">{entry.label}</span>
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    )
                  }

                  const message = entry.message
                  const label = getSupportLabelForMessage(message, conversation, agentStatus)
                  const LabelIcon = label.icon

                  if (message.sender_type === "lead") {
                    const isPendingLeadMessage =
                      message.id.startsWith(TEMP_LEAD_MESSAGE_ID_PREFIX) && !failedMessageIds.has(message.id)
                    const isFailedLeadMessage = failedMessageIds.has(message.id)
                    return (
                      <div key={entry.key} className="flex justify-end">
                        <div
                          className={[
                            "max-w-[58%] rounded-2xl px-3 py-2 text-ui",
                            isFailedLeadMessage
                              ? "border border-[color:var(--color-danger-border)] bg-[color:var(--color-danger-bg)] text-[color:var(--color-danger-text)]"
                              : "bg-[color:var(--ds-surface-2)] text-text",
                          ].join(" ")}
                        >
                          <div className="whitespace-pre-wrap break-words">{message.body}</div>
                          <div className="mt-1 text-micro text-muted">
                            {formatClock(message.created_at)}
                            {isPendingLeadMessage ? " - enviando..." : ""}
                            {isFailedLeadMessage ? " - falha no envio" : ""}
                          </div>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div key={entry.key} className="max-w-[88%]">
                      <div className="mb-1 flex items-center gap-1 text-sm font-semibold text-text">
                        <LabelIcon className="h-4 w-4 text-[color:var(--ds-primary)]" />
                        <span>{label.title}</span>
                      </div>
                      <div className="whitespace-pre-wrap break-words text-ui text-text">{message.body}</div>
                      <div className="mt-1 text-micro text-muted">{formatClock(message.created_at)}</div>
                    </div>
                  )
                })}

                {isBotTyping && !isBotInteractionLockedByText ? (
                  <div className="max-w-[88%]">
                    <div className="mb-1 flex items-center gap-1 text-sm font-semibold text-text">
                      <Bot className="h-4 w-4 text-[color:var(--ds-primary)]" />
                      <span>Assistente Virtual</span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-2xl bg-[color:var(--ds-surface-2)] px-3 py-2">
                      <span className="support-dot" />
                      <span className="support-dot support-dot-delay-1" />
                      <span className="support-dot support-dot-delay-2" />
                    </div>
                  </div>
                ) : null}

                {showChoices ? (
                  <div className="rounded-xl border border-border bg-transparent">
                    <div className="border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      Triagem rápida
                    </div>
                    <div className="px-3 py-2 text-sm font-medium text-text">{getBotPromptLabel(botState)}</div>
                    {quickOptions.map((option, index) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleChoice(option.id)}
                        disabled={!isReady || isSendingChoice}
                        className={[
                          "flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-text transition hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-60",
                          index < quickOptions.length - 1 ? "border-t border-border" : "",
                        ].join(" ")}
                      >
                        <span className="text-sm text-muted">{">"}</span>
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="shrink-0 bg-surface px-3 pb-3 pt-0">
            {error ? <div className="mb-2 text-xs text-[color:var(--color-danger-text)]">{error}</div> : null}

            <div className="relative rounded-[24px] border border-border bg-[color:var(--ds-surface-2)] px-3 pb-11 pt-3">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault()
                    handleSend()
                  }
                }}
                placeholder="Pergunte qualquer coisa ao suporte..."
                className="h-[72px] w-full resize-none border-none bg-transparent text-sm text-text outline-none placeholder:text-muted"
              />

              <button
                type="button"
                onClick={handleSend}
                disabled={!draft.trim() || !isReady}
                className="absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface text-muted transition hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Enviar mensagem"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
          {isClearDialogOpen ? (
            <div className="absolute inset-0 z-[1600] flex items-center justify-center bg-black/35 px-4">
              <div className="w-full max-w-[340px] rounded-xl border border-border bg-surface p-4 shadow-[0_16px_40px_rgba(15,23,42,0.28)]">
                <h3 className="text-body font-bold text-[color:var(--ds-primary)]">Limpar chat</h3>
                <p className="mt-3 text-ui text-text">
                  Depois de limpar o historico, voce nao podera acessar os chats anteriores.
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsClearDialogOpen(false)}
                    className="rounded-xl bg-[color:var(--ds-surface-2)] px-4 py-2 text-ui font-semibold text-muted transition hover:brightness-95"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={confirmClearChat}
                    disabled={!canClearChat}
                    className="rounded-xl bg-[#5e3be1] px-4 py-2 text-ui font-semibold text-white transition hover:bg-[#4d30bd]"
                  >
                    {isClearingChat ? "Limpando..." : "Limpar chat"}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
            </div>
          </section>
        ) : null}

      </div>
      <style jsx>{`
        .support-scroll {
          scrollbar-width: thin;
          scrollbar-color: transparent transparent;
        }

        .support-scroll::-webkit-scrollbar {
          width: 10px;
          background: transparent;
        }

        .support-scroll::-webkit-scrollbar-track {
          background: transparent;
        }

        .support-scroll::-webkit-scrollbar-thumb {
          background: transparent;
          border: 0;
        }

        .support-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          background: var(--ds-muted);
          animation: supportDotPulse 1.1s infinite ease-in-out;
        }

        .support-dot-delay-1 {
          animation-delay: 0.15s;
        }

        .support-dot-delay-2 {
          animation-delay: 0.3s;
        }

        @keyframes supportDotPulse {
          0%,
          80%,
          100% {
            opacity: 0.35;
            transform: translateY(0);
          }
          40% {
            opacity: 1;
            transform: translateY(-1px);
          }
        }
      `}</style>
    </>
  )

  return createPortal(widgetNode, document.body)
}
