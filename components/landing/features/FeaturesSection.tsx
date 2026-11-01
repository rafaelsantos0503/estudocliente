import { SectionHead } from "@/components/shared/SectionHead"
import { FeatureCard } from "./FeatureCard"
import { FeatureGrid } from "./FeatureGrid"

const features = [
  {
    iconClass: "fas fa-layer-group",
    title: "Banco inteligente",
    description:
      "Questões separadas por banca, assunto e nível, com revisão automática de erros.",
  },
  {
    iconClass: "fas fa-stopwatch",
    title: "Simulados personalizados",
    description: "Monte provas sob medida e acompanhe seu tempo real de resolução.",
  },
  {
    iconClass: "fas fa-chart-line",
    title: "Relatórios detalhados",
    description: "Veja onde melhorar com gráficos por disciplina e indicadores semanais.",
  },
  {
    iconClass: "fas fa-calendar-days",
    title: "Agenda de estudos",
    description: "Planejamento com alertas e distribuição automática de revisões.",
  },
]

export function FeaturesSection() {
  return (
    <section className="landing-section">
      <SectionHead
        title="Funcionalidades que fazem diferença"
        description="Ferramentas completas para cada etapa da sua preparação."
        action={
          <a className="btn btn-secondary" href="/questoes">
            <i className="fas fa-play"></i> Começar agora
          </a>
        }
      />
      <FeatureGrid>
        {features.map((feature) => (
          <FeatureCard key={feature.title} {...feature} />
        ))}
      </FeatureGrid>
    </section>
  )
}
