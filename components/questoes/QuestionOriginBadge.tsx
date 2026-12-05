import { cn } from "@/lib/cn"

// Diferencia questões aplicadas em provas de concurso dos exercícios de treino (gerados no estilo dos editais).
export function QuestionOriginBadge({ isAiGenerated, className }: { isAiGenerated?: boolean | null; className?: string }) {
  if (isAiGenerated === undefined || isAiGenerated === null) return null
  const isExam = !isAiGenerated
  return (
    <span
      title={isExam ? "Questão aplicada em prova de concurso" : "Exercício de treino, no estilo do que os editais cobram"}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-tiny font-medium",
        isExam ? "border-emerald-300/70 bg-emerald-100/70 text-emerald-800" : "border-sky-300/70 bg-sky-100/70 text-sky-800",
        className,
      )}
    >
      {isExam ? "Questão de prova" : "Exercício"}
    </span>
  )
}
