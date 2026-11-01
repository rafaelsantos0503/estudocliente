"use client"

import { useEffect, useRef, useState } from "react"
import type { ChangeEvent, ReactNode } from "react"
import Link from "next/link"
import { ExternalLink, FileText, Loader2, RefreshCw, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/cn"
import {
  formatIsoDate,
  suggestContestStatus,
  type ContestDraft,
  type ContestDraftStatus,
  type ContestWatchItem,
  type PublishContestDraftResponse,
} from "@/lib/contest-watch"
import { ApiError, apiFetch } from "@/lib/http"

// Mesmo limite do backend (o PDF vai inline para a IA).
const EDITAL_MAX_BYTES = 14 * 1024 * 1024

const LABEL_CLASS = "text-label font-semibold uppercase tracking-wide text-muted"
const SELECT_CLASS =
  "h-10 w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 text-ui text-text shadow-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue"

const STATUS_OPTIONS: Array<{ value: ContestDraftStatus; label: string }> = [
  { value: "planned", label: "Previsto" },
  { value: "open", label: "Inscrições abertas" },
  { value: "closed", label: "Inscrições encerradas" },
]

type DraftForm = {
  roleIndex: number
  title: string
  career_name: string
  exam_board_name: string
  area: string
  scope: string
  level: string
  status: ContestDraftStatus
  vacancies: string
  salary: string
  registration_end: string
  exam_date: string
  edital_url: string
  steps: string
  subjects: string
  city: string
  state: string
  notify_students: boolean
}

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof ApiError || error instanceof Error ? error.message || fallback : fallback

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

const uniqueNames = (names: string[]) =>
  names.filter((name, index) => names.findIndex((other) => other.toLowerCase() === name.toLowerCase()) === index)

const applyRole = (form: DraftForm, draft: ContestDraft, roleIndex: number): DraftForm => {
  const role = draft.roles[roleIndex] ?? null
  const place = draft.state ? `${draft.org_name} - ${draft.state}` : draft.org_name
  return {
    ...form,
    roleIndex,
    title: role ? `${place} - ${role.name}` : place,
    career_name: role?.name ?? "",
    level: role?.level ?? "",
    vacancies: role?.vacancies != null ? String(role.vacancies) : "",
    salary: role?.salary != null ? String(role.salary) : "",
    subjects: uniqueNames([...draft.common_subject_names, ...(role?.subject_names ?? [])]).join("\n"),
  }
}

const buildForm = (draft: ContestDraft, roleIndex = 0): DraftForm =>
  applyRole(
    {
      roleIndex,
      title: "",
      career_name: "",
      exam_board_name: draft.exam_board_name ?? "",
      area: draft.area ?? "",
      scope: "Municipal",
      level: "",
      status: suggestContestStatus(draft),
      vacancies: "",
      salary: "",
      registration_end: draft.registration_end ?? "",
      exam_date: draft.exam_date ?? "",
      edital_url: draft.exam_board_url ?? "",
      steps: draft.steps.join("\n"),
      subjects: "",
      city: draft.city ?? "",
      state: draft.state ?? "",
      notify_students: false,
    },
    draft,
    draft.roles[roleIndex] ? roleIndex : 0,
  )

const buildStatusLabel = (status: ContestDraftStatus, draft: ContestDraft) => {
  if (status === "open") return "Inscrições abertas"
  if (status === "closed") return "Inscrições encerradas"
  const start = formatIsoDate(draft.registration_start)
  return start ? `Inscrições a partir de ${start}` : "Previsto"
}

const isValidUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

function Field({ label, htmlFor, className, children }: { label: string; htmlFor: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className={LABEL_CLASS}>
        {label}
      </Label>
      {children}
    </div>
  )
}

export function ContestDraftDialog({
  item,
  onClose,
  onItemChange,
  onPublished,
}: {
  item: ContestWatchItem | null
  onClose: () => void
  onItemChange: (item: ContestWatchItem) => void
  onPublished: (result: PublishContestDraftResponse) => void
}) {
  const [form, setForm] = useState<DraftForm | null>(null)
  const [editalFile, setEditalFile] = useState<File | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isReadingEdital, setIsReadingEdital] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const autoStartedFor = useRef<string | null>(null)

  const draft = item?.draft ?? null
  const isBusy = isGenerating || isReadingEdital || isPublishing

  // Rebuilds the form only when a new draft is generated (first load, regeneration or edital read),
  // so list refreshes do not discard the admin's edits.
  const formItemId = useRef<string | null>(null)
  useEffect(() => {
    const sameItem = formItemId.current === (item?.id ?? null)
    formItemId.current = item?.id ?? null
    setForm((current) => (draft ? buildForm(draft, sameItem ? (current?.roleIndex ?? 0) : 0) : null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, draft?.generated_at])

  useEffect(() => {
    setError(null)
    setEditalFile(null)
  }, [item?.id])

  const generateDraft = async () => {
    if (!item) return
    setIsGenerating(true)
    setError(null)
    try {
      const response = await apiFetch<{ item: ContestWatchItem }>(`/admin/contest-watch/items/${item.id}/draft`, {
        method: "POST",
      })
      onItemChange(response.item)
    } catch (generateError) {
      setError(getErrorMessage(generateError, "Não foi possível ler a notícia."))
    } finally {
      setIsGenerating(false)
    }
  }

  // Opening an item without a draft starts the reading right away; failed attempts wait for the admin.
  useEffect(() => {
    if (!item || item.draft || item.draft_error || autoStartedFor.current === item.id) return
    autoStartedFor.current = item.id
    void generateDraft()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item])

  const handleSelectEdital = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setError(null)
    if (file && file.size > EDITAL_MAX_BYTES) {
      setError("O edital passa de 14 MB. Envie um PDF menor (por exemplo, só o edital, sem anexos escaneados).")
      setEditalFile(null)
      return
    }
    setEditalFile(file)
  }

  const readEdital = async () => {
    if (!item || !editalFile) return
    setIsReadingEdital(true)
    setError(null)
    try {
      const params = new URLSearchParams({ file_name: editalFile.name })
      const response = await apiFetch<{ item: ContestWatchItem }>(
        `/admin/contest-watch/items/${item.id}/draft/edital?${params.toString()}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/pdf" },
          body: editalFile,
        },
      )
      setEditalFile(null)
      onItemChange(response.item)
    } catch (editalError) {
      setError(getErrorMessage(editalError, "Não foi possível ler o edital."))
    } finally {
      setIsReadingEdital(false)
    }
  }

  const updateForm = <K extends keyof DraftForm>(key: K, value: DraftForm[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current))

  const publish = async () => {
    if (!item || !draft || !form) return
    const subjects = uniqueNames(splitLines(form.subjects))
    const editalUrl = form.edital_url.trim()
    const missing = [
      !form.title.trim() && "título",
      !form.career_name.trim() && "cargo",
      !form.exam_board_name.trim() && "banca",
      subjects.length === 0 && "matérias",
    ].filter(Boolean)
    if (missing.length > 0) {
      setError(`Preencha: ${missing.join(", ")}.`)
      return
    }
    if (editalUrl && !isValidUrl(editalUrl)) {
      setError("O link do edital precisa começar com https://.")
      return
    }

    const salary = form.salary.trim() ? Number(form.salary.replace(",", ".")) : null
    const vacancies = form.vacancies.trim() ? Number.parseInt(form.vacancies, 10) : null
    setIsPublishing(true)
    setError(null)
    try {
      const result = await apiFetch<PublishContestDraftResponse>(`/admin/contest-watch/items/${item.id}/publish`, {
        method: "POST",
        body: JSON.stringify({
          title: form.title.trim(),
          career_name: form.career_name.trim(),
          exam_board_name: form.exam_board_name.trim(),
          area: form.area.trim() || null,
          scope: form.scope.trim() || null,
          level: form.level.trim() || null,
          status: form.status,
          status_label: buildStatusLabel(form.status, draft),
          salary_min: Number.isFinite(salary) ? salary : null,
          salary_max: Number.isFinite(salary) ? salary : null,
          vacancies: Number.isFinite(vacancies) ? vacancies : null,
          registration_end: form.registration_end || null,
          exam_date: form.exam_date || null,
          edital_url: editalUrl || null,
          steps: splitLines(form.steps),
          subject_names: subjects,
          exam_location_city: form.city.trim() || null,
          exam_location_state: form.state.trim() || null,
          notify_students: form.notify_students,
        }),
      })
      onPublished(result)
    } catch (publishError) {
      setError(getErrorMessage(publishError, "Não foi possível cadastrar o concurso."))
    } finally {
      setIsPublishing(false)
    }
  }

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => (!open && !isBusy ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader onClose={isBusy ? undefined : onClose}>
          <DialogTitle>Cadastrar concurso no sistema</DialogTitle>
          <DialogDescription>
            {item ? `${item.org_name} · ${item.source_label}` : null}
            {item?.headline ? ` — ${item.headline}` : null}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          {error ? (
            <div className="rounded-xl border border-[color:var(--danger-color)]/30 bg-[color:var(--danger-color)]/10 px-3 py-2 text-small text-[color:var(--danger-color)]">
              {error}
            </div>
          ) : null}

          {item && item.contests.length > 0 ? (
            <div className="rounded-xl border border-emerald-300/60 bg-emerald-100/60 px-3 py-2 text-small text-emerald-800">
              Já cadastrado: {item.contests.map((contest) => contest.title).join("; ")}. Para outro cargo deste concurso,
              escolha o cargo abaixo e cadastre de novo.
            </div>
          ) : null}

          {!draft ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-8 text-center">
              {isGenerating ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-brand-blue" />
                  <p className="text-small text-muted">Lendo a notícia do PCI com IA…</p>
                </>
              ) : (
                <>
                  <p className="text-small text-muted">
                    {item?.draft_error ?? "A IA lê a notícia do PCI e preenche banca, cargos, datas e matérias para você revisar."}
                  </p>
                  <Button onClick={() => void generateDraft()}>
                    <Sparkles className="h-4 w-4" />
                    {item?.draft_error ? "Tentar novamente" : "Ler notícia com IA"}
                  </Button>
                </>
              )}
            </div>
          ) : form ? (
            <>
              <div className="space-y-2 rounded-xl border border-border bg-[color:var(--ds-surface-2)] p-3 text-small text-text">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {draft.edital_number ? <span>Edital {draft.edital_number}</span> : null}
                  {draft.registration_start || draft.registration_end ? (
                    <span>
                      Inscrições: {formatIsoDate(draft.registration_start) ?? "?"} a {formatIsoDate(draft.registration_end) ?? "?"}
                    </span>
                  ) : null}
                  {draft.fee_text ? <span>Taxa: {draft.fee_text}</span> : null}
                </div>
                {draft.notes ? <p className="text-muted">{draft.notes}</p> : null}
                <div className="flex flex-wrap gap-3">
                  <a
                    href={draft.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-brand-blue hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Notícia no PCI
                  </a>
                  {draft.exam_board_url ? (
                    <a
                      href={draft.exam_board_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-brand-blue hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Site da banca (edital)
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void generateDraft()}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1 text-muted hover:text-brand-blue disabled:opacity-50"
                  >
                    {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    Ler a notícia de novo
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-dashed border-border p-3">
                <div className="flex items-center gap-2 text-ui font-semibold text-text">
                  <FileText className="h-4 w-4 text-brand-blue" />
                  Edital em PDF {draft.edital_file_name ? `· lido: ${draft.edital_file_name}` : "(recomendado)"}
                </div>
                <p className="text-small text-muted">
                  A notícia não traz as matérias. Baixe o edital no site da banca e envie aqui: a IA troca as matérias
                  sugeridas pelas do conteúdo programático.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input type="file" accept="application/pdf" onChange={handleSelectEdital} disabled={isBusy} className="h-10" />
                  <Button variant="outline" onClick={() => void readEdital()} disabled={!editalFile || isBusy}>
                    {isReadingEdital ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    Ler edital
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {draft.roles.length > 1 ? (
                  <Field label="Cargo da notícia" htmlFor="draft-role" className="sm:col-span-2">
                    <select
                      id="draft-role"
                      value={form.roleIndex}
                      onChange={(event) => setForm(applyRole(form, draft, Number(event.target.value)))}
                      className={SELECT_CLASS}
                    >
                      {draft.roles.map((role, index) => (
                        <option key={`${role.name}-${index}`} value={index}>
                          {role.name}
                          {role.vacancies ? ` · ${role.vacancies} vaga(s)` : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
                <Field label="Título" htmlFor="draft-title" className="sm:col-span-2">
                  <Input id="draft-title" value={form.title} onChange={(event) => updateForm("title", event.target.value)} className="h-10" />
                </Field>
                <Field label="Cargo" htmlFor="draft-career">
                  <Input id="draft-career" value={form.career_name} onChange={(event) => updateForm("career_name", event.target.value)} className="h-10" />
                </Field>
                <Field label="Banca" htmlFor="draft-board">
                  <Input
                    id="draft-board"
                    value={form.exam_board_name}
                    onChange={(event) => updateForm("exam_board_name", event.target.value)}
                    placeholder="Sem banca na notícia: informe o órgão organizador"
                    className="h-10"
                  />
                </Field>
                <Field label="Nível" htmlFor="draft-level">
                  <Input id="draft-level" value={form.level} onChange={(event) => updateForm("level", event.target.value)} className="h-10" />
                </Field>
                <Field label="Área" htmlFor="draft-area">
                  <Input id="draft-area" value={form.area} onChange={(event) => updateForm("area", event.target.value)} className="h-10" />
                </Field>
                <Field label="Vagas" htmlFor="draft-vacancies">
                  <Input
                    id="draft-vacancies"
                    type="number"
                    min={0}
                    value={form.vacancies}
                    onChange={(event) => updateForm("vacancies", event.target.value)}
                    className="h-10"
                  />
                </Field>
                <Field label="Salário (R$)" htmlFor="draft-salary">
                  <Input
                    id="draft-salary"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.salary}
                    onChange={(event) => updateForm("salary", event.target.value)}
                    className="h-10"
                  />
                </Field>
                <Field label="Fim das inscrições" htmlFor="draft-registration-end">
                  <Input
                    id="draft-registration-end"
                    type="date"
                    value={form.registration_end}
                    onChange={(event) => updateForm("registration_end", event.target.value)}
                    className="h-10"
                  />
                </Field>
                <Field label="Data da prova" htmlFor="draft-exam-date">
                  <Input
                    id="draft-exam-date"
                    type="date"
                    value={form.exam_date}
                    onChange={(event) => updateForm("exam_date", event.target.value)}
                    className="h-10"
                  />
                </Field>
                <Field label="Situação" htmlFor="draft-status">
                  <select
                    id="draft-status"
                    value={form.status}
                    onChange={(event) => updateForm("status", event.target.value as ContestDraftStatus)}
                    className={SELECT_CLASS}
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Abrangência" htmlFor="draft-scope">
                  <Input id="draft-scope" value={form.scope} onChange={(event) => updateForm("scope", event.target.value)} className="h-10" />
                </Field>
                <Field label="Link do edital ou da banca" htmlFor="draft-edital-url" className="sm:col-span-2">
                  <Input
                    id="draft-edital-url"
                    value={form.edital_url}
                    onChange={(event) => updateForm("edital_url", event.target.value)}
                    placeholder="https://"
                    inputMode="url"
                    className="h-10"
                  />
                </Field>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="draft-subjects" className={LABEL_CLASS}>
                      Matérias (uma por linha)
                    </Label>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-tiny font-medium",
                        draft.subjects_from_edital
                          ? "border-emerald-300/70 bg-emerald-100/70 text-emerald-800"
                          : "border-amber-300/70 bg-amber-100/70 text-amber-800",
                      )}
                    >
                      {draft.subjects_from_edital ? "Do edital" : "Sugeridas pela IA"}
                    </span>
                  </div>
                  <Textarea
                    id="draft-subjects"
                    value={form.subjects}
                    onChange={(event) => updateForm("subjects", event.target.value)}
                    rows={8}
                  />
                  {!draft.subjects_from_edital ? (
                    <p className="text-tiny text-muted">Confirme no edital antes de divulgar aos alunos.</p>
                  ) : null}
                </div>
                <Field label="Etapas (uma por linha)" htmlFor="draft-steps">
                  <Textarea id="draft-steps" value={form.steps} onChange={(event) => updateForm("steps", event.target.value)} rows={8} />
                </Field>
              </div>

              <label className="flex items-start gap-2 text-small text-text">
                <Checkbox
                  checked={form.notify_students}
                  onChange={(event) => updateForm("notify_students", event.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Avisar os alunos sobre este concurso
                  <span className="block text-tiny text-muted">
                    Envia o aviso de novo concurso a todos os alunos (precisa de área, nível, salário e vagas preenchidos).
                  </span>
                </span>
              </label>
            </>
          ) : null}
        </DialogBody>

        <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {item && item.contests.length > 0 ? (
            <Link href="/concursos" className="text-small text-brand-blue hover:underline">
              Ver em Concursos
            </Link>
          ) : (
            <span className="text-tiny text-muted">O concurso fica visível para os alunos em Concursos.</span>
          )}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={isBusy}>
              Fechar
            </Button>
            <Button onClick={() => void publish()} disabled={!draft || isBusy}>
              {isPublishing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Cadastrar concurso
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
