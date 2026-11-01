"use client"

import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { Palette, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type NoteColorKey = "default" | "sand" | "mint" | "sky" | "rose" | "peach"

type NoteColorOption = {
  key: NoteColorKey
  label: string
  cardClassName: string
  cardStyle?: CSSProperties
  dotClassName: string
  dotStyle?: CSSProperties
}

const NOTE_COLORS: NoteColorOption[] = [
  {
    key: "default",
    label: "Padrao",
    cardClassName: "bg-surface-modal border-border",
    dotClassName: "bg-slate-200",
  },
  {
    key: "sand",
    label: "Areia",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFF8D8", borderColor: "#E8DA9E" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#E8DA9E" },
  },
  {
    key: "mint",
    label: "Menta",
    cardClassName: "",
    cardStyle: { backgroundColor: "#E7F8E8", borderColor: "#AFDBB3" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#AFDBB3" },
  },
  {
    key: "sky",
    label: "Ceu",
    cardClassName: "",
    cardStyle: { backgroundColor: "#E6F2FF", borderColor: "#A9C9EF" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#A9C9EF" },
  },
  {
    key: "rose",
    label: "Rosa",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFECEC", borderColor: "#EAB7B7" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#EAB7B7" },
  },
  {
    key: "peach",
    label: "Pessego",
    cardClassName: "",
    cardStyle: { backgroundColor: "#FFF1E5", borderColor: "#EFC9A4" },
    dotClassName: "",
    dotStyle: { backgroundColor: "#EFC9A4" },
  },
]

const getContestNameFromDescription = (value: string | null | undefined) => {
  if (!value) return ""
  const [contestName] = value.split(" - ")
  return (contestName ?? "").trim()
}

const normalizeTitleForComparison = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()

export type QuestionNoteDraft = {
  title: string
  content: string
  color: NoteColorKey
}

type QuestionNoteDialogProps = {
  open: boolean
  onClose: () => void
  onCreate: (draft: QuestionNoteDraft) => void
  creating?: boolean
  error?: string | null
  heading?: string
  description?: string | null
  titlePrefill?: string
  contentPrefill?: string
}

export function QuestionNoteDialog({
  open,
  onClose,
  onCreate,
  creating = false,
  error,
  heading = "Criar anotacao da questao",
  description,
  titlePrefill,
  contentPrefill,
}: QuestionNoteDialogProps) {
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [color, setColor] = useState<NoteColorKey>("default")
  const resolvedTitlePrefill = useMemo(() => {
    const prefill = (titlePrefill ?? "").trim()
    const contestName = getContestNameFromDescription(description)
    if (!contestName) return prefill
    if (!prefill) return contestName

    const normalizedPrefill = normalizeTitleForComparison(prefill)
    const normalizedContestName = normalizeTitleForComparison(contestName)
    if (normalizedPrefill.startsWith(normalizedContestName)) return prefill
    if (/^questao\s+\d+/i.test(normalizedPrefill)) return `${contestName} - ${prefill}`

    return prefill
  }, [description, titlePrefill])

  useEffect(() => {
    if (!open) return
    setTitle(resolvedTitlePrefill)
    setContent(contentPrefill ?? "")
    setColor("default")
  }, [open, resolvedTitlePrefill, contentPrefill])

  const colorOption = useMemo(
    () => NOTE_COLORS.find((option) => option.key === color) ?? NOTE_COLORS[0],
    [color],
  )

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[2200] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Fechar criacao de anotacao"
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => {
          if (creating) return
          onClose()
        }}
      />

      <Card
        className={`relative w-full max-w-2xl border shadow-2xl ${colorOption.cardClassName}`}
        style={colorOption.cardStyle}
      >
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-h6 text-text">{heading}</h2>
              {description ? <p className="text-small text-muted">{description}</p> : null}
            </div>
            <Button type="button" variant="ghost" size="icon" disabled={creating} onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              onCreate({ title, content, color })
            }}
          >
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="Titulo"
              disabled={creating}
              className="h-10 border-border/80 bg-surface/80"
            />

            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={20000}
              placeholder="Conteudo"
              disabled={creating}
              className="min-h-[180px] resize-y border-border/80 bg-surface/80"
            />

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 text-xs text-muted">
                <Palette className="h-3.5 w-3.5" />
                Cor
              </div>
              {NOTE_COLORS.map((option) => {
                const isSelected = option.key === color
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-label={`Cor ${option.label}`}
                    title={option.label}
                    disabled={creating}
                    onClick={() => setColor(option.key)}
                    className={`h-6 w-6 rounded-full border transition ${option.dotClassName} ${
                      isSelected ? "border-text ring-2 ring-text/20" : "border-border"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                    style={option.dotStyle}
                  />
                )
              })}
            </div>

            {error ? (
              <div className="rounded-lg border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] p-3 text-sm text-[rgba(153,27,27,1)]">
                {error}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-3">
              <Button type="button" variant="outline" disabled={creating} onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={creating} className="bg-brand-gradient text-white shadow-sm">
                {creating ? "Criando..." : "Criar anotacao"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
