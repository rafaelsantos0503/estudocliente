type HeroHighlightProps = {
  iconClass: string
  title: string
  description: string
}

export function HeroHighlight({ iconClass, title, description }: HeroHighlightProps) {
  return (
    <div className="highlight">
      <i className={iconClass}></i>
      <div>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
    </div>
  )
}
