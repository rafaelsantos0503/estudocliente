"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import type { LucideIcon } from "lucide-react"
import {
  Bug,
  CheckCheck,
  ClipboardList,
  FlaskConical,
  GripVertical,
  Loader2,
  RefreshCw,
  UserRound,
  Wrench,
} from "lucide-react"
import { ApiError, apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"
import { getStoredSession, isSessionValid } from "@/lib/session"
import type { SupportConversationStatus } from "@/lib/support"

const AUTH_EVENT = "qs-auth-change"
const PAGE_SIZE = 200

type BugBoardStatus = "TODO" | "DOING" | "TEST" | "DONE"

type ApiBugTicket = {
  id: string
  conversation_id: string
  conversation_status: SupportConversationStatus
  board_status: BugBoardStatus
  lead: {
    id: string
    name: string | null
    email: string | null
  }
  created_at: string
  category_label: string
  description: string
  question_id: string | null
  question_number: number | null
  total_questions: number | null
  contest_title: string | null
  subject_name: string | null
  exam_board_name: string | null
  mode: "questoes" | "simulado" | null
}

type BugReportsResponse = {
  data: ApiBugTicket[]
  summary?: Record<BugBoardStatus, number>
}

type PatchConversationResponse = {
  item?: {
    status?: SupportConversationStatus
  }
}

type SendBugResolutionEmailResponse = {
  sent: boolean
  to: string
  subject: string
  conversation_id: string
  message_id: string
  ticket_id: string
  sent_at: string
}

type BugTicket = {
  id: string
  conversationId: string
  conversationStatus: SupportConversationStatus
  boardStatus: BugBoardStatus
  leadName: string | null
  leadEmail: string | null
  createdAt: string
  categoryLabel: string
  description: string
  questionId: string | null
  questionNumber: number | null
  totalQuestions: number | null
  contestTitle: string | null
  subjectName: string | null
  examBoardName: string | null
  mode: "questoes" | "simulado" | null
}

const BOARD_LABEL: Record<BugBoardStatus, string> = {
  TODO: "A fazer",
  DOING: "Fazendo",
  TEST: "Teste",
  DONE: "Feito",
}
const BOARD_ORDER: BugBoardStatus[] = ["TODO", "DOING", "TEST", "DONE"]

type BoardStyle = {
  icon: LucideIcon
  headerClass: string
  iconWrapClass: string
  countClass: string
  dropClass: string
  emptyClass: string
}

const BOARD_STYLE: Record<BugBoardStatus, BoardStyle> = {
  TODO: {
    icon: ClipboardList,
    headerClass: "border-sky-200 bg-sky-50 text-sky-800",
    iconWrapClass: "bg-sky-100 text-sky-700",
    countClass: "bg-sky-100 text-sky-800",
    dropClass: "border-sky-300 shadow-[0_0_0_2px_rgba(125,211,252,0.45)]",
    emptyClass: "border-sky-200/80 text-sky-700/80",
  },
  DOING: {
    icon: Wrench,
    headerClass: "border-amber-200 bg-amber-50 text-amber-900",
    iconWrapClass: "bg-amber-100 text-amber-700",
    countClass: "bg-amber-100 text-amber-900",
    dropClass: "border-amber-300 shadow-[0_0_0_2px_rgba(253,224,71,0.45)]",
    emptyClass: "border-amber-200/80 text-amber-800/80",
  },
  TEST: {
    icon: FlaskConical,
    headerClass: "border-violet-200 bg-violet-50 text-violet-900",
    iconWrapClass: "bg-violet-100 text-violet-700",
    countClass: "bg-violet-100 text-violet-900",
    dropClass: "border-violet-300 shadow-[0_0_0_2px_rgba(196,181,253,0.5)]",
    emptyClass: "border-violet-200/80 text-violet-800/80",
  },
  DONE: {
    icon: CheckCheck,
    headerClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
    iconWrapClass: "bg-emerald-100 text-emerald-700",
    countClass: "bg-emerald-100 text-emerald-900",
    dropClass: "border-emerald-300 shadow-[0_0_0_2px_rgba(110,231,183,0.45)]",
    emptyClass: "border-emerald-200/80 text-emerald-800/80",
  },
}

const BOARD_TO_CONVERSATION_STATUS: Record<BugBoardStatus, SupportConversationStatus> = {
  TODO: "NEW",
  DOING: "OPEN",
  TEST: "WAITING",
  DONE: "CLOSED",
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "Data indisponivel"
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

const ticketSortValue = (item: BugTicket) => {
  const millis = Date.parse(item.createdAt)
  return Number.isFinite(millis) ? millis : 0
}

const mapConversationStatusToBoard = (status: SupportConversationStatus): BugBoardStatus => {
  if (status === "NEW") return "TODO"
  if (status === "OPEN" || status === "QUALIFIED") return "DOING"
  if (status === "WAITING") return "TEST"
  return "DONE"
}

const buildBugContactMailto = (ticket: BugTicket): string | null => {
  const email = ticket.leadEmail?.trim().toLowerCase()
  if (!email) return null

  const subject = `Estudo | Retorno do seu relato de bug`
  const lines = [
    `Olá${ticket.leadName ? ` ${ticket.leadName}` : ""},`,
    "",
    "Entramos em contato sobre o seu relato de bug na Estudo.",
    `Categoria: ${ticket.categoryLabel}`,
    `Data do relato: ${formatDateTime(ticket.createdAt)}`,
    ticket.questionId ? `Questão: ${ticket.questionId}` : null,
    ticket.contestTitle ? `Concurso: ${ticket.contestTitle}` : null,
    "",
    "Descrição registrada:",
    ticket.description || "Sem descrição.",
    "",
    "Vamos seguir com a tratativa e manter você atualizado(a).",
    "",
    "Time Estudo",
  ].filter((line): line is string => Boolean(line))

  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`
}

const parseBugTicketCompositeId = (ticketId: string): { conversationId: string; messageId: string } | null => {
  const parts = ticketId.split(":")
  if (parts.length !== 2) return null
  const [conversationId, messageId] = parts
  if (!conversationId || !messageId) return null
  return { conversationId, messageId }
}

const buildBugResolutionEmailDraft = (ticket: BugTicket): { subject: string; body: string } => {
  const leadName = ticket.leadName?.trim() || "tudo bem"
  const subjectParts = ["Estudo | Correcao concluida do seu relato de bug"]
  if (ticket.contestTitle) {
    subjectParts.push(`(${ticket.contestTitle})`)
  }

  const lines = [
    `Ola, ${leadName}.`,
    "",
    "Obrigado por reportar o problema para o time da Estudo.",
    "Seu chamado foi analisado e a correcao ja foi aplicada na plataforma.",
    "",
    `Categoria: ${ticket.categoryLabel}`,
    `Data do relato: ${formatDateTime(ticket.createdAt)}`,
    ticket.questionId ? `Questao: ${ticket.questionId}` : null,
    ticket.questionNumber && ticket.totalQuestions
      ? `Posicao no caderno: ${String(ticket.questionNumber)}/${String(ticket.totalQuestions)}`
      : null,
    ticket.contestTitle ? `Concurso: ${ticket.contestTitle}` : null,
    ticket.subjectName ? `Materia: ${ticket.subjectName}` : null,
    ticket.mode ? `Modo: ${ticket.mode}` : null,
    ticket.examBoardName ? `Banca: ${ticket.examBoardName}` : null,
    "",
    "Descricao registrada:",
    ticket.description || "Sem descricao.",
    "",
    "Se ainda aparecer qualquer inconsistencia, responda este e-mail com print e horario aproximado para priorizarmos a verificacao.",
    "",
    "Atenciosamente,",
    "Equipe Estudo",
  ].filter((line): line is string => Boolean(line))

  return {
    subject: subjectParts.join(" "),
    body: lines.join("\n"),
  }
}

export function BugAnalysisPage() {
  const router = useRouter()
  const [isHydrated, setIsHydrated] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [updatingConversationIds, setUpdatingConversationIds] = useState<string[]>([])
  const [draggingTicketId, setDraggingTicketId] = useState<string | null>(null)
  const [dropTargetBoard, setDropTargetBoard] = useState<BugBoardStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [tickets, setTickets] = useState<BugTicket[]>([])
  const [resolutionModalTicket, setResolutionModalTicket] = useState<BugTicket | null>(null)
  const [resolutionSubject, setResolutionSubject] = useState("")
  const [resolutionBody, setResolutionBody] = useState("")
  const [resolutionError, setResolutionError] = useState<string | null>(null)
  const [isSendingResolution, setIsSendingResolution] = useState(false)
  const [mobileActiveColumn, setMobileActiveColumn] = useState<BugBoardStatus>("TODO")

  const canUse = isHydrated && Boolean(token) && roleId === 5

  const syncAuth = useCallback(() => {
    const session = getStoredSession()
    const valid = isSessionValid(session)
    const nextToken = valid ? (session?.accessToken ?? null) : null
    setToken(nextToken)
    setRoleId(nextToken ? getJwtRoleId(nextToken) : null)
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

  const loadBugTickets = useCallback(async () => {
    if (!canUse) return
    setIsLoading(true)
    setError(null)
    try {
      const response = await apiFetch<BugReportsResponse>(
        `/admin/analise-bugs/tickets?page=1&page_size=${String(PAGE_SIZE)}`,
      )
      const apiTickets = Array.isArray(response?.data) ? response.data : []
      const mappedTickets: BugTicket[] = apiTickets.map((ticket) => ({
        id: ticket.id,
        conversationId: ticket.conversation_id,
        conversationStatus: ticket.conversation_status,
        boardStatus: ticket.board_status,
        leadName: ticket.lead?.name ?? null,
        leadEmail: ticket.lead?.email ?? null,
        createdAt: ticket.created_at,
        categoryLabel: ticket.category_label,
        description: ticket.description,
        questionId: ticket.question_id,
        questionNumber: ticket.question_number,
        totalQuestions: ticket.total_questions,
        contestTitle: ticket.contest_title,
        subjectName: ticket.subject_name,
        examBoardName: ticket.exam_board_name,
        mode: ticket.mode,
      }))

      mappedTickets.sort((left, right) => ticketSortValue(right) - ticketSortValue(left))
      setTickets(mappedTickets)
    } catch (requestError) {
      const message = requestError instanceof ApiError ? requestError.message : "Falha ao carregar chamados de bug."
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [canUse])

  useEffect(() => {
    void loadBugTickets()
  }, [loadBugTickets])

  const ticketsByBoard = useMemo(() => {
    return BOARD_ORDER.map((status) => ({
      status,
      items: tickets.filter((ticket) => ticket.boardStatus === status),
    }))
  }, [tickets])

  const updateTicketBoardStatus = useCallback(
    async (ticket: BugTicket, targetBoard: BugBoardStatus) => {
      if (!canUse) return false
      if (ticket.boardStatus === targetBoard) return true

      const previousBoard = ticket.boardStatus
      const previousStatus = ticket.conversationStatus
      const nextStatus = BOARD_TO_CONVERSATION_STATUS[targetBoard]

      setUpdatingConversationIds((current) =>
        current.includes(ticket.conversationId) ? current : [...current, ticket.conversationId],
      )
      setTickets((current) =>
        current.map((item) =>
          item.id === ticket.id
            ? {
                ...item,
                boardStatus: targetBoard,
                conversationStatus: nextStatus,
              }
            : item,
        ),
      )

      try {
        setError(null)
        setSuccess(null)
        const response = await apiFetch<PatchConversationResponse>(`/admin/crm/conversations/${ticket.conversationId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        })
        const confirmedStatus = response?.item?.status ?? nextStatus
        const confirmedBoard = mapConversationStatusToBoard(confirmedStatus)
        setTickets((current) =>
          current.map((item) =>
            item.id === ticket.id
              ? {
                  ...item,
                  conversationStatus: confirmedStatus,
                  boardStatus: confirmedBoard,
                }
              : item,
          ),
        )
        return true
      } catch (requestError) {
        const message =
          requestError instanceof ApiError
            ? requestError.message
            : "Nao foi possivel atualizar o status do chamado."
        setError(message)
        setTickets((current) =>
          current.map((item) =>
            item.id === ticket.id
              ? {
                  ...item,
                  boardStatus: previousBoard,
                  conversationStatus: previousStatus,
                }
              : item,
          ),
        )
        return false
      } finally {
        setUpdatingConversationIds((current) => current.filter((id) => id !== ticket.conversationId))
      }
    },
    [canUse],
  )

  const openResolutionModal = useCallback((ticket: BugTicket) => {
    const draft = buildBugResolutionEmailDraft(ticket)
    setResolutionModalTicket(ticket)
    setResolutionSubject(draft.subject)
    setResolutionBody(draft.body)
    setResolutionError(null)
  }, [])

  const closeResolutionModal = useCallback(() => {
    if (isSendingResolution) return
    setResolutionModalTicket(null)
    setResolutionSubject("")
    setResolutionBody("")
    setResolutionError(null)
  }, [isSendingResolution])

  const sendResolutionEmail = useCallback(async () => {
    if (!resolutionModalTicket) return
    const subject = resolutionSubject.trim()
    const body = resolutionBody.trim()
    if (!subject || !body) {
      setResolutionError("Preencha assunto e mensagem antes de enviar.")
      return
    }

    const ids = parseBugTicketCompositeId(resolutionModalTicket.id)
    if (!ids) {
      setResolutionError("Nao foi possivel identificar o ticket para envio.")
      return
    }

    setIsSendingResolution(true)
    setResolutionError(null)
    setError(null)
    setSuccess(null)

    try {
      const response = await apiFetch<SendBugResolutionEmailResponse>(
        `/admin/analise-bugs/tickets/${encodeURIComponent(ids.conversationId)}/${encodeURIComponent(ids.messageId)}/resolution-email`,
        {
          method: "POST",
          body: JSON.stringify({ subject, body }),
        },
      )

      const email = response?.to || resolutionModalTicket.leadEmail || "cliente"
      setSuccess(`E-mail de retorno enviado para ${email}.`)
      setResolutionModalTicket(null)
      setResolutionSubject("")
      setResolutionBody("")
    } catch (requestError) {
      const message =
        requestError instanceof ApiError ? requestError.message : "Nao foi possivel enviar o e-mail para o cliente."
      setResolutionError(message)
    } finally {
      setIsSendingResolution(false)
    }
  }, [resolutionBody, resolutionModalTicket, resolutionSubject])

  const handleDrop = useCallback(
    (board: BugBoardStatus) => {
      if (!draggingTicketId) return
      const dragged = tickets.find((ticket) => ticket.id === draggingTicketId)
      setDropTargetBoard(null)
      setDraggingTicketId(null)
      if (!dragged) return
      void (async () => {
        const ok = await updateTicketBoardStatus(dragged, board)
        if (!ok || board !== "DONE") return

        if (!dragged.leadEmail?.trim()) {
          setError("Ticket movido para Feito, mas esse cliente nao possui e-mail para notificacao.")
          return
        }

        openResolutionModal(dragged)
      })()
    },
    [draggingTicketId, openResolutionModal, tickets, updateTicketBoardStatus],
  )

  const handleMobileMove = useCallback(
    async (ticket: BugTicket, targetBoard: BugBoardStatus) => {
      if (ticket.boardStatus === targetBoard) return
      const ok = await updateTicketBoardStatus(ticket, targetBoard)
      if (!ok || targetBoard !== "DONE") return
      if (!ticket.leadEmail?.trim()) {
        setError("Ticket movido para Feito, mas esse cliente não possui e-mail para notificação.")
        return
      }
      openResolutionModal(ticket)
    },
    [openResolutionModal, updateTicketBoardStatus],
  )

  if (!isHydrated) {
    return (
      <main className="w-full px-3 py-6 sm:px-4 lg:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
          Carregando análise de bugs...
        </div>
      </main>
    )
  }

  if (!token) {
    return (
      <main className="w-full px-3 py-6 sm:px-4 lg:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
          Faça login para acessar a análise de bugs.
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

  const renderTicketCard = (ticket: BugTicket, isMobile: boolean) => {
    const isUpdating = updatingConversationIds.includes(ticket.conversationId)
    const contactMailto = buildBugContactMailto(ticket)
    return (
      <article
        key={ticket.id}
        draggable={!isMobile && !isUpdating}
        onDragStart={
          isMobile
            ? undefined
            : (event) => {
                event.dataTransfer.effectAllowed = "move"
                event.dataTransfer.setData("text/plain", ticket.id)
                setDraggingTicketId(ticket.id)
                setDropTargetBoard(null)
              }
        }
        onDragEnd={
          isMobile
            ? undefined
            : () => {
                setDraggingTicketId(null)
                setDropTargetBoard(null)
              }
        }
        className={[
          "rounded-xl border border-border bg-surface p-3 shadow-sm transition-transform",
          isUpdating ? "opacity-70" : isMobile ? "" : "cursor-grab active:cursor-grabbing",
          !isMobile && draggingTicketId === ticket.id ? "scale-[0.99] opacity-50" : "",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-brand-blue/30 bg-brand-blue/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-blue">
            <Bug className="h-3 w-3" />
            {ticket.categoryLabel}
          </span>
          <div className="inline-flex items-center gap-1.5 text-muted">
            {isUpdating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {!isMobile && <GripVertical className="h-3.5 w-3.5" />}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <UserRound className="h-3.5 w-3.5" />
            {ticket.leadName || ticket.leadEmail || "Cliente sem identificação"}
          </span>
          <span>{formatDateTime(ticket.createdAt)}</span>
        </div>

        <div className="mt-2 space-y-1.5 text-xs text-text">
          <p>
            <span className="uppercase tracking-[0.08em] text-muted">Questão </span>
            {ticket.questionId ? `ID ${ticket.questionId}` : "Não identificada"}
            {ticket.questionNumber && ticket.totalQuestions
              ? ` (${ticket.questionNumber}/${ticket.totalQuestions})`
              : ""}
          </p>
          <p>
            <span className="uppercase tracking-[0.08em] text-muted">Concurso </span>
            {ticket.contestTitle ?? "Não informado"}
          </p>
          <p>
            <span className="uppercase tracking-[0.08em] text-muted">Matéria </span>
            {ticket.subjectName ?? "Não informada"}
          </p>
          <p>
            <span className="uppercase tracking-[0.08em] text-muted">Modo/Banca </span>
            {ticket.mode ?? "Não informado"}
            {ticket.examBoardName ? ` / ${ticket.examBoardName}` : ""}
          </p>
        </div>

        <div className="mt-2 rounded-lg border border-border bg-[color:var(--ds-surface-2)] px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-[0.08em] text-muted">Descrição</div>
          <p className="mt-0.5 max-h-28 overflow-y-auto text-xs text-text leading-relaxed">
            {ticket.description || "Sem descrição."}
          </p>
        </div>

        <div className={["mt-2 flex gap-2", isMobile ? "flex-col" : "justify-end"].join(" ")}>
          {isMobile && (
            <select
              value={ticket.boardStatus}
              disabled={isUpdating}
              onChange={(event) => void handleMobileMove(ticket, event.target.value as BugBoardStatus)}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-70"
            >
              {BOARD_ORDER.map((s) => (
                <option key={s} value={s}>
                  {BOARD_LABEL[s]}
                </option>
              ))}
            </select>
          )}
          {contactMailto ? (
            <a
              href={contactMailto}
              className={[
                "inline-flex items-center justify-center rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-text transition hover:bg-[color:var(--ds-surface-2)]",
                isMobile ? "h-9 w-full" : "",
              ].join(" ")}
              onClick={(event) => event.stopPropagation()}
            >
              Falar com cliente
            </a>
          ) : (
            <span
              className={[
                "inline-flex items-center justify-center rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted",
                isMobile ? "h-9 w-full" : "",
              ].join(" ")}
            >
              Sem e-mail
            </span>
          )}
        </div>
      </article>
    )
  }

  return (
    <main className="w-full px-3 py-5 sm:px-4 lg:px-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted">
            Chamados enviados na tela de questões para validação de conteúdo técnico.
          </p>
          <p className="mt-1 hidden text-xs text-muted sm:block">
            Arraste os cards entre as colunas para atualizar o status.
          </p>
          <p className="mt-1 text-xs text-muted sm:hidden">
            Use o seletor no card para mover entre colunas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadBugTickets()}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text transition hover:bg-[color:var(--ds-surface-2)] sm:w-auto"
          disabled={isLoading}
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Atualizar
        </button>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-sm text-[color:var(--danger-color)]">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="mb-4 rounded-xl border border-emerald-300/60 bg-emerald-100/60 px-3 py-2 text-sm text-emerald-800">
          {success}
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
          Carregando chamados...
        </div>
      ) : tickets.length ? (
        <>
          {/* Mobile: tab bar + single column */}
          <div className="sm:hidden">
            <div className="mb-3 flex overflow-x-auto rounded-xl border border-border bg-surface p-1 gap-1">
              {BOARD_ORDER.map((status) => {
                const colItems = ticketsByBoard.find((c) => c.status === status)?.items ?? []
                const TabIcon = BOARD_STYLE[status].icon
                const isActive = mobileActiveColumn === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setMobileActiveColumn(status)}
                    className={[
                      "flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-semibold transition",
                      isActive
                        ? ["border", BOARD_STYLE[status].headerClass].join(" ")
                        : "text-muted hover:text-text",
                    ].join(" ")}
                  >
                    <TabIcon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{BOARD_LABEL[status]}</span>
                    <span
                      className={[
                        "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px]",
                        isActive ? BOARD_STYLE[status].countClass : "bg-border text-muted",
                      ].join(" ")}
                    >
                      {colItems.length}
                    </span>
                  </button>
                )
              })}
            </div>

            {ticketsByBoard
              .filter((column) => column.status === mobileActiveColumn)
              .map((column) => (
                <div key={`mobile-col-${column.status}`} className="space-y-2">
                  {column.items.length ? (
                    column.items.map((ticket) => renderTicketCard(ticket, true))
                  ) : (
                    <div
                      className={[
                        "rounded-xl border border-dashed px-3 py-8 text-center text-xs",
                        BOARD_STYLE[column.status].emptyClass,
                      ].join(" ")}
                    >
                      Sem chamados nesta coluna
                    </div>
                  )}
                </div>
              ))}
          </div>

          {/* Desktop/tablet: kanban grid */}
          <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ticketsByBoard.map((column) => (
              <section key={`kanban-col-${column.status}`} className="rounded-2xl border border-border bg-surface p-2">
                <header className={["mb-2 rounded-xl border px-3 py-2.5", BOARD_STYLE[column.status].headerClass].join(" ")}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className={[
                          "inline-flex h-7 w-7 items-center justify-center rounded-lg",
                          BOARD_STYLE[column.status].iconWrapClass,
                        ].join(" ")}
                      >
                        {(() => {
                          const StatusIcon = BOARD_STYLE[column.status].icon
                          return <StatusIcon className="h-4 w-4" />
                        })()}
                      </span>
                      <span className="truncate text-[11px] font-semibold uppercase tracking-[0.08em]">
                        {BOARD_LABEL[column.status]}
                      </span>
                    </div>
                    <span
                      className={[
                        "inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-xs font-semibold",
                        BOARD_STYLE[column.status].countClass,
                      ].join(" ")}
                    >
                      {column.items.length}
                    </span>
                  </div>
                </header>

                <div
                  className={[
                    "min-h-[220px] space-y-2 rounded-xl border border-dashed border-transparent p-1 transition",
                    dropTargetBoard === column.status ? BOARD_STYLE[column.status].dropClass : "",
                  ].join(" ")}
                  onDragOver={(event) => {
                    event.preventDefault()
                    if (dropTargetBoard !== column.status) setDropTargetBoard(column.status)
                  }}
                  onDragLeave={() => {
                    if (dropTargetBoard === column.status) setDropTargetBoard(null)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    handleDrop(column.status)
                  }}
                >
                  {column.items.length ? (
                    column.items.map((ticket) => renderTicketCard(ticket, false))
                  ) : (
                    <div
                      className={[
                        "rounded-xl border border-dashed px-3 py-6 text-center text-xs",
                        BOARD_STYLE[column.status].emptyClass,
                      ].join(" ")}
                    >
                      Sem chamados
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-6 text-sm text-muted">
          Nenhum chamado de bug encontrado.
        </div>
      )}

      {resolutionModalTicket ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Fechar modal de envio"
            onClick={closeResolutionModal}
          />
          <div className="relative z-10 flex w-full max-h-[92dvh] flex-col rounded-t-2xl border border-border bg-surface shadow-xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl">
            <div className="flex-shrink-0 border-b border-border px-4 py-3">
              <h2 className="text-base font-semibold text-text">Enviar retorno ao cliente</h2>
              <p className="mt-0.5 text-xs text-muted">
                Ticket: {resolutionModalTicket.id} | Cliente:{" "}
                {resolutionModalTicket.leadName || resolutionModalTicket.leadEmail || "Nao identificado"}
              </p>
              <p className="text-xs text-muted">
                Destinatário: {resolutionModalTicket.leadEmail || "Sem e-mail cadastrado"}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {resolutionError ? (
                <div className="mb-3 rounded-lg border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-xs text-[color:var(--danger-color)]">
                  {resolutionError}
                </div>
              ) : null}

              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">Assunto</span>
                  <input
                    type="text"
                    value={resolutionSubject}
                    onChange={(event) => setResolutionSubject(event.target.value)}
                    disabled={isSendingResolution}
                    className="h-10 w-full rounded-xl border border-border bg-[color:var(--ds-surface-2)] px-3 text-sm text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-70"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-muted">Mensagem</span>
                  <textarea
                    value={resolutionBody}
                    onChange={(event) => setResolutionBody(event.target.value)}
                    disabled={isSendingResolution}
                    rows={8}
                    className="w-full resize-y rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3 text-sm text-text outline-none transition focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-70 sm:rows-14"
                  />
                </label>
              </div>
            </div>

            <div className="flex-shrink-0 border-t border-border px-4 py-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeResolutionModal}
                disabled={isSendingResolution}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-border px-4 text-sm font-medium text-text transition hover:bg-[color:var(--ds-surface-2)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void sendResolutionEmail()}
                disabled={isSendingResolution || !resolutionModalTicket.leadEmail}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-100 px-4 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSendingResolution ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {isSendingResolution ? "Enviando..." : "Enviar e-mail"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  )
}
