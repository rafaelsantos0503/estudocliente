import { CheckCircle2, Clock3, ListChecks, Pencil, Plus, X } from "lucide-react"
import { cn } from "@/lib/cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PlannerEmptyState } from "./PlannerEmptyState"
import { SelectCard } from "./SelectCard"
import { formatMinutes } from "../utils/cronograma-formatters"
import { formatTime } from "../utils/cronograma-dates"
import { TYPE_OPTIONS, TYPE_PILL_CLASS, PLANNER_EMPTY_COPY } from "../cronograma-constants"
import type { CronogramaRecord } from "../types/domain"
import type { PlannedItemCompletion, RecordContext } from "../types/ui"

type Props = {
  recordDate: string
  recordStart: string
  recordEnd: string
  recordTitle: string
  recordType: string
  recordTarget: string
  recordQuestions: string
  recordNotes: string
  recordSaving: boolean
  recordDeletingId: string | null
  editingRecordId: string | null
  recordRequiresQuantity: boolean
  recordDurationMinutes: number
  recordLaunchCompleted: boolean
  recordSubmitDisabled: boolean
  recordSlotRecords: CronogramaRecord[]
  recordsLoading: boolean
  recordContextLoading: boolean
  recordContext: RecordContext | null
  recordPlannedCompletion: PlannedItemCompletion | null
  selectedCareerName: string | null
  selectedCareerImage: string | null
  selectedContestName: string | null
  selectedContestImage: string | null
  selectedSubjectName: string | null
  onSetQuestions: (value: string) => void
  onSetNotes: (value: string) => void
  onClose: () => void
  onSave: () => void
  onEditRecord: (record: CronogramaRecord) => void
  onDeleteRecord: (record: CronogramaRecord) => void
  onCancelEdit: () => void
}

export function RecordModal({
  recordDate,
  recordStart,
  recordEnd,
  recordTitle,
  recordType,
  recordTarget,
  recordQuestions,
  recordNotes,
  recordSaving,
  recordDeletingId,
  editingRecordId,
  recordRequiresQuantity,
  recordDurationMinutes,
  recordLaunchCompleted,
  recordSubmitDisabled,
  recordSlotRecords,
  recordsLoading,
  recordContextLoading,
  recordContext,
  recordPlannedCompletion,
  selectedCareerName,
  selectedCareerImage,
  selectedContestName,
  selectedContestImage,
  selectedSubjectName,
  onSetQuestions,
  onSetNotes,
  onClose,
  onSave,
  onEditRecord,
  onDeleteRecord,
  onCancelEdit,
}: Props) {
  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <Card className="relative w-full max-w-6xl border-0 bg-surface-modal shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.4em] text-muted">
              Registros
            </div>
            <div className="text-lg font-semibold text-text">Registrar estudo</div>
            <div className="mt-1 text-xs text-muted">
              {recordDate} | {recordStart} - {recordEnd}
            </div>
            <div className="mt-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]",
                  recordRequiresQuantity
                    ? "border-brand-purple/40 bg-brand-purple/10 text-[color:var(--brand-purple)]"
                    : "border-brand-blue/35 bg-brand-blue/10 text-[color:var(--brand-blue)]",
                )}
              >
                {recordRequiresQuantity ? (
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {recordRequiresQuantity ? "Modo questões" : "Modo horas"}
              </span>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <CardContent className="max-h-[75vh] overflow-y-auto p-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
            <div className="space-y-6">
              <div className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                <div className="text-sm font-semibold text-text">
                  Profissão, Concurso e Matéria
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <SelectCard
                    title={recordContext?.careerName || selectedCareerName || "Sem profissão"}
                    imageUrl={recordContext?.careerImageUrl ?? selectedCareerImage ?? undefined}
                    subtitle="Profissão"
                    selected
                    staticCard
                    aspect="poster"
                    className="pointer-events-none"
                    loading={Boolean(
                      recordContextLoading &&
                        recordContext?.careerId &&
                        !recordContext?.careerName,
                    )}
                  />
                  <SelectCard
                    title={recordContext?.contestName || selectedContestName || "Sem concurso"}
                    imageUrl={recordContext?.contestImageUrl ?? selectedContestImage ?? undefined}
                    subtitle="Concurso"
                    selected
                    staticCard
                    aspect="poster"
                    className="pointer-events-none"
                    loading={Boolean(
                      recordContextLoading &&
                        recordContext?.contestId &&
                        !recordContext?.contestName,
                    )}
                  />
                  <SelectCard
                    title={recordContext?.subjectName || selectedSubjectName || "Sem matéria"}
                    imageUrl={null}
                    subtitle="Matéria"
                    selected
                    staticCard
                    aspect="poster"
                    className="pointer-events-none"
                  />
                </div>
                <div className="mt-3 text-xs text-muted">
                  Apenas para referência. Não é possível alterar aqui.
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold text-text">
                    Registros deste planejamento
                  </div>
                  <div className="text-xs text-muted">
                    {recordSlotRecords.length}{" "}
                    {recordSlotRecords.length === 1 ? "registro" : "registros"}
                  </div>
                </div>
                <div className="mt-4 grid gap-2">
                  {recordsLoading ? (
                    <div className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface)] p-4 text-center text-xs text-muted animate-pulse">
                      Carregando registros...
                    </div>
                  ) : recordSlotRecords.length === 0 ? (
                    <PlannerEmptyState
                      variant="compact"
                      title={PLANNER_EMPTY_COPY.recordSlotNoData}
                      className="rounded-xl border border-dashed border-border bg-[color:var(--ds-surface)] p-4 text-center text-xs"
                    />
                  ) : (
                    recordSlotRecords.map((record) => {
                      const recordTypeLabel =
                        TYPE_OPTIONS.find((opt) => opt.value === record.type)?.label ?? record.type
                      const startLabel = formatTime(new Date(record.started_at))
                      const endLabel = formatTime(new Date(record.ended_at))
                      return (
                        <div
                          key={record.id}
                          className={cn(
                            "flex items-start justify-between gap-3 rounded-xl border border-border bg-[color:var(--ds-surface)] p-3",
                            record.id === editingRecordId &&
                              "border-brand-purple/40 bg-[color:var(--ds-surface-2)]",
                          )}
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-muted">
                              {startLabel}-{endLabel}
                            </div>
                            <div className="text-sm font-semibold text-text truncate">
                              {record.title}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                  TYPE_PILL_CLASS[record.type] ??
                                    "bg-[var(--fill-quaternary)] text-muted",
                                )}
                              >
                                {recordTypeLabel}
                              </span>
                              {record.questions_count != null ? (
                                <span>Qtd: {record.questions_count}</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditRecord(record)}
                              className="text-xs font-semibold text-brand-blue transition hover:text-brand-purple"
                              disabled={recordSaving || recordDeletingId === record.id}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(record)}
                              className="text-xs font-semibold text-rose-500 transition hover:text-rose-600"
                              disabled={recordSaving || recordDeletingId === record.id}
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-4">
                <div className="text-sm font-semibold text-text">Dados do estudo</div>
                <div className="mt-4 grid gap-3">
                  <div
                    className={cn(
                      "rounded-lg border px-3 py-2",
                      recordRequiresQuantity
                        ? "border-brand-purple/35 bg-brand-purple/10"
                        : "border-brand-blue/35 bg-brand-blue/10",
                    )}
                  >
                    <div
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                        recordRequiresQuantity
                          ? "text-[color:var(--brand-purple)]"
                          : "text-[color:var(--brand-blue)]",
                      )}
                    >
                      {recordRequiresQuantity ? (
                        <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {recordRequiresQuantity
                          ? "Lançamento de questões"
                          : "Lançamento por horas"}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      {recordRequiresQuantity
                        ? "Este registro contabiliza quantidade realizada."
                        : "Este registro contabiliza tempo de estudo no bloco."}
                    </div>
                    {recordRequiresQuantity && recordTarget ? (
                      <div className="mt-1 text-[11px] font-semibold text-text">
                        Meta planejada: {recordTarget}
                      </div>
                    ) : null}
                    {!editingRecordId && recordPlannedCompletion?.targetQuestions != null ? (
                      <div className="mt-1 text-[11px] text-muted">
                        Progresso:{" "}
                        {Math.min(
                          recordPlannedCompletion.totalQuestions,
                          recordPlannedCompletion.targetQuestions,
                        )}
                        /{recordPlannedCompletion.targetQuestions}
                      </div>
                    ) : null}
                    {!recordRequiresQuantity ? (
                      <div className="mt-1 text-[11px] font-semibold text-text">
                        Duração do bloco: {formatMinutes(recordDurationMinutes)}
                      </div>
                    ) : null}
                    {recordLaunchCompleted ? (
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/70 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Meta concluída. Não é possível registrar novamente.
                      </div>
                    ) : null}
                  </div>
                  <div className="grid gap-2">
                    <Label>Data</Label>
                    <Input type="date" value={recordDate} disabled readOnly />
                  </div>
                  <div className="grid gap-2">
                    <Label>Título do estudo</Label>
                    <Input value={recordTitle} disabled readOnly />
                  </div>
                  <div className="grid gap-2">
                    <Label>Categoria</Label>
                    <select
                      className="h-11 w-full rounded-md border border-border bg-[color:var(--ds-surface)] px-3 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"
                      value={recordType}
                      disabled
                    >
                      {TYPE_OPTIONS.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {recordRequiresQuantity ? (
                    <>
                      <div className="grid gap-2">
                        <Label>
                          {recordType === "questoes"
                            ? "Meta de questões"
                            : recordType === "revisao"
                              ? "Meta de revisões"
                              : recordType === "simulado"
                                ? "Meta de provas"
                                : recordType === "resumo"
                                  ? "Meta de resumos"
                                  : "Meta de estudo"}
                        </Label>
                        <Input value={recordTarget} disabled readOnly />
                      </div>
                      <div className="grid gap-2">
                        <Label>
                          {recordType === "questoes"
                            ? "Questões realizadas"
                            : recordType === "revisao"
                              ? "Revisões realizadas"
                              : recordType === "simulado"
                                ? "Provas realizadas"
                                : recordType === "resumo"
                                  ? "Resumos realizados"
                                  : "Tempo estudado"}
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          value={recordQuestions}
                          onChange={(event) => onSetQuestions(event.target.value)}
                          disabled={recordLaunchCompleted && !editingRecordId}
                        />
                      </div>
                    </>
                  ) : null}
                  <div className="grid gap-2">
                    <Label>Notas (opcional)</Label>
                    <Input
                      value={recordNotes}
                      onChange={(event) => onSetNotes(event.target.value)}
                      disabled={recordLaunchCompleted && !editingRecordId}
                    />
                  </div>
                  <Button
                    className={cn(
                      "w-full rounded-full",
                      recordLaunchCompleted &&
                        "border border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-500/95",
                    )}
                    onClick={onSave}
                    disabled={recordSubmitDisabled}
                  >
                    {editingRecordId ? (
                      <Pencil className="h-4 w-4" />
                    ) : recordLaunchCompleted ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {recordLaunchCompleted
                      ? "Concluído"
                      : recordSaving
                        ? editingRecordId
                          ? "Salvando..."
                          : recordRequiresQuantity
                            ? "Registrando questões..."
                            : "Registrando horas..."
                        : editingRecordId
                          ? "Salvar alterações"
                          : recordRequiresQuantity
                            ? "Registrar questões"
                            : "Registrar horas"}
                  </Button>
                  {editingRecordId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full rounded-full"
                      onClick={onCancelEdit}
                      disabled={recordSaving}
                    >
                      Cancelar edição
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
