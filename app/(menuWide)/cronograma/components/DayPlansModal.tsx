import { useEffect, useMemo, type MouseEvent, type RefObject } from "react"
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  Target,
  X,
} from "lucide-react"
import { cn } from "@/lib/cn"
import { parseTimeToMinutes } from "../utils/cronograma-formatters"
import { normalizeHexColor } from "../utils/cronograma-colors"
import { formatConsumedDisplayValue } from "../utils/cronograma-helpers"
import { normalizeRecordType } from "../utils/cronograma-records"
import {
  getDayPlanItemKey,
  normalizeSubjectName,
  resolvePlannedItemColor,
} from "../utils/cronograma-misc"
import type { CronogramaItem } from "../types/domain"
import { CronogramaRelaxEmptyState } from "./CronogramaRelaxEmptyState"
import type {
  PlannedItemCompletion,
  QuickCompleteRequest,
  SubjectColorPickerState,
} from "../types/ui"

type Props = {
  dayPlansModalDate: Date | null
  dayPlansModalContestName: string
  dayPlansModalHasContent: boolean
  dayPlansModalItems: CronogramaItem[]
  subjectColorPicker: SubjectColorPickerState | null
  subjectColorPickerPopoverRef: RefObject<HTMLDivElement | null>
  studyPlanSubjectColors: Map<string, string>
  studyPlanSubjectColorsById: Map<string, string>
  subjectColorSavingKey: string | null
  dayPlanCompletionByKey: Map<string, PlannedItemCompletion>
  quickCompleteSaving: boolean
  quickCompleteRequest: QuickCompleteRequest | null
  onClose: () => void
  onNavigatePrevDay: () => void
  onNavigateNextDay: () => void
  onOpenSubjectColorPicker: (
    event: MouseEvent<HTMLButtonElement>,
    payload: {
      itemKey: string
      planId: string
      subjectId: string
      subjectName: string
      color: string
    },
  ) => void
  onSubjectColorChange: (planId: string, subjectId: string, nextColor: string) => void
  onOpenRecordModal: (date: Date, item: CronogramaItem) => void
  onQuickCompleteSession: (item: CronogramaItem) => void
  onRequestQuickCompleteAll: () => void
}

type SessionStatus = "done" | "live" | "next" | "later"

type ModalSession = {
  item: CronogramaItem
  itemKey: string
  subject: string
  title: string
  color: string
  targetQuestions: number | null
  totalQuestions: number
  minutes: number
  done: boolean
  start: string
  end: string
  status: SessionStatus
}

const HERO_BG =
  "linear-gradient(155deg, oklch(70% 0.13 295) 0%, oklch(58% 0.18 285) 60%, oklch(48% 0.20 275) 100%)"
const SERIF = '"Iowan Old Style", "Palatino Linotype", Georgia, serif'

const clamp = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0

const getDuration = (item: CronogramaItem) => {
  const explicit = Math.max(0, Math.floor(Number(item.duration_minutes ?? 0)))
  if (explicit > 0) return explicit
  return Math.max(0, parseTimeToMinutes(item.end_time) - parseTimeToMinutes(item.start_time))
}

const formatHeroTime = (minutes: number) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours <= 0) return `${rest}m`
  if (rest === 0) return `${hours}h`
  return `${hours}h${String(rest).padStart(2, "0")}`
}

const formatShortDate = (date: Date) =>
  date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "")

const formatWeekday = (date: Date) =>
  date.toLocaleDateString("pt-BR", { weekday: "long" }).toLowerCase()

const formatMonthYear = (date: Date) =>
  date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).toLowerCase()

const formatMonthOnly = (date: Date) =>
  date.toLocaleDateString("pt-BR", { month: "long" }).toLowerCase()

const getSessionVisualMeta = (session: ModalSession) => {
  const normalizedType =
    session.item.session_type === "simulado"
      ? "simulado"
      : normalizeRecordType(session.item.type, "teoria")

  if (normalizedType === "simulado") {
    return {
      icon: Target,
      label: "Simulado",
      color: "#d97706",
      background: "rgba(217,119,6,0.12)",
      trailingLabel: `${session.start}-${session.end}`,
    }
  }

  if (normalizedType === "questoes" || session.targetQuestions) {
    return {
      icon: BookOpen,
      label: "Questões",
      color: "#7c3aed",
      background: "rgba(124,58,237,0.12)",
      trailingLabel: `${session.targetQuestions ?? session.totalQuestions ?? 0} questões`,
    }
  }

  return {
    icon: Clock3,
    label: "Estudo",
    color: "#2563eb",
    background: "rgba(37,99,235,0.12)",
    trailingLabel: `${session.start}-${session.end}`,
  }
}

const formatRelativeNext = (date: Date | null, time: string | null) => {
  if (!date || !time) return "sem horário"
  const [hours, minutes] = time.split(":").map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "sem horário"
  const target = new Date(date)
  target.setHours(hours, minutes, 0, 0)
  const now = new Date()
  const diffMinutes = Math.round((target.getTime() - now.getTime()) / 60000)

  if (target.toDateString() === now.toDateString() && diffMinutes <= 15 && diffMinutes >= -45) {
    return "agora"
  }

  if (target.toDateString() === now.toDateString() && diffMinutes > 0) {
    const diffHours = Math.floor(diffMinutes / 60)
    const restMinutes = diffMinutes % 60
    if (diffHours <= 0) return `em ${diffMinutes}m`
    return restMinutes
      ? `em ${diffHours}h${String(restMinutes).padStart(2, "0")}`
      : `em ${diffHours}h`
  }

  if (diffMinutes < 0) return "em andamento"
  return formatShortDate(target)
}

function Pill({ tone, children }: { tone: "accent" | "green" | "gray"; children: string }) {
  const toneClass =
    tone === "green"
      ? "bg-[color:var(--green-soft)] text-[color:var(--green)]"
      : tone === "gray"
        ? "bg-[var(--fill-quaternary)] text-[var(--label-secondary)]"
        : "bg-[var(--accent-soft)] text-[var(--accent-on-soft)]"

  return (
    <span
      className={cn(
        "inline-flex rounded-full px-[9px] py-1 text-[11px] font-bold uppercase tracking-[0.12em]",
        toneClass,
      )}
    >
      {children}
    </span>
  )
}

export function DayPlansModal({
  dayPlansModalDate,
  dayPlansModalContestName: _dayPlansModalContestName,
  dayPlansModalHasContent,
  dayPlansModalItems,
  subjectColorPicker: _subjectColorPicker,
  subjectColorPickerPopoverRef: _subjectColorPickerPopoverRef,
  studyPlanSubjectColors,
  studyPlanSubjectColorsById,
  subjectColorSavingKey: _subjectColorSavingKey,
  dayPlanCompletionByKey,
  quickCompleteSaving,
  quickCompleteRequest,
  onClose,
  onNavigatePrevDay,
  onNavigateNextDay,
  onOpenSubjectColorPicker: _onOpenSubjectColorPicker,
  onSubjectColorChange: _onSubjectColorChange,
  onOpenRecordModal,
  onQuickCompleteSession,
  onRequestQuickCompleteAll,
}: Props) {
  const sessions = useMemo<ModalSession[]>(() => {
    const base = dayPlansModalItems
      .slice()
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((item) => {
        const itemKey = getDayPlanItemKey(item)
        const completion = dayPlanCompletionByKey.get(itemKey)
        const subject = formatConsumedDisplayValue(item.subject?.trim() || item.label.trim() || "Sessão")
        const title =
          item.subject?.trim() && normalizeSubjectName(item.subject) !== normalizeSubjectName(item.label)
            ? formatConsumedDisplayValue(item.label)
            : subject

        return {
          item,
          itemKey,
          subject,
          title,
          color:
            resolvePlannedItemColor(item, studyPlanSubjectColors, studyPlanSubjectColorsById) ??
            normalizeHexColor(item.color) ??
            "oklch(62% 0.15 295)",
          targetQuestions:
            completion?.targetQuestions ??
            (Number(item.target_questions) > 0 ? Math.floor(Number(item.target_questions)) : null),
          totalQuestions: completion?.totalQuestions ?? 0,
          minutes: getDuration(item),
          done: Boolean(completion?.completed),
          start: item.start_time || "--:--",
          end: item.end_time || "--:--",
          status: "later" as SessionStatus,
        }
      })

    const liveIndex = base.findIndex((session) => !session.done)
    const nextIndex =
      liveIndex >= 0 ? base.findIndex((session, index) => index > liveIndex && !session.done) : -1

    return base.map((session, index) => ({
      ...session,
      status: session.done
        ? "done"
        : index === liveIndex
          ? "live"
          : index === nextIndex
            ? "next"
            : "later",
    }))
  }, [dayPlanCompletionByKey, dayPlansModalItems, studyPlanSubjectColors, studyPlanSubjectColorsById])

  const totalMinutes = sessions.reduce((acc, session) => acc + session.minutes, 0)
  const doneMinutes = sessions.filter((session) => session.done).reduce((acc, session) => acc + session.minutes, 0)
  const progressPercent = clamp(totalMinutes ? (doneMinutes / totalMinutes) * 100 : 0)
  const firstPending = sessions.find((session) => session.status === "live") ?? null
  const upcoming = sessions.find((session) => session.status === "next") ?? firstPending ?? sessions[0] ?? null
  const primary = firstPending ?? sessions[0] ?? null
  const pending = sessions.filter((session) => !session.done)

  useEffect(() => {
    if (typeof window === "undefined") return

    const scrollY = window.scrollY
    const htmlStyle = document.documentElement.style
    const bodyStyle = document.body.style

    const prevHtmlOverflow = htmlStyle.overflow
    const prevHtmlOverscroll = htmlStyle.overscrollBehavior
    const prevBodyOverflow = bodyStyle.overflow
    const prevBodyPosition = bodyStyle.position
    const prevBodyTop = bodyStyle.top
    const prevBodyLeft = bodyStyle.left
    const prevBodyRight = bodyStyle.right
    const prevBodyWidth = bodyStyle.width
    const prevBodyOverscroll = bodyStyle.overscrollBehavior

    htmlStyle.overflow = "hidden"
    htmlStyle.overscrollBehavior = "none"
    bodyStyle.overflow = "hidden"
    bodyStyle.position = "fixed"
    bodyStyle.top = `-${scrollY}px`
    bodyStyle.left = "0"
    bodyStyle.right = "0"
    bodyStyle.width = "100%"
    bodyStyle.overscrollBehavior = "none"

    return () => {
      htmlStyle.overflow = prevHtmlOverflow
      htmlStyle.overscrollBehavior = prevHtmlOverscroll
      bodyStyle.overflow = prevBodyOverflow
      bodyStyle.position = prevBodyPosition
      bodyStyle.top = prevBodyTop
      bodyStyle.left = prevBodyLeft
      bodyStyle.right = prevBodyRight
      bodyStyle.width = prevBodyWidth
      bodyStyle.overscrollBehavior = prevBodyOverscroll
      window.scrollTo(0, scrollY)
    }
  }, [])

  const emptyState = (
    <div className="flex min-h-full w-full items-center justify-center">
      <CronogramaRelaxEmptyState
        imageClassName="w-[220px] sm:w-[250px]"
        copyClassName="mt-5 text-[15px]"
      />
    </div>
  )

  const openItem = (item: CronogramaItem | null) => {
    if (!dayPlansModalDate || !item) return
    onOpenRecordModal(dayPlansModalDate, item)
    onClose()
  }

  const renderTimeline = () => {
    if (!sessions.length) {
      return (
        <div className="rounded-[16px] border border-dashed border-[var(--sep)] bg-[color:var(--bg-elevated)] px-4 py-5 text-[13px] text-[var(--label-secondary)]">
          Não há sessões planejadas para este dia.
        </div>
      )
    }

    return sessions.map((session, index) => {
      const saving =
        Boolean(quickCompleteSaving) &&
        Boolean(quickCompleteRequest) &&
        getDayPlanItemKey(quickCompleteRequest!.item) === session.itemKey
      const visualMeta = getSessionVisualMeta(session)
      const VisualIcon = visualMeta.icon
      const detail = session.targetQuestions
        ? `${session.minutes} min · questões · ${session.targetQuestions} questões`
        : `${session.minutes} min · estudo · ${session.start}-${session.end}`
      return (
        <div key={session.itemKey} className="relative flex gap-[14px]">
          <div className="w-[56px] shrink-0 pt-1 text-right">
            <div className="text-[13px] font-bold tabular-nums tracking-[-0.02em] text-[var(--label-secondary)]">{session.start}</div>
            <div className="mt-1 text-[11px] tabular-nums text-[var(--label-tertiary)]">{session.end}</div>
          </div>

          <div className="relative w-[18px] shrink-0 pt-2">
            <div
              className="mx-auto flex h-[14px] w-[14px] items-center justify-center rounded-full"
              style={{
                background:
                  session.status === "done"
                    ? "oklch(59% 0.18 150)"
                    : session.status === "live"
                      ? session.color
                      : "transparent",
                border:
                  session.status === "done" || session.status === "live"
                    ? "none"
                    : `1.5px solid ${session.color}`,
                boxShadow:
                  session.status === "live"
                    ? "0 0 0 4px color-mix(in oklch, oklch(62% 0.15 295) 18%, transparent)"
                    : "none",
              }}
            >
              {session.status === "done" ? <Check className="h-2 w-2 text-white" strokeWidth={4} /> : null}
            </div>
            {index < sessions.length - 1 ? (
              <div className="absolute bottom-[-16px] left-1/2 top-6 w-[1.5px] -translate-x-1/2 bg-[var(--sep)]" />
            ) : null}
          </div>

          <div className={cn("min-w-0 flex-1", index < sessions.length - 1 ? "pb-4" : "")}>
            <div
              className="rounded-[14px] px-[14px] py-3"
              style={{
                background: "var(--bg-elevated)",
                border: "0.5px solid var(--sep)",
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <div className="text-[15px] font-semibold leading-[1.25] tracking-[-0.01em] text-[var(--label)]">
                      {session.title}
                    </div>
                    {/*
                    Session edit trigger
                    {!session.done ? (
                      <button
                        type="button"
                        onClick={() => openItem(session.item)}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--label-tertiary)] transition hover:text-[var(--label-secondary)]"
                        aria-label={`Editar ${session.title}`}
                      >
                        <Pencil className="h-[11px] w-[11px]" />
                      </button>
                    ) : null}
                    */}
                  </div>
                  <div className="mt-[8px] flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fill-quaternary)] px-2 py-[4px] font-medium text-[var(--label-secondary)]">
                      <Clock3 className="h-[11px] w-[11px]" />
                      {session.minutes} min
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-[4px] font-medium"
                      style={{
                        color: visualMeta.color,
                        backgroundColor: visualMeta.background,
                      }}
                    >
                      <VisualIcon className="h-[11px] w-[11px]" />
                      {visualMeta.label}
                    </span>
                    <span className="text-[11px] text-[var(--label-tertiary)]">
                      {visualMeta.trailingLabel}
                    </span>
                  </div>
                </div>

                {session.status === "done" ? (
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-white">
                    <Check className="h-4 w-4" />
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onQuickCompleteSession(session.item)}
                    disabled={saving || quickCompleteSaving}
                    className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[var(--accent-outline)] bg-[var(--bg-elevated)] text-[var(--accent)] transition hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label={`Marcar ${session.title} como concluída`}
                  >
                    {saving ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : null}
                  </button>
                )}
              </div>

            </div>
          </div>
        </div>
      )
    })
  }

  const hero = dayPlansModalDate ? (
    <div style={{ background: HERO_BG }} className="relative overflow-hidden px-6 pb-[22px] pt-6 text-white">
      <div aria-hidden className="absolute right-[-60px] top-[-60px] h-[220px] w-[220px] rounded-full blur-[20px]" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.18), transparent)" }} />
      <div aria-hidden className="absolute bottom-[-90px] left-[-40px] h-[240px] w-[240px] rounded-full blur-[30px]" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.12), transparent)" }} />
      <div className="relative mb-[14px] flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] opacity-85"><span>{formatWeekday(dayPlansModalDate)}</span><span className="h-[3px] w-[3px] rounded-full bg-white/50" /><span>{formatMonthYear(dayPlansModalDate)}</span></div>
      <div className="relative flex items-end justify-between gap-4"><div><div className="text-[96px] font-bold leading-[0.85] tracking-[-0.08em]">{dayPlansModalDate.getDate()}</div><div className="mt-1 text-[18px] font-semibold tracking-[-0.03em] opacity-95">de {formatMonthOnly(dayPlansModalDate)}</div></div><div className="relative h-[88px] w-[88px] shrink-0"><svg width="88" height="88" viewBox="0 0 104 104" className="h-[88px] w-[88px]"><circle cx="52" cy="52" r="44" stroke="rgba(255,255,255,0.18)" strokeWidth="8" fill="none" /><circle cx="52" cy="52" r="44" stroke="#fff" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray={`${(progressPercent / 100) * 2 * Math.PI * 44} ${2 * Math.PI * 44}`} transform="rotate(-90 52 52)" /></svg><div className="absolute inset-0 flex flex-col items-center justify-center"><div className="text-[22px] font-bold leading-none tracking-[-0.03em]">{progressPercent}<span className="text-[12px] font-medium opacity-85">%</span></div><div className="mt-1 text-[9px] font-bold uppercase tracking-[0.12em] opacity-85">do dia</div></div></div></div>
      {/*
      Hero summary stats - mobile
      <div className="relative mt-[18px] grid grid-cols-3 rounded-[14px] border border-white/20 bg-white/10 px-3 py-[10px] backdrop-blur-[8px]">{[{ label: "Sessoes", value: sessions.length }, { label: "Tempo", value: formatHeroTime(totalMinutes) }, { label: "Proxima", value: upcoming?.start ?? "--:--" }].map((stat, index) => <div key={stat.label} className="px-3" style={{ borderRight: index < 2 ? "0.5px solid rgba(255,255,255,0.22)" : "none" }}><div className="text-[9px] font-bold uppercase tracking-[0.08em] opacity-75">{stat.label}</div><div className="mt-1 text-[18px] font-bold tracking-[-0.03em] tabular-nums">{stat.value}</div></div>)}</div>
      */}
    </div>
  ) : null

  return (
    <div className="fixed inset-0 z-[2100] overscroll-none">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[6px]" onClick={onClose} />
      <div className="relative z-10 flex h-full items-end justify-center lg:items-center lg:p-8">
        <div className="relative flex h-[calc(100dvh-28px)] w-full flex-col overflow-hidden rounded-t-[22px] bg-[color:var(--bg-elevated)] shadow-[var(--shadow-modal)] lg:hidden">
          <div className="absolute left-1/2 top-2 z-20 -translate-x-1/2"><div className="h-[5px] w-10 rounded-full bg-white/40 backdrop-blur-[10px]" /></div>
          <button type="button" onClick={onClose} className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full border-0 bg-white/20 text-white backdrop-blur-[12px]"><X className="h-[14px] w-[14px]" strokeWidth={2.5} /></button>
          {hero}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5",
              dayPlansModalHasContent ? "pb-6" : "flex items-center justify-center pb-8",
            )}
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {dayPlansModalHasContent ? (
              <div className="space-y-6">
                <div><div className="mb-[14px] text-[12px] italic text-[rgba(60,60,67,0.72)]" style={{ fontFamily: SERIF }}>agenda do dia</div><div className="ml-[-4px]">{renderTimeline()}</div></div>
              </div>
            ) : emptyState}
          </div>
        </div>

        <div className="hidden overflow-hidden rounded-[24px] bg-[color:var(--bg-elevated)] shadow-[var(--shadow-modal)] lg:grid" style={{ width: "min(1100px, calc(100vw - 64px))", height: "min(740px, calc(100dvh - 64px))", gridTemplateColumns: "440px minmax(0, 1fr)" }}>
          <div className="relative flex flex-col overflow-hidden text-white" style={{ background: HERO_BG }}>
            <div aria-hidden className="absolute right-[-80px] top-[-80px] h-[280px] w-[280px] rounded-full blur-[20px]" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.18), transparent)" }} />
            <div aria-hidden className="absolute bottom-[-120px] left-[-60px] h-[320px] w-[320px] rounded-full blur-[40px]" style={{ background: "radial-gradient(closest-side, rgba(255,255,255,0.12), transparent)" }} />
            <div className="relative flex h-full flex-col px-9 pb-7 pt-8">
              {dayPlansModalDate ? <><div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] opacity-85"><span>{formatWeekday(dayPlansModalDate)}</span><span className="h-[3px] w-[3px] rounded-full bg-white/50" /><span>{formatMonthYear(dayPlansModalDate)}</span></div><div className="mt-6"><div className="text-[220px] font-bold leading-[0.82] tracking-[-0.08em]">{dayPlansModalDate.getDate()}</div><div className="mt-2 text-[26px] font-semibold tracking-[-0.03em] opacity-95">de {formatMonthOnly(dayPlansModalDate)}</div></div></> : null}
              <div className="flex-1" />
              {/*
              Hero summary stats - desktop
              <div className="rounded-[16px] border border-white/20 bg-white/10 px-[18px] py-4 backdrop-blur-[8px]"><div className="grid grid-cols-3">{[{ label: "Sessoes", value: sessions.length }, { label: "Tempo", value: formatHeroTime(totalMinutes) }, { label: "Proxima", value: upcoming?.start ?? "--:--" }].map((stat, index) => <div key={stat.label} className="px-[14px]" style={{ borderRight: index < 2 ? "0.5px solid rgba(255,255,255,0.22)" : "none" }}><div className="text-[9px] font-bold uppercase tracking-[0.08em] opacity-75">{stat.label}</div><div className="mt-1 text-[22px] font-bold tracking-[-0.03em] tabular-nums">{stat.value}</div></div>)}</div></div>
              */}
            </div>
          </div>

          <div className="flex min-h-0 flex-col overflow-hidden bg-[var(--bg-secondary)] [&>div:first-child>button:not(:last-child)]:hidden [&>div:last-child]:hidden">
            <div className="flex items-center gap-[10px] border-b border-[var(--sep)] px-7 py-[14px]"><div className="flex items-center gap-2"><button type="button" onClick={onNavigatePrevDay} className="flex h-8 w-8 items-center justify-center rounded-[10px] border-0 bg-[var(--fill-quaternary)] text-[var(--label-secondary)]"><ChevronLeft className="h-[14px] w-[14px]" /></button><button type="button" onClick={onNavigateNextDay} className="flex h-8 w-8 items-center justify-center rounded-[10px] border-0 bg-[var(--fill-quaternary)] text-[var(--label-secondary)]"><ChevronRight className="h-[14px] w-[14px]" /></button></div><div className="flex-1 pl-1 text-[13px] text-[var(--label-tertiary)]">{dayPlansModalDate ? <><span className="font-semibold text-[var(--label)]">{formatShortDate(dayPlansModalDate)}</span>{` · ${formatShortDate(new Date(dayPlansModalDate.getTime() - 86400000))} ← • → ${formatShortDate(new Date(dayPlansModalDate.getTime() + 86400000))}`}</> : null}</div><button type="button" onClick={() => openItem(primary?.item ?? null)} disabled={!primary || quickCompleteSaving} className="flex h-8 w-8 items-center justify-center rounded-[10px] border-0 bg-[var(--fill-quaternary)] text-[var(--label-secondary)] disabled:opacity-50"><Pencil className="h-[14px] w-[14px]" /></button><button type="button" onClick={onRequestQuickCompleteAll} disabled={!pending.length || quickCompleteSaving} className="flex h-8 w-8 items-center justify-center rounded-[10px] border-0 bg-[var(--fill-quaternary)] text-[var(--label-secondary)] disabled:opacity-50"><MoreHorizontal className="h-[14px] w-[14px]" /></button><button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--sep)] bg-[var(--bg-elevated)] text-[var(--label)]"><X className="h-[14px] w-[14px]" /></button></div>
            <div
              className={cn(
                "min-h-0 flex-1 overflow-y-auto overscroll-contain px-8",
                dayPlansModalHasContent ? "pb-6 pt-[26px]" : "flex items-center justify-center py-8",
              )}
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {dayPlansModalHasContent ? (
                <div className="space-y-6">

                  <div className="ml-[-4px]">{renderTimeline()}</div>
                </div>
              ) : emptyState}
            </div>
            <div className="flex items-center gap-[10px] border-t border-[var(--sep)] bg-[var(--bg-secondary)] px-8 py-[14px]"><button type="button" onClick={() => openItem(primary?.item ?? null)} disabled={!primary || quickCompleteSaving} className="inline-flex items-center gap-2 rounded-[12px] border-0 bg-[var(--fill-quaternary)] px-4 py-[11px] text-[13px] font-medium text-[var(--label-secondary)] disabled:opacity-50"><RefreshCw className="h-[13px] w-[13px]" />Reagendar</button><button type="button" onClick={onRequestQuickCompleteAll} disabled={!pending.length || quickCompleteSaving} className="inline-flex items-center gap-2 rounded-[12px] border-0 bg-[var(--fill-quaternary)] px-4 py-[11px] text-[13px] font-medium text-[var(--label-secondary)] disabled:opacity-50"><Check className="h-[13px] w-[13px]" strokeWidth={2.5} />Marcar todas como feitas</button><div className="flex-1" /><button type="button" onClick={() => openItem(primary?.item ?? null)} disabled={!primary} className="inline-flex items-center gap-2 rounded-[12px] border-0 bg-[var(--label)] px-[22px] py-3 text-[14px] font-semibold text-[var(--bg-elevated)] disabled:opacity-50"><Play className="h-[13px] w-[13px] fill-current" />{primary?.done ? "Reabrir sessão" : "Começar próxima sessão"}</button></div>
          </div>
        </div>
      </div>
    </div>
  )
}
