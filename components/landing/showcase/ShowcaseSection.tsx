import { SectionHead } from "@/components/shared/SectionHead"
import { ChartPanel } from "./ChartPanel"
import { InsightPreview } from "./InsightPreview"
import { ReportPreview } from "./ReportPreview"
import { SchedulePreview } from "./SchedulePreview"
import { ShowcaseCard } from "./ShowcaseCard"
import { ShowcaseGrid } from "./ShowcaseGrid"

export function ShowcaseSection() {
  return (
    <section className="landing-section showcase-section">
      <SectionHead
        title="Experiência visual do sistema"
        description="Gráficos, cronograma adaptativo, relatórios em PDF e inteligência do banco, tudo integrado."
      />
      <ShowcaseGrid>
        <ShowcaseCard
          title="Gráficos inteligentes"
          description="Compare acertos, erros e velocidade por matéria."
          pillIconClass="fas fa-chart-area"
          pillLabel="Live"
        >
          <ChartPanel />
        </ShowcaseCard>
        <ShowcaseCard
          title="Cronograma adaptativo"
          description="Semana organizada por edital, com alertas."
          pillIconClass="fas fa-calendar-check"
          pillLabel="Agenda"
        >
          <SchedulePreview />
        </ShowcaseCard>
        <ShowcaseCard
          title="Relatórios com PDF"
          description="Resumo mensal com gráficos, metas e comparativos."
          pillIconClass="fas fa-file-pdf"
          pillLabel="Exportável"
        >
          <ReportPreview />
        </ShowcaseCard>
        <ShowcaseCard
          title="Inteligência do banco"
          description="Recomendações automáticas e revisão inteligente."
          pillIconClass="fas fa-brain"
          pillLabel="Smart"
        >
          <InsightPreview />
        </ShowcaseCard>
      </ShowcaseGrid>
    </section>
  )
}
