import {
  Crosshair,
  Layers3,
  Sparkles,
  Waypoints,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { SCANNER_PREVIEW_LABEL } from "../scanner.constants"

export function ScannerHero() {
  return (
    <section className="relative overflow-hidden rounded-[28px] border border-border bg-[linear-gradient(135deg,rgba(15,118,110,0.14),rgba(29,78,216,0.10),rgba(249,115,22,0.08))] shadow-sm">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.72),transparent_45%)]" />
      <div className="relative grid gap-6 px-5 py-6 sm:px-7 sm:py-7 lg:grid-cols-[minmax(0,1fr),320px] lg:items-start lg:px-8 lg:py-8">
        <div className="min-w-0">
          <Badge
            variant="outline"
            className="border-brand-blue/30 bg-white/65 text-ui text-brand-blue"
          >
            <Sparkles className="h-4 w-4" />
            {SCANNER_PREVIEW_LABEL}
          </Badge>

          <h1 className="mt-4 font-display text-title text-text">
            Scanner de recorrência por concurso
          </h1>

          <p className="mt-3 max-w-[60ch] text-body text-muted">
            Compare edições relacionadas, enxergue o peso relativo das matérias e
            valide a leitura visual do scanner antes da integração com a série
            histórica real do back.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white/65 px-3 py-1 text-ui text-text">
              <Waypoints className="h-4 w-4 text-emerald-700" />
              Cards comparativos por edição
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white/65 px-3 py-1 text-ui text-text">
              <Crosshair className="h-4 w-4 text-sky-700" />
              Barras horizontais por matéria
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-white/65 px-3 py-1 text-ui text-text">
              <Layers3 className="h-4 w-4 text-orange-700" />
              Arquitetura pronta para trocar provider
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <div className="rounded-2xl border border-border bg-white/75 p-4 backdrop-blur-sm">
            <div className="text-caption uppercase tracking-wide text-muted">
              Entrada do v1
            </div>
            <div className="mt-2 font-display text-h5 text-text">
              Picker vazio + seleção local
            </div>
            <p className="mt-2 text-body-sm text-muted">
              O fluxo começa escolhendo um concurso mockado e carrega a análise
              comparativa sem depender do servidor.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-white/75 p-4 backdrop-blur-sm">
            <div className="text-caption uppercase tracking-wide text-muted">
              Leitura principal
            </div>
            <div className="mt-2 font-display text-h5 text-text">
              Matérias recorrentes
            </div>
            <p className="mt-2 text-body-sm text-muted">
              Peso relativo, cobertura média e recorrência entre edições no mesmo
              bloco visual.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-white/75 p-4 backdrop-blur-sm">
            <div className="text-caption uppercase tracking-wide text-muted">
              Sinalização
            </div>
            <div className="mt-2 font-display text-h5 text-text">
              Prévia visual explícita
            </div>
            <p className="mt-2 text-body-sm text-muted">
              A página já é navegável, mas deixa claro que a inteligência real do
              scanner ainda será conectada depois.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
