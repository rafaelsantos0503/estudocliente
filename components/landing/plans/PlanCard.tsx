type PlanCardProps = {
  name: string
  description: string
  price: string
  priceSuffix: string
  features: string[]
  ctaLabel: string
  ctaHref: string
  variant?: "featured"
}

export function PlanCard({
  name,
  description,
  price,
  priceSuffix,
  features,
  ctaLabel,
  ctaHref,
  variant,
}: PlanCardProps) {
  const isFeatured = variant === "featured"

  return (
    <article className={`plan-card card${isFeatured ? " featured" : ""}`}>
      {isFeatured ? <div className="plan-tag">Mais escolhido</div> : null}
      <h3>{name}</h3>
      <p>{description}</p>
      <div className="plan-price">
        {price}
        <span>{priceSuffix}</span>
      </div>
      <ul>
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      <a className={`btn ${isFeatured ? "btn-primary" : "btn-secondary"}`} href={ctaHref}>
        {ctaLabel}
      </a>
    </article>
  )
}
