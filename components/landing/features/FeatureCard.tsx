type FeatureCardProps = {
  iconClass: string
  title: string
  description: string
}

export function FeatureCard({ iconClass, title, description }: FeatureCardProps) {
  return (
    <article className="feature-card card">
      <div className="feature-icon">
        <i className={iconClass}></i>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
    </article>
  )
}
