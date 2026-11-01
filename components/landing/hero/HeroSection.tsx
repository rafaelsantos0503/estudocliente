import { HeroActions } from "./HeroActions"
import { HeroBadge } from "./HeroBadge"
import { HeroHighlight } from "./HeroHighlight"
import { HeroMetrics } from "./HeroMetrics"
import { HeroOverview } from "./HeroOverview"
import { HeroPanel } from "./HeroPanel"
import { HeroSteps } from "./HeroSteps"

export function HeroSection() {
  return (
    <section className="landing-hero card">
      <div className="hero-content">
        <HeroBadge iconClass="fas fa-star" text="Resultados visíveis, sem achismo" />
        <h1>Estude com foco, acompanhe os editais e avance com estratégia.</h1>
        <p>
          Centralize suas questões, simulados e concursos em um só lugar. Aqui você acompanha seu ritmo e
          mantém constância com dados simples e úteis.
        </p>
        <div className="hero-highlights">
          <HeroHighlight
            iconClass="fas fa-circle-question"
            title="Banco de questões"
            description="Pratique por banca, assunto e dificuldade."
          />
          <HeroHighlight
            iconClass="fas fa-rocket"
            title="Simulados inteligentes"
            description="Teste seu desempenho e ajuste a estratégia."
          />
          <HeroHighlight
            iconClass="fas fa-bell"
            title="Radar de concursos"
            description="Acompanhe editais e alertas do seu foco."
          />
        </div>
        <HeroActions />
      </div>

      <div className="hero-side">
        <HeroOverview />
        <HeroPanel>
          <HeroSteps />
        </HeroPanel>
      </div>
    </section>
  )
}
