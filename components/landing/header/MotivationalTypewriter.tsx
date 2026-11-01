"use client"

import { useEffect, useMemo, useState } from "react"
import { cn } from "@/lib/cn"

type MotivationalTypewriterProps = {
  className?: string
  enabled?: boolean
}

export function MotivationalTypewriter({ className, enabled = true }: MotivationalTypewriterProps) {
  const phrases = useMemo(
    () => [
      "Consistência vence motivação",
      "Um passo por dia, uma aprovação por vez",
      "Menos achismo, mais dados",
      "Revisão é onde a nota sobe",
      "Pratique hoje o que vai cair amanhã",
      "Constância > intensidade",
      "Questões todo dia, sem desculpas",
      "Errou? Anota. Acertou? Revisa.",
      "Foque no edital, não na ansiedade",
      "A meta é simples: evoluir 1% hoje",
      "Disciplina quando a vontade falhar",
      "Você não precisa de sorte: precisa de método",
      "Resolução + correção = progresso",
      "Seu futuro eu agradece o estudo de hoje",
      "Treino difícil, prova fácil",
      "Aprovado é quem não para",
    ],
    [],
  )

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [text, setText] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    if (!media) return
    const sync = () => setPrefersReducedMotion(media.matches)
    sync()

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", sync)
      return () => media.removeEventListener("change", sync)
    }

    media.addListener(sync)
    return () => media.removeListener(sync)
  }, [])

  useEffect(() => {
    if (!phrases.length) return

    if (!enabled || prefersReducedMotion) {
      setText(phrases[0] ?? "")
      return
    }

    const full = phrases[phraseIndex] ?? ""

    if (!isDeleting && text === full) {
      const pause = window.setTimeout(() => setIsDeleting(true), 1300)
      return () => window.clearTimeout(pause)
    }

    if (isDeleting && text.length === 0) {
      const pause = window.setTimeout(() => {
        setIsDeleting(false)
        setPhraseIndex((current) => (current + 1) % phrases.length)
      }, 250)
      return () => window.clearTimeout(pause)
    }

    const step = isDeleting ? -1 : 1
    const next = full.slice(0, Math.max(0, text.length + step))
    const speed = isDeleting ? 22 : 44

    const tick = window.setTimeout(() => setText(next), speed)
    return () => window.clearTimeout(tick)
  }, [enabled, isDeleting, phraseIndex, phrases, prefersReducedMotion, text])

  return (
    <div className={cn("w-full text-center", className)} aria-live="polite" aria-atomic="true">
      <p className="font-sans italic text-h5 sm:text-h4 font-light text-text tracking-tight">
        <span className="inline-block min-h-[30px] align-middle">{text}</span>
        <span
          aria-hidden="true"
          className="ml-2 inline-block h-2.5 w-2.5 translate-y-[1px] rounded-full bg-[color:var(--ds-accent)] animate-pulse"
        />
      </p>
    </div>
  )
}
