import { SectionHead } from "@/components/shared/SectionHead"
import { PlanCard } from "./PlanCard"
import { PlansGrid } from "./PlansGrid"

const plans = [
  {
    name: "Essencial",
    description: "Para quem está começando e quer consistência.",
    price: "R$ 29",
    priceSuffix: "/mês",
    features: ["Banco de questões básico", "1 simulado por semana", "Relatórios mensais"],
    ctaLabel: "Assinar",
    ctaHref: "pagamento.html?plano=essencial",
  },
  {
    name: "Pro",
    description: "Para quem quer acelerar os resultados.",
    price: "R$ 59",
    priceSuffix: "/mês",
    features: [
      "Banco completo + revisão inteligente",
      "Simulados ilimitados",
      "Agenda e alertas por edital",
    ],
    ctaLabel: "Assinar",
    ctaHref: "pagamento.html?plano=pro",
    variant: "featured" as const,
  },
  {
    name: "Premium",
    description: "Para quem busca acompanhamento completo.",
    price: "R$ 89",
    priceSuffix: "/mês",
    features: [
      "Mentorias e trilhas guiadas",
      "Análises semanais de performance",
      "Consultoria de cronograma",
    ],
    ctaLabel: "Assinar",
    ctaHref: "pagamento.html?plano=premium",
  },
]

export function PlansSection() {
  return (
    <section className="landing-section" id="planos">
      <SectionHead
        title="Planos e assinaturas"
        description="Escolha a opção ideal para o seu momento de estudo."
      />
      <PlansGrid>
        {plans.map((plan) => (
          <PlanCard key={plan.name} {...plan} />
        ))}
      </PlansGrid>
    </section>
  )
}