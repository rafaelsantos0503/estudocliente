import { CTAActions } from "./CTAActions"

export function CTASection() {
  return (
    <section className="landing-section cta card">
      <div>
        <h2>Pronto para transformar sua preparação?</h2>
        <p>Crie sua conta e tenha acesso imediato ao melhor conteúdo para concursos.</p>
      </div>
      <CTAActions />
    </section>
  )
}
